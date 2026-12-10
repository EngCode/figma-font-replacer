import type {
  ApplySummary,
  AuditReport,
  DocumentInfo,
  FontKey,
  FontRef,
  FontVariablesSnapshot,
  Mapping,
  PlanMode,
  PluginError,
  PluginSettings,
  ReplacementPlan,
  ReplacementPlanEntry,
  ReplacementTarget,
  Result,
  ScanProgress,
  ScanScope,
  ScanSummary,
  SegmentOverride,
  StyleApplySummary,
  StyleUpdatePlan,
  TextRun,
  TextStyleInfo,
  VariableApplySummary,
  VariableBinding,
  VariableTarget,
  VariableUpdatePlan,
} from './contracts';
import { MAX_IGNORED_FONTS } from './contracts';
import { uniqueFonts, parseFontKey } from './fontKey';
import { variableTargetError, VARIABLE_TARGET_FIELDS } from './target';

/* ------------------------------------------------------------------ */
/* UI -> plugin requests                                              */
/* ------------------------------------------------------------------ */

export type UiRequest =
  | { type: 'ready' }
  | { type: 'close' }
  | { type: 'scan'; scope: ScanScope }
  | { type: 'cancel' }
  | {
      type: 'plan';
      mode: PlanMode;
      mappings: Mapping[];
      scope: ScanScope;
      segmentOverrides?: Record<string, SegmentOverride[]>;
    }
  | { type: 'preview'; plan: ReplacementPlan }
  | { type: 'apply'; plan: ReplacementPlan; confirm: boolean }
  | { type: 'applyStyles'; plan: StyleUpdatePlan; confirm: boolean }
  | { type: 'listFontVariables' }
  | { type: 'applyVariables'; plan: VariableUpdatePlan; confirm: boolean }
  | { type: 'locate'; nodeId: string }
  | { type: 'inspectNode'; nodeId: string }
  | { type: 'exportAudit'; report: AuditReport; format: 'csv' | 'text' }
  | { type: 'listStyles' }
  | { type: 'getSettings' }
  | { type: 'setSettings'; settings: Partial<PluginSettings> }
  | { type: 'resize'; width: number; height: number; final?: boolean };

/* ------------------------------------------------------------------ */
/* plugin -> UI responses                                             */
/* ------------------------------------------------------------------ */

export type PluginResponse =
  | { type: 'ready'; info: DocumentInfo; fonts: FontRef[]; styles: TextStyleInfo[]; settings: PluginSettings }
  | { type: 'scanProgress'; progress: ScanProgress }
  | { type: 'scanResult'; summary: ScanSummary }
  | { type: 'planResult'; plan: ReplacementPlan }
  | { type: 'previewResult'; plan: ReplacementPlan }
  | { type: 'applyResult'; summary: ApplySummary }
  | { type: 'styleApplyResult'; summary: StyleApplySummary }
  | { type: 'fontVariablesResult'; snapshot: FontVariablesSnapshot }
  | { type: 'variableApplyResult'; summary: VariableApplySummary }
  | { type: 'exportResult'; filename: string; content: string }
  | { type: 'stylesResult'; styles: TextStyleInfo[] }
  | { type: 'runsResult'; nodeId: string; runs: TextRun[] }
  | { type: 'settingsResult'; settings: PluginSettings }
  | { type: 'notify'; message: string; level: 'info' | 'success' | 'error' }
  | { type: 'error'; error: PluginError; requestType?: string };

/* ------------------------------------------------------------------ */
/* validation helpers                                                 */
/* ------------------------------------------------------------------ */

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function err(code: PluginError['code'], message: string, detail?: string): Result<never> {
  return { ok: false, error: detail === undefined ? { code, message } : { code, message, detail } };
}

export function readFont(value: unknown): FontRef | null {
  if (!isObject(value)) return null;
  const { family, style } = value;
  if (!isString(family) || !isString(style)) return null;
  if (!family.trim() || !style.trim()) return null;
  return { family, style };
}

export function readFontList(value: unknown): FontRef[] | null {
  if (!Array.isArray(value)) return null;
  const fonts: FontRef[] = [];
  for (const entry of value) {
    const font = readFont(entry);
    if (!font) return null;
    fonts.push(font);
  }
  return uniqueFonts(fonts);
}

export function readScope(value: unknown): ScanScope | null {
  return value === 'selection' || value === 'page' || value === 'file' ? value : null;
}

