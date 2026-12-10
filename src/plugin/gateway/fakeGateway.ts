import type {
  DocumentInfo,
  FontRef,
  FontVariableCollection,
  FontVariableField,
  FontVariablesSnapshot,
  PluginSettings,
  ScanScope,
  TextRun,
  TextStyleInfo,
  VariableTarget,
} from '../../shared/contracts';
import { DEFAULT_SETTINGS } from '../../shared/contracts';
import { makeFontKey, uniqueFonts } from '../../shared/fontKey';
import {
  GatewayError,
  type FontGateway,
  type NotifyOptions,
  type TextNodeRead,
  type TextNodeRef,
} from './types';

export type FakeNodeType = 'FRAME' | 'GROUP' | 'COMPONENT' | 'COMPONENT_SET' | 'INSTANCE' | 'PAGE' | 'TEXT';

export interface FakeTextSpec {
  characters?: string;
  /** One entry = single-font node, several = mixed node. */
  fonts: FontRef[];
  /** Optional explicit run boundaries for mixed nodes (defaults to an even split). */
  runs?: Array<{ start: number; end: number; font: FontRef }>;
  textStyleId?: string | null;
  locked?: boolean;
  visible?: boolean;
  /** Direct fontName override on the nearest instance. */
  fontOverride?: boolean;
  /** Variable IDs bound to this node's text fields. */
  boundVariables?: Partial<Record<'fontFamily' | 'fontStyle' | 'fontWeight', string[]>>;
}

export interface FakeNodeSpec {
  id: string;
  name: string;
  type: FakeNodeType;
  children?: FakeNodeSpec[];
  text?: FakeTextSpec;
  /** For INSTANCE nodes: the main component this instance reflects. */
  mainComponentId?: string;
  mainComponentName?: string;
}

export interface FakeVariableSpec {
  id: string;
  name: string;
  collectionId: string;
  resolvedType: string;
  valuesByMode: Record<string, string | number | boolean>;
}

export interface FakeVariableCollectionSpec {
  id: string;
  name: string;
  modes: Array<{ modeId: string; name: string }>;
  variables: FakeVariableSpec[];
}

export interface FakeGatewayOptions {
  tree: FakeNodeSpec;
  availableFonts?: FontRef[];
  selectionIds?: string[];
  documentName?: string;
  pageName?: string;
  pageId?: string;
  textStyles?: TextStyleInfo[];
  settings?: PluginSettings | null;
  variableCollections?: FakeVariableCollectionSpec[];
}

export interface FakeWrite {
  kind: 'font' | 'range' | 'style';
  nodeId: string;
  font: FontRef;
  start?: number;
  end?: number;
  styleId?: string;
}

/**
 * In-memory gateway used by tests and by the browser UI harness.
 * Mirrors Figma semantics closely enough to exercise every service.
 */
export class FakeGateway implements FontGateway {
  readonly writes: FakeWrite[] = [];
  readonly loadedFonts: FontRef[] = [];
  readonly notifications: Array<{ message: string; error: boolean }> = [];
  readonly undoLabels: string[] = [];
  readonly resizes: Array<{ width: number; height: number }> = [];
  readonly variableWrites: Array<{ variableId: string; modeId: string; value: string | number }> = [];
  readonly variableBindings: Array<{
    nodeId: string;
    field: FontVariableField;
    variableId: string;
    start?: number;
    end?: number;
  }> = [];
  readonly preparedVariableTargets: Array<{
    nodeId: string;
    target: VariableTarget;
    start?: number;
    end?: number;
  }> = [];
  selectedIds: string[];
  settings: PluginSettings | null;

  private readonly tree: FakeNodeSpec;
  private readonly available: FontRef[];
  private readonly documentName: string;
  private readonly pageName: string;
  private readonly pageId: string;
  private readonly styles: TextStyleInfo[];
  private readonly variableCollections: FakeVariableCollectionSpec[];

