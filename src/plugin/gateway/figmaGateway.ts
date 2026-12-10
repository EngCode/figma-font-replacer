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
import { LEGACY_SETTINGS_KEY, SETTINGS_KEY } from '../../shared/contracts';
import { makeFontKey, uniqueFonts } from '../../shared/fontKey';
import {
  GatewayError,
  type FontGateway,
  type NotifyOptions,
  type TextNodeRead,
  type TextNodeRef,
} from './types';

const isTextNode = (node: BaseNode | null): node is TextNode => node !== null && node.type === 'TEXT';

function hasChildren(node: BaseNode): node is BaseNode & ChildrenMixin {
  return 'children' in node;
}

function toFontRef(font: FontName): FontRef {
  return { family: font.family, style: font.style };
}

function variableAliasId(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const alias = value as { type?: unknown; id?: unknown };
  return alias.type === 'VARIABLE_ALIAS' && typeof alias.id === 'string' ? alias.id : null;
}

/**
 * Real Figma implementation of {@link FontGateway}.
 * This is the only file allowed to reference `figma.*` for document data.
 */
export class FigmaGateway implements FontGateway {
  private readonly loaded = new Set<string>();
  private readonly loading = new Map<string, Promise<void>>();

  async getDocumentInfo(): Promise<DocumentInfo> {
    const page = figma.currentPage;
    const textNodeCount = page.findAll((node) => node.type === 'TEXT').length;
    return {
      documentName: figma.root.name,
      pageName: page.name,
      pageId: page.id,
      selectionCount: page.selection.length,
      textNodeCount,
    };
  }

  async listAvailableFonts(): Promise<FontRef[]> {
    const fonts = await figma.listAvailableFontsAsync();
    return uniqueFonts(fonts.map((entry) => toFontRef(entry.fontName)));
  }