export function readMode(value: unknown): PlanMode | null {
  return value === 'pairwise' || value === 'consolidate' ? value : null;
}

export function readVariableBinding(value: unknown): VariableBinding | null {
  if (!isObject(value)) return null;
  const { id, name, collectionId, collectionName, resolvedType } = value;
  if (
    !isString(id) ||
    !id.trim() ||
    !isString(name) ||
    !name.trim() ||
    !isString(collectionId) ||
    !collectionId.trim() ||
    !isString(collectionName) ||
    !collectionName.trim() ||
    !isString(resolvedType) ||
    !resolvedType.trim()
  ) {
    return null;
  }
  return { id, name, collectionId, collectionName, resolvedType };
}

/**
 * Reads a literal font or a variable target. Plain font objects are accepted so
 * settings written by older versions keep working after the upgrade.
 */
export function readTarget(value: unknown): ReplacementTarget | null {
  const font = readFont(value);
  if (font) return font;
  if (!isObject(value) || value.kind !== 'variables') return null;

  const target: VariableTarget = { kind: 'variables' };
  let fields = 0;
  for (const field of VARIABLE_TARGET_FIELDS) {
    const raw = value[field];
    if (raw === undefined) continue;
    const binding = readVariableBinding(raw);
    if (!binding) return null;
    target[field] = binding;
    fields += 1;
  }
  if (fields === 0) return null;
  if (variableTargetError(target) !== null) return null;
  return target;
}

export function readMapping(value: unknown): Mapping | null {
  if (!isObject(value)) return null;
  const { fromKey, to } = value;
  if (!isString(fromKey) || !fromKey.trim()) return null;
  const target = readTarget(to);
  if (!target) return null;
  return { fromKey, to: target };
}

export function readMappings(value: unknown): Mapping[] | null {
  if (!Array.isArray(value)) return null;
  const out: Mapping[] = [];
  for (const entry of value) {
    const mapping = readMapping(entry);
    if (!mapping) return null;
    out.push(mapping);
  }
  return out;
}

function isPlanEntry(value: unknown): value is ReplacementPlanEntry {
  if (!isObject(value)) return false;
  if (!isString(value.nodeId) || !isString(value.nodeName)) return false;
  if (value.action !== 'replace' && value.action !== 'skip') return false;
  if (typeof value.wholeNode !== 'boolean') return false;
  if (value.from !== undefined && readFontList(value.from) === null) return false;
  if (value.to !== null && value.to !== undefined && readTarget(value.to) === null) return false;
  if (!Array.isArray(value.ranges)) return false;
  if (
    !value.ranges.every(
      (range) => isObject(range) && isNumber(range.start) && isNumber(range.end) && range.end >= range.start,
    )
  ) {
    return false;
  }
  if (value.rangeTargets !== undefined) {
    if (!Array.isArray(value.rangeTargets)) return false;
    if (
      !value.rangeTargets.every(
        (range) =>
          isObject(range) &&
          isNumber(range.start) &&
          isNumber(range.end) &&
          range.end >= range.start &&
          readTarget(range.to) !== null,
      )
    ) {
      return false;
    }
  }
  if (value.segments !== undefined) {
    if (!Array.isArray(value.segments)) return false;
    if (
      !value.segments.every(
        (segment) =>
          isObject(segment) &&
          isNumber(segment.start) &&
          isNumber(segment.end) &&
          segment.end >= segment.start &&
          readFont(segment.font) !== null &&
          isString(segment.text) &&
          (segment.to === null || readTarget(segment.to) !== null) &&
          (segment.action === 'replace' || segment.action === 'skip') &&
          isBoolean(segment.excluded),
      )
    ) {
      return false;
    }
  }
  return true;
}

/** Validates per-node segment overrides sent with a plan request. */
export function readSegmentOverrides(value: unknown): Record<string, SegmentOverride[]> | null {
  if (!isObject(value)) return null;
  const out: Record<string, SegmentOverride[]> = {};
  for (const [nodeId, entries] of Object.entries(value)) {
    if (!nodeId || !Array.isArray(entries)) return null;
    const overrides: SegmentOverride[] = [];
    for (const entry of entries) {
      if (!isObject(entry) || !isNumber(entry.start) || !isNumber(entry.end) || entry.end < entry.start) {
        return null;
      }
      if (entry.to === null) {
        overrides.push({ start: entry.start, end: entry.end, to: null });
        continue;
      }
      const target = readTarget(entry.to);
      if (!target) return null;
      overrides.push({ start: entry.start, end: entry.end, to: target });
    }
    out[nodeId] = overrides;
  }
  return out;
}