  constructor(options: FakeGatewayOptions) {
    // Deep-copy the spec: gateways mutate their own tree, callers reuse fixtures.
    this.tree = JSON.parse(JSON.stringify(options.tree)) as FakeNodeSpec;
    this.available = uniqueFonts(options.availableFonts ?? []);
    this.selectedIds = [...(options.selectionIds ?? [])];
    this.documentName = options.documentName ?? 'Fake document';
    this.pageName = options.pageName ?? 'Page 1';
    this.pageId = options.pageId ?? 'page-1';
    this.styles = options.textStyles ?? [];
    this.settings = options.settings ?? null;
    this.variableCollections = JSON.parse(
      JSON.stringify(options.variableCollections ?? []),
    ) as FakeVariableCollectionSpec[];
  }

  async getDocumentInfo(): Promise<DocumentInfo> {
    return {
      documentName: this.documentName,
      pageName: this.pageName,
      pageId: this.pageId,
      selectionCount: this.selectedIds.length,
      textNodeCount: this.collectText(this.tree).length,
    };
  }

  async listAvailableFonts(): Promise<FontRef[]> {
    return [...this.available];
  }

  async loadFont(font: FontRef): Promise<void> {
    const key = makeFontKey(font);
    if (!this.available.some((candidate) => makeFontKey(candidate) === key)) {
      throw new GatewayError('font-not-found', `Font "${font.family} ${font.style}" is not available.`);
    }
    if (!this.loadedFonts.some((candidate) => makeFontKey(candidate) === key)) {
      this.loadedFonts.push(font);
    }
  }

  async listTextNodeIds(scope: ScanScope): Promise<TextNodeRef[]> {
    if (scope === 'selection') {
      const roots = this.selectedIds
        .map((id) => this.findById(this.tree, id))
        .filter((node): node is FakeNodeSpec => node !== null);
      return roots
        .flatMap((node) => this.collectText(node))
        .map((node) => ({ id: node.id, name: node.name }));
    }
    return this.collectText(this.tree).map((node) => ({ id: node.id, name: node.name }));
  }

  async readNode(nodeId: string): Promise<TextNodeRead | null> {
    const found = this.locate(this.tree, nodeId, false);
    if (!found || found.node.type !== 'TEXT') return null;
    const { node } = found;
    const spec = node.text;
    if (!spec) return null;
    const characters = spec.characters ?? '';
    const ancestors = this.ancestorsOf(this.tree, nodeId, []) ?? [];
    const instanceAncestors = ancestors.filter((ancestor) => ancestor.type === 'INSTANCE');
    const nearestInstance = instanceAncestors.at(-1) ?? null;
    const page = ancestors.find((ancestor) => ancestor.type === 'PAGE') ?? this.tree;
    const mainComponent =
      nearestInstance === null
        ? (ancestors
            .filter((ancestor) => ancestor.type === 'COMPONENT' || ancestor.type === 'COMPONENT_SET')
            .at(-1) ?? null)
        : null;
    const componentId = nearestInstance?.mainComponentId ?? mainComponent?.id ?? null;
    const componentName = nearestInstance?.mainComponentName ?? mainComponent?.name ?? null;
    const instanceDepth = instanceAncestors.length;
    const isMainComponentText = instanceDepth === 0 && mainComponent !== null;
    return {
      id: node.id,
      name: node.name,
      pageId: page.id,
      pageName: page.name,
      instanceId: nearestInstance?.id ?? null,
      instanceName: nearestInstance?.name ?? null,
      componentId,
      componentName,
      characters,
      fonts: uniqueFonts(spec.fonts),
      boundFontVariables: {
        fontFamily: spec.boundVariables?.fontFamily ?? [],
        fontStyle: spec.boundVariables?.fontStyle ?? [],
        fontWeight: spec.boundVariables?.fontWeight ?? [],
      },
      textStyleId: spec.textStyleId ?? null,
      isInstanceText: instanceDepth > 0,
      instanceDepth,
      isMainComponentText,
      hasFontOverride: instanceDepth > 0 && (spec.fontOverride ?? false),
      visible: spec.visible ?? true,
      locked: spec.locked ?? false,
    };
  }

  async readRuns(nodeId: string): Promise<TextRun[] | null> {
    const found = this.locate(this.tree, nodeId, false);
    if (!found || found.node.type !== 'TEXT' || !found.node.text) return null;
    return this.runsForSpec(found.node.text);
  }