  async loadFont(font: FontRef): Promise<void> {
    const key = makeFontKey(font);
    if (this.loaded.has(key)) return;
    const inFlight = this.loading.get(key);
    if (inFlight) return inFlight;

    const task = figma
      .loadFontAsync({ family: font.family, style: font.style })
      .then(() => {
        this.loaded.add(key);
      })
      .catch((error: unknown) => {
        throw new GatewayError(
          'font-load-failed',
          `Could not load "${font.family} ${font.style}": ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      })
      .finally(() => {
        this.loading.delete(key);
      });

    this.loading.set(key, task);
    return task;
  }

  async listTextNodeIds(scope: ScanScope): Promise<TextNodeRef[]> {
    const refs: TextNodeRef[] = [];
    const push = (node: TextNode): void => {
      refs.push({ id: node.id, name: node.name });
    };

    if (scope === 'selection') {
      for (const node of figma.currentPage.selection) {
        if (isTextNode(node)) push(node);
        if (hasChildren(node)) {
          for (const child of node.findAll((candidate) => candidate.type === 'TEXT')) {
            if (isTextNode(child)) push(child);
          }
        }
      }
      return refs;
    }

    if (scope === 'page') {
      for (const node of figma.currentPage.findAll((candidate) => candidate.type === 'TEXT')) {
        if (isTextNode(node)) push(node);
      }
      return refs;
    }

    for (const page of figma.root.children) {
      await page.loadAsync();
      for (const node of page.findAll((candidate) => candidate.type === 'TEXT')) {
        if (isTextNode(node)) push(node);
      }
    }
    return refs;
  }

  async readNode(nodeId: string): Promise<TextNodeRead | null> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) return null;

    let fonts: FontRef[] = [];
    if (node.characters.length > 0) {
      fonts = uniqueFonts(node.getRangeAllFontNames(0, node.characters.length).map(toFontRef));
    } else if (node.fontName !== figma.mixed) {
      fonts = [toFontRef(node.fontName)];
    }

    let instanceDepth = 0;
    let isMainComponentText = false;
    let nearestInstance: InstanceNode | null = null;
    let page: PageNode | null = null;
    let mainComponentAncestor: ComponentNode | ComponentSetNode | null = null;
    let parent: BaseNode | null = node.parent;
    while (parent) {
      if (parent.type === 'INSTANCE') {
        instanceDepth += 1;
        if (!nearestInstance) nearestInstance = parent;
      } else if (parent.type === 'COMPONENT' || parent.type === 'COMPONENT_SET') {
        if (instanceDepth === 0) isMainComponentText = true;
        if (!mainComponentAncestor) mainComponentAncestor = parent;
      } else if (parent.type === 'PAGE' && !page) {
        page = parent;
      }
      parent = parent.parent;
    }

    const instanceMain = nearestInstance ? await nearestInstance.getMainComponentAsync() : null;
    const component = nearestInstance ? instanceMain : mainComponentAncestor;

    const hasFontOverride =
      nearestInstance?.overrides.some(
        (override) => override.id === node.id && override.overriddenFields.includes('fontName'),
      ) ?? false;

    // Figma returns "" (not null) for text with no style applied, and `mixed`
    // when ranges disagree. Normalize both to null so downstream policies only
    // see real style links.
    const styleId = node.textStyleId;
    const textStyleId = typeof styleId === 'string' && styleId.length > 0 ? styleId : null;

    const bound = node.boundVariables;
    const aliasesFor = (field: FontVariableField): string[] => {
      const value = bound?.[field];
      const aliases = Array.isArray(value) ? value : value ? [value] : [];
      return aliases
        .map((alias) => (alias && typeof alias === 'object' && 'id' in alias ? String(alias.id) : ''))
        .filter((id) => id.length > 0);
    };

    return {
      id: node.id,
      name: node.name,
      pageId: page?.id ?? figma.currentPage.id,
      pageName: page?.name ?? figma.currentPage.name,
      instanceId: nearestInstance?.id ?? null,
      instanceName: nearestInstance?.name ?? null,
      componentId: component?.id ?? null,
      componentName: component?.name ?? null,
      characters: node.characters,
      fonts,
      boundFontVariables: {
        fontFamily: aliasesFor('fontFamily'),
        fontStyle: aliasesFor('fontStyle'),
        fontWeight: aliasesFor('fontWeight'),
      },
      textStyleId,
      isInstanceText: instanceDepth > 0,
      instanceDepth,
      isMainComponentText,
      hasFontOverride,
      visible: node.visible,
      locked: node.locked,
    };
  }

  async readRuns(nodeId: string): Promise<TextRun[] | null> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) return null;
    if (node.characters.length === 0) return [];
    return node.getStyledTextSegments(['fontName']).map((segment) => ({
      start: segment.start,
      end: segment.end,
      font: toFontRef(segment.fontName),
      text: segment.characters,
    }));
  }

  async setNodeFont(nodeId: string, font: FontRef): Promise<void> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    if (node.locked) throw new GatewayError('node-locked', `Text node "${node.name}" is locked.`);
    node.fontName = { family: font.family, style: font.style };
  }

  async setNodeRangeFont(nodeId: string, start: number, end: number, font: FontRef): Promise<void> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    if (node.locked) throw new GatewayError('node-locked', `Text node "${node.name}" is locked.`);
    node.setRangeFontName(start, end, { family: font.family, style: font.style });
  }

  private async resolveFontVariable(variableId: string, field: FontVariableField): Promise<Variable> {
    const variable = await figma.variables.getVariableByIdAsync(variableId);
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
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    if (node.locked) throw new GatewayError('node-locked', `Text node "${node.name}" is locked.`);
    const variable = await this.resolveFontVariable(variableId, field);
    node.setBoundVariable(field, variable);
  }

  async setNodeRangeBoundVariable(
    nodeId: string,
    start: number,
    end: number,
    field: FontVariableField,
    variableId: string,
  ): Promise<void> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) throw new GatewayError('node-deleted', `Text node "${nodeId}" no longer exists.`);
    if (node.locked) throw new GatewayError('node-locked', `Text node "${node.name}" is locked.`);
    const variable = await this.resolveFontVariable(variableId, field);
    node.setRangeBoundVariable(start, end, field, variable);
  }

  private currentFontAt(node: TextNode, range?: { start: number; end: number }): FontName | null {
    if (range) {
      const value = node.getRangeFontName(range.start, range.end);
      return value === figma.mixed ? null : value;
    }
    if (node.characters.length === 0) {
      return node.fontName === figma.mixed ? null : node.fontName;
    }
    return node.getRangeAllFontNames(0, node.characters.length)[0] ?? null;
  }

  /**
   * Resolves a STRING variable to its value for the node's mode, following alias
   * chains. Figma requires the resolved font to be loaded before a binding.
   */
  private async resolveStringVariable(variableId: string, node: TextNode): Promise<string | null> {
    let currentId = variableId;
    for (let depth = 0; depth < 3; depth += 1) {
      const variable = await figma.variables.getVariableByIdAsync(currentId);
      if (!variable) return null;
      const collection = await figma.variables.getVariableCollectionByIdAsync(
        variable.variableCollectionId,
      );
      const modeId =
        node.resolvedVariableModes?.[variable.variableCollectionId] ??
        collection?.defaultModeId ??
        Object.keys(variable.valuesByMode)[0];
      const raw = modeId ? variable.valuesByMode[modeId] : undefined;
      if (typeof raw === 'string') return raw;
      const aliasId = variableAliasId(raw);
      if (!aliasId) return null;
      currentId = aliasId;
    }
    return null;
  }

  async prepareVariableTarget(
    nodeId: string,
    target: VariableTarget,
    range?: { start: number; end: number },
  ): Promise<FontRef | null> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!isTextNode(node)) return null;
    const familyId = target.family?.id;
    const styleId = target.style?.id;
    // Binding only a numeric weight does not change the font face Figma loads.
    if (!familyId && !styleId) return null;

    const fallback = this.currentFontAt(node, range);
    const family = familyId ? await this.resolveStringVariable(familyId, node) : (fallback?.family ?? null);
    const style = styleId ? await this.resolveStringVariable(styleId, node) : (fallback?.style ?? null);
    if (!family || !style) return null;
    try {
      await this.loadFont({ family, style });
    } catch (error) {
      throw new GatewayError(
        'font-load-failed',
        `Variable target resolves to "${family} ${style}", which could not be loaded: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
    return { family, style };
  }

  async selectAndZoom(nodeId: string): Promise<void> {
    const node = await figma.getNodeByIdAsync(nodeId);
    if (!node) return;
    figma.currentPage.selection = [node as SceneNode];
    figma.viewport.scrollAndZoomIntoView([node as SceneNode]);
  }

  async listTextStyles(): Promise<TextStyleInfo[]> {
    const styles = await figma.getLocalTextStylesAsync();
    return styles.map((style) => ({
      id: style.id,
      name: style.name,
      font: toFontRef(style.fontName),
      remote: style.remote,
      isLibrary: style.remote,
    }));
  }

  async setTextStyleFont(styleId: string, font: FontRef): Promise<void> {
    const style = await figma.getStyleByIdAsync(styleId);
    if (!style || style.type !== 'TEXT') {
      throw new GatewayError('style-not-found', `Text style "${styleId}" no longer exists.`);
    }
    if (style.remote) {
      throw new GatewayError('style-remote', `Text style "${style.name}" is remote or from a library.`);
    }
    style.fontName = { family: font.family, style: font.style };
  }

  async listFontVariables(): Promise<FontVariablesSnapshot> {
    await figma.loadAllPagesAsync();

    const fieldsByVariable = new Map<string, Set<FontVariableField>>();
    const collectBindings = (bound: unknown): void => {
      if (!bound || typeof bound !== 'object') return;
      for (const field of ['fontFamily', 'fontStyle', 'fontWeight'] as const) {
        const value = (bound as Record<string, unknown>)[field];
        const aliases = Array.isArray(value) ? value : value ? [value] : [];
        for (const alias of aliases) {
          if (typeof alias !== 'object' || alias === null || !('id' in alias)) continue;
          const id = (alias as { id?: unknown }).id;
          if (typeof id !== 'string') continue;
          const fields = fieldsByVariable.get(id) ?? new Set<FontVariableField>();
          fields.add(field);
          fieldsByVariable.set(id, fields);
        }
      }
    };

    const textNodes = figma.root.findAll((node) => node.type === 'TEXT') as TextNode[];
    for (const node of textNodes) collectBindings(node.boundVariables);
    for (const style of await figma.getLocalTextStylesAsync()) collectBindings(style.boundVariables);

    const [collections, variables] = await Promise.all([
      figma.variables.getLocalVariableCollectionsAsync(),
      figma.variables.getLocalVariablesAsync(),
    ]);
    const collectionById = new Map(collections.map((collection) => [collection.id, collection]));
    const byCollection = new Map<string, FontVariableCollection>();
    const unsupported: FontVariablesSnapshot['unsupported'] = [];

    for (const variable of variables) {
      const collection = collectionById.get(variable.variableCollectionId);
      if (!collection) continue;
      const fields = fieldsByVariable.get(variable.id) ?? new Set<FontVariableField>();
      // Any local STRING/FLOAT variable can be chosen for a font field, even
      // when it is not bound yet. Other types can never drive font fields.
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

    return { collections: [...byCollection.values()], unsupported };
  }

  async setVariableValueForMode(variableId: string, modeId: string, value: string | number): Promise<void> {
    const variable = await figma.variables.getVariableByIdAsync(variableId);
    if (!variable) {
      throw new GatewayError('variable-not-found', `Variable "${variableId}" no longer exists.`);
    }
    if (variable.resolvedType !== 'STRING' && variable.resolvedType !== 'FLOAT') {
      throw new GatewayError(
        'variable-unsupported',
        `Variable "${variable.name}" has unsupported type ${variable.resolvedType}.`,
      );
    }
    if (!(modeId in variable.valuesByMode)) {
      throw new GatewayError('variable-mode-not-found', `Mode "${modeId}" is not valid for this variable.`);
    }
    variable.setValueForMode(modeId, value);
  }

  notify(message: string, options?: NotifyOptions): void {
    figma.notify(message, { error: options?.error ?? false, timeout: options?.timeout });
  }

  commitUndo(_label: string): void {
    const api = figma as unknown as { commitUndo?: () => void };
    api.commitUndo?.();
  }

  async getSettings(): Promise<Partial<PluginSettings> | null> {
    const stored: unknown =
      (await figma.clientStorage.getAsync(SETTINGS_KEY)) ??
      (await figma.clientStorage.getAsync(LEGACY_SETTINGS_KEY));
    if (stored === null || typeof stored !== 'object' || Array.isArray(stored)) return null;
    // Older versions stored a subset of today's settings. Return the object as-is:
    // the router merges each known field over defaults, so upgrades keep mappings
    // and window size instead of resetting everything.
    return stored as Partial<PluginSettings>;
  }

  async saveSettings(settings: PluginSettings): Promise<void> {
    await figma.clientStorage.setAsync(SETTINGS_KEY, settings);
  }

  resizeUi(width: number, height: number): void {
    figma.ui.resize(width, height);
  }
}