function isPlanTotals(value: unknown): boolean {
  return (
    isObject(value) &&
    isNumber(value.total) &&
    isNumber(value.replace) &&
    isNumber(value.skip) &&
    value.total === Number(value.replace) + Number(value.skip)
  );
}

export function isReplacementPlan(value: unknown): value is ReplacementPlan {
  if (!isObject(value)) return false;
  if (readMode(value.mode) === null) return false;
  if (readScope(value.scope) === null) return false;
  if (!Array.isArray(value.entries) || !value.entries.every(isPlanEntry)) return false;
  if (!isPlanTotals(value.totals)) return false;
  if (readMappings(value.mappings) === null) return false;
  return isNumber(value.generatedAt);
}

function isUsageGroup(value: unknown): boolean {
  if (!isObject(value)) return false;
  if (!isString(value.key)) return false;
  if (readFont(value.font) === null) return false;
  if (!isNumber(value.count)) return false;
  return Array.isArray(value.nodeIds);
}

export function isScanSummary(value: unknown): value is ScanSummary {
  if (!isObject(value)) return false;
  if (readScope(value.scope) === null) return false;
  if (!isString(value.documentName) || !isString(value.pageName)) return false;
  if (!isNumber(value.scannedTextNodes) || !isNumber(value.mixedNodeCount)) return false;
  if (!isBoolean(value.cancelled) || !isNumber(value.durationMs)) return false;
  if (!Array.isArray(value.groups) || !value.groups.every(isUsageGroup)) return false;
  if (!Array.isArray(value.nodes)) return false;
  return readFontList(value.availableFonts) !== null && Array.isArray(value.missingFontKeys);
}

export function isApplySummary(value: unknown): value is ApplySummary {
  if (!isObject(value)) return false;
  for (const field of ['total', 'changed', 'skipped', 'failed', 'durationMs'] as const) {
    if (!isNumber(value[field])) return false;
  }
  if (!Array.isArray(value.entries) || !value.entries.every(isPlanEntry)) return false;
  return Array.isArray(value.errors);
}

function isStyleUpdatePlan(value: unknown): value is StyleUpdatePlan {
  if (!isObject(value)) return false;
  if (!isObject(value.totals)) return false;
  if (!isNumber(value.totals.total) || !isNumber(value.totals.update) || !isNumber(value.totals.skip)) {
    return false;
  }
  if (value.totals.total !== value.totals.update + value.totals.skip) return false;
  if (!Array.isArray(value.entries) || !Array.isArray(value.skipped)) return false;
  if (value.entries.length !== value.totals.update || value.skipped.length !== value.totals.skip)
    return false;
  const entriesOk = value.entries.every(
    (entry) =>
      isObject(entry) &&
      isString(entry.styleId) &&
      isString(entry.styleName) &&
      readFont(entry.from) !== null &&
      readFont(entry.to) !== null,
  );
  if (!entriesOk) return false;
  return value.skipped.every(
    (entry) =>
      isObject(entry) && isString(entry.styleId) && isString(entry.styleName) && isString(entry.reason),
  );
}

function isStyleApplySummary(value: unknown): value is StyleApplySummary {
  if (!isObject(value)) return false;
  for (const field of ['total', 'updated', 'skipped', 'failed', 'durationMs'] as const) {
    if (!isNumber(value[field])) return false;
  }
  return Array.isArray(value.errors);
}

const FONT_VARIABLE_FIELDS = new Set(['fontFamily', 'fontStyle', 'fontWeight']);

function isFontVariablesSnapshot(value: unknown): value is FontVariablesSnapshot {
  if (!isObject(value) || !Array.isArray(value.collections) || !Array.isArray(value.unsupported)) {
    return false;
  }
  const collectionsOk = value.collections.every(
    (collection) =>
      isObject(collection) &&
      isString(collection.id) &&
      isString(collection.name) &&
      Array.isArray(collection.modes) &&
      collection.modes.every((mode) => isObject(mode) && isString(mode.modeId) && isString(mode.name)) &&
      Array.isArray(collection.variables) &&
      collection.variables.every(
        (variable) =>
          isObject(variable) &&
          isString(variable.id) &&
          isString(variable.name) &&
          isString(variable.collectionId) &&
          isString(variable.collectionName) &&
          isString(variable.resolvedType) &&
          Array.isArray(variable.fields) &&
          variable.fields.every((field) => isString(field) && FONT_VARIABLE_FIELDS.has(field)) &&
          Array.isArray(variable.valuesByMode) &&
          variable.valuesByMode.every(
            (entry) =>
              isObject(entry) &&
              isString(entry.modeId) &&
              isString(entry.modeName) &&
              (entry.value === null || isString(entry.value) || isNumber(entry.value)),
          ),
      ),
  );
  if (!collectionsOk) return false;
  return value.unsupported.every(
    (entry) =>
      isObject(entry) &&
      isString(entry.id) &&
      isString(entry.name) &&
      isString(entry.resolvedType) &&
      isString(entry.reason),
  );
}