  private runsForSpec(spec: FakeTextSpec): TextRun[] {
    const characters = spec.characters ?? '';
    if (characters.length === 0) return [];

    if (spec.runs && spec.runs.length > 0) {
      return spec.runs.map((run) => ({
        start: run.start,
        end: run.end,
        font: run.font,
        text: characters.slice(run.start, run.end),
      }));
    }

    const fonts = uniqueFonts(spec.fonts);
    if (fonts.length <= 1) {
      const font = fonts[0] ?? { family: 'Inter', style: 'Regular' };
      return [{ start: 0, end: characters.length, font, text: characters }];
    }

    const chunk = Math.ceil(characters.length / fonts.length);
    const runs: TextRun[] = [];
    let offset = 0;
    for (const font of fonts) {
      if (offset >= characters.length) break;
      const end = Math.min(characters.length, offset + chunk);
      runs.push({ start: offset, end, font, text: characters.slice(offset, end) });
      offset = end;
    }
    return runs;
  }

  async setNodeFont(nodeId: string, font: FontRef): Promise<void> {
    const found = this.locate(this.tree, nodeId, false);
    if (!found || found.node.type !== 'TEXT' || !found.node.text) {
      throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    }
    if (found.node.text.locked) {
      throw new GatewayError('node-locked', `Text node "${found.node.name}" is locked.`);
    }
    found.node.text.fonts = [font];
    found.node.text.runs = undefined;
    this.writes.push({ kind: 'font', nodeId, font });
  }

  async setNodeRangeFont(nodeId: string, start: number, end: number, font: FontRef): Promise<void> {
    const found = this.locate(this.tree, nodeId, false);
    if (!found || found.node.type !== 'TEXT' || !found.node.text) {
      throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    }
    if (found.node.text.locked) {
      throw new GatewayError('node-locked', `Text node "${found.node.name}" is locked.`);
    }

    const spec = found.node.text;
    const runs = this.runsForSpec(spec);
    const next: Array<{ start: number; end: number; font: FontRef }> = [];
    for (const run of runs) {
      if (run.end <= start || run.start >= end) {
        next.push({ start: run.start, end: run.end, font: run.font });
        continue;
      }
      if (run.start < start) next.push({ start: run.start, end: start, font: run.font });
      next.push({ start: Math.max(run.start, start), end: Math.min(run.end, end), font });
      if (run.end > end) next.push({ start: end, end: run.end, font: run.font });
    }

    spec.runs = next;
    spec.fonts = uniqueFonts(next.map((run) => run.font));
    this.writes.push({ kind: 'range', nodeId, font, start, end });
  }

  private findVariable(variableId: string): FakeVariableSpec | null {
    for (const collection of this.variableCollections) {
      const variable = collection.variables.find((candidate) => candidate.id === variableId);
      if (variable) return variable;
    }
    return null;
  }

  private validateVariableTarget(variableId: string, field: FontVariableField): FakeVariableSpec {
    const variable = this.findVariable(variableId);
    if (!variable) {
      throw new GatewayError('variable-not-found', `Variable "${variableId}" no longer exists.`);
    }
    const expected = field === 'fontWeight' ? 'FLOAT' : 'STRING';
    if (variable.resolvedType !== expected) {
      throw new GatewayError(
        'variable-unsupported',
        `Variable "${variable.name}" is ${variable.resolvedType}; ${field} requires ${expected}.`,
      );
    }
    return variable;
  }

  async setNodeBoundVariable(
    nodeId: string,
    field: FontVariableField,
    variableId: string,
  ): Promise<void> {
    const found = this.locate(this.tree, nodeId, false);
    if (!found || found.node.type !== 'TEXT' || !found.node.text) {
      throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    }
    if (found.node.text.locked) {
      throw new GatewayError('node-locked', `Text node "${found.node.name}" is locked.`);
    }
    this.validateVariableTarget(variableId, field);
    found.node.text.boundVariables = {
      ...(found.node.text.boundVariables ?? {}),
      [field]: [variableId],
    };
    this.variableBindings.push({ nodeId, field, variableId });
  }

  async setNodeRangeBoundVariable(
    nodeId: string,
    start: number,
    end: number,
    field: FontVariableField,
    variableId: string,
  ): Promise<void> {
    const found = this.locate(this.tree, nodeId, false);
    if (!found || found.node.type !== 'TEXT' || !found.node.text) {
      throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    }
    if (found.node.text.locked) {
      throw new GatewayError('node-locked', `Text node "${found.node.name}" is locked.`);
    }
    this.validateVariableTarget(variableId, field);
    found.node.text.boundVariables = {
      ...(found.node.text.boundVariables ?? {}),
      [field]: [variableId],
    };
    this.variableBindings.push({ nodeId, field, variableId, start, end });
  }

  async prepareVariableTarget(
    nodeId: string,
    target: VariableTarget,
    range?: { start: number; end: number },
  ): Promise<FontRef | null> {
    // The fake has no font loader; record the call so apply tests can assert it.
    this.preparedVariableTargets.push({
      nodeId,
      target,
      ...(range ? { start: range.start, end: range.end } : {}),
    });

    const found = this.locate(this.tree, nodeId, false);
    if (!found?.node.text) return null;
    const current = this.variableFontBase(found.node.text, range);
    if (!current) return null;
    const family = this.fakeVariableValue(target.family?.id) ?? current.family;
    const style = this.fakeVariableValue(target.style?.id) ?? current.style;
    if (!family || !style) return null;
    return { family, style };
  }

  private variableFontBase(
    spec: FakeTextSpec,
    range?: { start: number; end: number },
  ): FontRef | null {
    if (range) {
      const run = spec.runs?.find((entry) => entry.start <= range.start && entry.end >= range.end);
      if (run) return run.font;
    }
    const fonts = uniqueFonts(spec.fonts);
    return fonts[0] ?? null;
  }

  private fakeVariableValue(variableId: string | undefined): string | null {
    if (!variableId) return null;
    for (const collection of this.variableCollections) {
      const variable = collection.variables.find((entry) => entry.id === variableId);
      if (!variable) continue;
      const modeId = collection.modes[0]?.modeId;
      const value = modeId ? variable.valuesByMode[modeId] : undefined;
      return typeof value === 'string' ? value : null;
    }
    return null;
  }

  async selectAndZoom(nodeId: string): Promise<void> {
    this.selectedIds = [nodeId];
  }

  async listTextStyles(): Promise<TextStyleInfo[]> {
    return this.styles.map((style) => ({ ...style }));
  }

  async setTextStyleFont(styleId: string, font: FontRef): Promise<void> {
    const style = this.styles.find((candidate) => candidate.id === styleId);
    if (!style) {
      throw new GatewayError('style-not-found', `Text style "${styleId}" no longer exists.`);
    }
    if (style.remote || style.isLibrary) {
      throw new GatewayError('style-remote', `Text style "${style.name}" is remote or from a library.`);
    }
    style.font = font;
    for (const node of this.collectText(this.tree)) {
      if (node.text?.textStyleId === styleId) {
        node.text.fonts = [font];
        node.text.runs = undefined;
      }
    }
    this.writes.push({ kind: 'style', nodeId: styleId, styleId, font });
  }