function isVariableUpdatePlan(value: unknown): value is VariableUpdatePlan {
  if (!isObject(value) || !isObject(value.totals) || !Array.isArray(value.entries)) return false;
  if (!isNumber(value.totals.total) || !isNumber(value.totals.update)) return false;
  if (value.totals.total !== value.totals.update || value.entries.length !== value.totals.update)
    return false;
  return value.entries.every(
    (entry) =>
      isObject(entry) &&
      isString(entry.variableId) &&
      isString(entry.variableName) &&
      isString(entry.modeId) &&
      isString(entry.modeName) &&
      (isString(entry.value) || isNumber(entry.value)),
  );
}

function isVariableApplySummary(value: unknown): value is VariableApplySummary {
  if (!isObject(value)) return false;
  for (const field of ['total', 'updated', 'failed', 'durationMs'] as const) {
    if (!isNumber(value[field])) return false;
  }
  return Array.isArray(value.errors);
}

export function isAuditReport(value: unknown): value is AuditReport {
  if (!isObject(value)) return false;
  if (readScope(value.scope) === null || readMode(value.mode) === null) return false;
  if (!isString(value.documentName) || !isString(value.pageName)) return false;
  if (readMappings(value.mappings) === null) return false;
  if (!isPlanTotals(value.totals)) return false;
  if (!Array.isArray(value.entries) || !value.entries.every(isPlanEntry)) return false;
  return isString(value.generatedAt);
}

function isDocumentInfo(value: unknown): value is DocumentInfo {
  return (
    isObject(value) &&
    isString(value.documentName) &&
    isString(value.pageName) &&
    isString(value.pageId) &&
    isNumber(value.selectionCount) &&
    isNumber(value.textNodeCount)
  );
}

function isTextStyleInfo(value: unknown): value is TextStyleInfo {
  return (
    isObject(value) &&
    isString(value.id) &&
    isString(value.name) &&
    isBoolean(value.remote) &&
    isBoolean(value.isLibrary) &&
    (value.font === null || readFont(value.font) !== null)
  );
}

export function isTextRun(value: unknown): value is TextRun {
  return (
    isObject(value) &&
    isNumber(value.start) &&
    isNumber(value.end) &&
    value.end >= value.start &&
    isString(value.text) &&
    readFont(value.font) !== null
  );
}

const isErrorCode = (value: unknown): value is PluginError['code'] => isString(value);
const isPluginError = (value: unknown): value is PluginError =>
  isObject(value) && isErrorCode(value.code) && isString(value.message);

/** Validates, dedupes and sorts the persisted missing-font ignore list. */
export function readIgnoredFontKeys(value: unknown): FontKey[] | null {
  if (!Array.isArray(value)) return null;
  const keys = new Set<FontKey>();
  for (const entry of value) {
    if (!isString(entry) || entry.length === 0 || entry.length > 200) return null;
    if (parseFontKey(entry) === null) return null;
    keys.add(entry);
  }
  return [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).slice(0, MAX_IGNORED_FONTS);
}

export function isPluginSettings(value: unknown): value is PluginSettings {
  if (!isObject(value)) return false;
  if (readScope(value.scope) === null) return false;
  if (readMappings(value.mappings) === null) return false;
  if (readIgnoredFontKeys(value.ignoredFontKeys) === null) return false;
  if (!isNumber(value.uiWidth) || !isNumber(value.uiHeight)) return false;
  if (!isBoolean(value.showMixed)) return false;
  if (
    value.instancePolicy !== 'skip' &&
    value.instancePolicy !== 'overrides-only' &&
    value.instancePolicy !== 'push-to-main' &&
    value.instancePolicy !== 'all'
  ) {
    return false;
  }
  return value.styleLinkedPolicy === 'skip' || value.styleLinkedPolicy === 'replace';
}

/* ------------------------------------------------------------------ */
/* parsers                                                            */
/* ------------------------------------------------------------------ */

export function parseUiRequest(input: unknown): Result<UiRequest> {
  if (!isObject(input)) return err('invalid-payload', 'Message must be an object.');
  const type = input.type;
  if (!isString(type)) return err('invalid-payload', 'Message is missing a "type" string.');

  switch (type) {
    case 'ready':
    case 'cancel':
    case 'close':
    case 'getSettings':
    case 'listStyles':
      return ok({ type });

    case 'scan': {
      const scope = readScope(input.scope);
      return scope ? ok({ type: 'scan', scope }) : err('invalid-payload', 'scan requires a valid scope.');
    }

    case 'plan': {
      const mode = readMode(input.mode);
      const mappings = readMappings(input.mappings);
      const scope = readScope(input.scope);
      if (!mode || !mappings || !scope)
        return err('invalid-payload', 'plan requires mode, mappings and scope.');
      const parsedOverrides =
        input.segmentOverrides === undefined ? undefined : readSegmentOverrides(input.segmentOverrides);
      if (input.segmentOverrides !== undefined && !parsedOverrides)
        return err('invalid-payload', 'plan.segmentOverrides is malformed.');
      return ok({ type: 'plan', mode, mappings, scope, segmentOverrides: parsedOverrides ?? undefined });
    }

    case 'preview': {
      if (!isReplacementPlan(input.plan)) return err('invalid-payload', 'preview requires a valid plan.');
      return ok({ type: 'preview', plan: input.plan });
    }

    case 'apply': {
      if (!isReplacementPlan(input.plan)) return err('invalid-payload', 'apply requires a valid plan.');
      if (!isBoolean(input.confirm)) return err('invalid-payload', 'apply requires a boolean confirm flag.');
      return ok({ type: 'apply', plan: input.plan, confirm: input.confirm });
    }

    case 'applyStyles': {
      if (!isStyleUpdatePlan(input.plan))
        return err('invalid-payload', 'applyStyles requires a valid style plan.');
      if (!isBoolean(input.confirm))
        return err('invalid-payload', 'applyStyles requires a boolean confirm flag.');
      return ok({ type: 'applyStyles', plan: input.plan, confirm: input.confirm });
    }

    case 'listFontVariables':
      return ok({ type: 'listFontVariables' });

    case 'applyVariables': {
      if (!isVariableUpdatePlan(input.plan))
        return err('invalid-payload', 'applyVariables requires a valid variable plan.');
      if (!isBoolean(input.confirm))
        return err('invalid-payload', 'applyVariables requires a boolean confirm flag.');
      return ok({ type: 'applyVariables', plan: input.plan, confirm: input.confirm });
    }

    case 'locate': {
      return isString(input.nodeId) && input.nodeId
        ? ok({ type: 'locate', nodeId: input.nodeId })
        : err('invalid-payload', 'locate requires a nodeId.');
    }

    case 'inspectNode': {
      return isString(input.nodeId) && input.nodeId
        ? ok({ type: 'inspectNode', nodeId: input.nodeId })
        : err('invalid-payload', 'inspectNode requires a nodeId.');
    }

    case 'exportAudit': {
      if (!isAuditReport(input.report)) return err('invalid-payload', 'exportAudit requires a valid report.');
      const format = input.format;
      if (format !== 'csv' && format !== 'text')
        return err('invalid-payload', 'format must be "csv" or "text".');
      return ok({ type: 'exportAudit', report: input.report, format });
    }

    case 'setSettings': {
      if (!isObject(input.settings)) return err('invalid-payload', 'setSettings requires a settings object.');
      return ok({ type: 'setSettings', settings: input.settings as Partial<PluginSettings> });
    }

    case 'resize': {
      if (!isNumber(input.width) || !isNumber(input.height)) {
        return err('invalid-payload', 'resize requires numeric width and height.');
      }
      if (input.final !== undefined && !isBoolean(input.final)) {
        return err('invalid-payload', 'resize final flag must be a boolean.');
      }
      return ok({ type: 'resize', width: input.width, height: input.height, final: input.final });
    }

    default:
      return err('unknown-request', `Unknown request type "${type}".`);
  }
}