  async listFontVariables(): Promise<FontVariablesSnapshot> {
    const fieldsByVariable = new Map<string, Set<FontVariableField>>();
    const addBindings = (
      bindings: Partial<Record<'fontFamily' | 'fontStyle' | 'fontWeight', string[]>> | undefined,
    ): void => {
      if (!bindings) return;
      for (const field of ['fontFamily', 'fontStyle', 'fontWeight'] as const) {
        for (const id of bindings[field] ?? []) {
          const fields = fieldsByVariable.get(id) ?? new Set<FontVariableField>();
          fields.add(field);
          fieldsByVariable.set(id, fields);
        }
      }
    };

    for (const node of this.collectText(this.tree)) addBindings(node.text?.boundVariables);

    const byCollection = new Map<string, FontVariableCollection>();
    const unsupported: FontVariablesSnapshot['unsupported'] = [];

    for (const collection of this.variableCollections) {
      for (const variable of collection.variables) {
        const fields = fieldsByVariable.get(variable.id) ?? new Set<FontVariableField>();
        const supported = [...fields].every((field) =>
          field === 'fontWeight' ? variable.resolvedType === 'FLOAT' : variable.resolvedType === 'STRING',
        );
        if (!supported) {
          unsupported.push({
            id: variable.id,
            name: variable.name,
            resolvedType: variable.resolvedType,
            reason: 'unsupported-type',
          });
          continue;
        }
        if (variable.resolvedType !== 'STRING' && variable.resolvedType !== 'FLOAT') {
          unsupported.push({
            id: variable.id,
            name: variable.name,
            resolvedType: variable.resolvedType,
            reason: 'unsupported-type',
          });
          continue;
        }

        let target = byCollection.get(collection.id);
        if (!target) {
          target = {
            id: collection.id,
            name: collection.name,
            modes: collection.modes.map((mode) => ({ modeId: mode.modeId, name: mode.name })),
            variables: [],
          };
          byCollection.set(collection.id, target);
        }
        target.variables.push({
          id: variable.id,
          name: variable.name,
          collectionId: collection.id,
          collectionName: collection.name,
          resolvedType: variable.resolvedType,
          fields: [...fields],
          valuesByMode: collection.modes.map((mode) => {
            const value = variable.valuesByMode[mode.modeId];
            return {
              modeId: mode.modeId,
              modeName: mode.name,
              value: typeof value === 'string' || typeof value === 'number' ? value : null,
            };
          }),
        });
      }
    }

    return { collections: [...byCollection.values()], unsupported };
  }

  async setVariableValueForMode(variableId: string, modeId: string, value: string | number): Promise<void> {
    for (const collection of this.variableCollections) {
      const variable = collection.variables.find((candidate) => candidate.id === variableId);
      if (!variable) continue;
      if (variable.resolvedType !== 'STRING' && variable.resolvedType !== 'FLOAT') {
        throw new GatewayError(
          'variable-unsupported',
          `Variable "${variable.name}" has unsupported type ${variable.resolvedType}.`,
        );
      }
      if (!collection.modes.some((mode) => mode.modeId === modeId)) {
        throw new GatewayError('variable-mode-not-found', `Mode "${modeId}" is not valid for this variable.`);
      }
      variable.valuesByMode[modeId] = value;
      this.variableWrites.push({ variableId, modeId, value });
      return;
    }
    throw new GatewayError('variable-not-found', `Variable "${variableId}" no longer exists.`);
  }

  notify(message: string, options?: NotifyOptions): void {
    this.notifications.push({ message, error: options?.error ?? false });
  }

  commitUndo(label: string): void {
    this.undoLabels.push(label);
  }

  async getSettings(): Promise<PluginSettings | null> {
    return this.settings ? { ...this.settings } : null;
  }

  async saveSettings(settings: PluginSettings): Promise<void> {
    this.settings = { ...settings };
  }

  resizeUi(width: number, height: number): void {
    this.resizes.push({ width, height });
  }

  /* -------------------------------------------------------------- */

  private collectText(node: FakeNodeSpec): FakeNodeSpec[] {
    const out: FakeNodeSpec[] = [];
    if (node.type === 'TEXT') out.push(node);
    for (const child of node.children ?? []) out.push(...this.collectText(child));
    return out;
  }

  private findById(node: FakeNodeSpec, id: string): FakeNodeSpec | null {
    if (node.id === id) return node;
    for (const child of node.children ?? []) {
      const hit = this.findById(child, id);
      if (hit) return hit;
    }
    return null;
  }

  private ancestorsOf(node: FakeNodeSpec, id: string, path: FakeNodeSpec[]): FakeNodeSpec[] | null {
    if (node.id === id) return path;
    for (const child of node.children ?? []) {
      const hit = this.ancestorsOf(child, id, [...path, node]);
      if (hit) return hit;
    }
    return null;
  }

  private locate(
    node: FakeNodeSpec,
    id: string,
    insideInstance: boolean,
  ): { node: FakeNodeSpec; instanceAncestor: boolean } | null {
    const nextInstance = insideInstance || node.type === 'INSTANCE';
    if (node.id === id) return { node, instanceAncestor: insideInstance };
    for (const child of node.children ?? []) {
      const hit = this.locate(child, id, nextInstance);
      if (hit) return hit;
    }
    return null;
  }
}

export function defaultSettings(): PluginSettings {
  return { ...DEFAULT_SETTINGS };
}