export function parsePluginResponse(input: unknown): Result<PluginResponse> {
  if (!isObject(input)) return err('invalid-payload', 'Response must be an object.');
  const type = input.type;
  if (!isString(type)) return err('invalid-payload', 'Response is missing a "type" string.');

  switch (type) {
    case 'ready': {
      const fonts = readFontList(input.fonts);
      if (!isDocumentInfo(input.info) || !fonts) return err('invalid-payload', 'Malformed ready response.');
      if (!Array.isArray(input.styles) || !input.styles.every(isTextStyleInfo)) {
        return err('invalid-payload', 'ready.styles is malformed.');
      }
      if (!isPluginSettings(input.settings)) return err('invalid-payload', 'ready.settings is malformed.');
      return ok({ type: 'ready', info: input.info, fonts, styles: input.styles, settings: input.settings });
    }

    case 'scanProgress': {
      const progress = input.progress;
      if (
        !isObject(progress) ||
        !isNumber(progress.scanned) ||
        !isNumber(progress.total) ||
        !(progress.phase === 'listing' || progress.phase === 'reading' || progress.phase === 'done')
      ) {
        return err('invalid-payload', 'Malformed scanProgress.');
      }
      return ok({ type: 'scanProgress', progress: progress as unknown as ScanProgress });
    }

    case 'scanResult':
      return isScanSummary(input.summary)
        ? ok({ type: 'scanResult', summary: input.summary })
        : err('invalid-payload', 'Malformed scanResult.');

    case 'planResult':
    case 'previewResult': {
      if (!isReplacementPlan(input.plan)) return err('invalid-payload', `Malformed ${type}.`);
      return type === 'planResult'
        ? ok({ type: 'planResult', plan: input.plan })
        : ok({ type: 'previewResult', plan: input.plan });
    }

    case 'applyResult':
      return isApplySummary(input.summary)
        ? ok({ type: 'applyResult', summary: input.summary })
        : err('invalid-payload', 'Malformed applyResult.');

    case 'styleApplyResult':
      return isStyleApplySummary(input.summary)
        ? ok({ type: 'styleApplyResult', summary: input.summary })
        : err('invalid-payload', 'Malformed styleApplyResult.');

    case 'fontVariablesResult':
      return isFontVariablesSnapshot(input.snapshot)
        ? ok({ type: 'fontVariablesResult', snapshot: input.snapshot })
        : err('invalid-payload', 'Malformed fontVariablesResult.');

    case 'variableApplyResult':
      return isVariableApplySummary(input.summary)
        ? ok({ type: 'variableApplyResult', summary: input.summary })
        : err('invalid-payload', 'Malformed variableApplyResult.');

    case 'exportResult': {
      if (!isString(input.filename) || !isString(input.content)) {
        return err('invalid-payload', 'Malformed exportResult.');
      }
      return ok({ type: 'exportResult', filename: input.filename, content: input.content });
    }

    case 'stylesResult': {
      if (!Array.isArray(input.styles) || !input.styles.every(isTextStyleInfo)) {
        return err('invalid-payload', 'Malformed stylesResult.');
      }
      return ok({ type: 'stylesResult', styles: input.styles });
    }

    case 'runsResult': {
      if (!isString(input.nodeId) || !Array.isArray(input.runs) || !input.runs.every(isTextRun)) {
        return err('invalid-payload', 'Malformed runsResult.');
      }
      return ok({ type: 'runsResult', nodeId: input.nodeId, runs: input.runs });
    }

    case 'settingsResult':
      return isPluginSettings(input.settings)
        ? ok({ type: 'settingsResult', settings: input.settings })
        : err('invalid-payload', 'Malformed settingsResult.');

    case 'notify': {
      if (!isString(input.message)) return err('invalid-payload', 'Malformed notify.');
      const level =
        input.level === 'success' || input.level === 'error' || input.level === 'info' ? input.level : 'info';
      return ok({ type: 'notify', message: input.message, level });
    }

    case 'error': {
      if (!isPluginError(input.error)) return err('invalid-payload', 'Malformed error.');
      return isString(input.requestType)
        ? ok({ type: 'error', error: input.error, requestType: input.requestType })
        : ok({ type: 'error', error: input.error });
    }

    default:
      return err('unknown-request', `Unknown response type "${type}".`);
  }
}

export function isUiRequestOfType<T extends UiRequest['type']>(
  request: UiRequest,
  type: T,
): request is Extract<UiRequest, { type: T }> {
  return request.type === type;
}
