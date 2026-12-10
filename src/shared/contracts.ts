/**
 * Domain contracts shared by the plugin (Figma sandbox) and the UI.
 *
 * Rules:
 * - This module is pure TypeScript: no `figma.*` calls, no DOM access.
 * - Everything crossing `postMessage` must be structured-clone friendly
 *   (no Error instances, no functions, no class instances).
 */

/** A concrete font, as Figma identifies it. */
export interface FontRef {
  family: string;
  style: string;
}

/** Normalised key for a font: `family::style` (see fontKey.ts). */
export type FontKey = string;

/** A workspace variable that can drive one font field. */
export interface VariableBinding {
  id: string;
  name: string;
  collectionId: string;
  collectionName: string;
  resolvedType: string;
}

/**
 * Variable-driven replacement target. Family and style bind STRING variables,
 * weight binds a FLOAT variable, and at least one field must be selected.
 */
export interface VariableTarget {
  kind: 'variables';
  family?: VariableBinding;
  style?: VariableBinding;
  weight?: VariableBinding;
}

/**
 * A mapping can replace a source font with a literal font or with one or more
 * variable bindings. Variable targets are discriminated by `kind`.
 */
export type ReplacementTarget = FontRef | VariableTarget;

export type ScanScope = 'selection' | 'page' | 'file';

export type PlanMode = 'pairwise' | 'consolidate';

export type ReplacementAction = 'replace' | 'skip';

export type SkipReason =
  | 'mixed-fonts'
  | 'no-mapping'
  | 'missing-target-font'
  | 'already-target'
  | 'excluded'
  | 'instance-main'
  | 'instance-no-override'
  | 'main-component'
  | 'locked'
  | 'style-linked'
  | 'ignored'
  | 'empty-text'
  | 'not-text'
  | 'missing-source-font';

/** A contiguous stretch of text using one font. */
export interface TextRun {
  start: number;
  end: number;
  font: FontRef;
  text: string;
}

/** Per-node read model produced by the gateway, before aggregation. */
export interface TextNodeSnapshot {
  nodeId: string;
  name: string;
  pageId: string;
  pageName: string;
  /** Nearest instance owner, when the text lives in an instance. */
  instanceId: string | null;
  instanceName: string | null;
  /** Owning main component (direct for main text, via instance lookup otherwise). */
  componentId: string | null;
  componentName: string | null;
  characterCount: number;
  /** Every distinct font used by the node; more than one means "mixed". */
  fonts: FontRef[];
  isMixed: boolean;
  /** True when at least one font used by the node is not available to the plugin. */
  hasMissingFont: boolean;
  textStyleId: string | null;
  /** Text override living inside a component instance. */
  isInstanceText: boolean;
  /** Number of INSTANCE ancestors (0 outside instances, 2+ nested). */
  instanceDepth: number;
  /** Text owned by a main component/component set, not an instance. */
  isMainComponentText: boolean;
  /** Existing direct fontName override on the nearest instance. */
  hasFontOverride: boolean;
  isHidden: boolean;
  isLocked: boolean;
  /** First characters of the node, trimmed for table previews. */
  sample: string;
}

/** Aggregated usage of one font across the scanned scope. */
export interface FontUsageGroup {
  key: FontKey;
  font: FontRef;
  /** Number of text nodes using this font (a mixed node counts once per font). */
  count: number;
  nodeIds: string[];
  mixedNodeIds: string[];
  styleLinkedNodeIds: string[];
  instanceNodeIds: string[];
  missing: boolean;
}

export interface DocumentInfo {
  documentName: string;
  pageName: string;
  pageId: string;
  selectionCount: number;
  textNodeCount: number;
}

export interface TextStyleInfo {
  id: string;
  name: string;
  font: FontRef | null;
  remote: boolean;
  isLibrary: boolean;
}

export interface ScanSummary {
  scope: ScanScope;
  documentName: string;
  pageName: string;
  selectionCount: number;
  scannedTextNodes: number;
  /** Nodes and fonts seen during the scan. */
  availableFonts: FontRef[];
  groups: FontUsageGroup[];
  nodes: TextNodeSnapshot[];
  missingFontKeys: FontKey[];
  mixedNodeCount: number;
  cancelled: boolean;
  durationMs: number;
}

export interface ScanProgress {
  scanned: number;
  total: number;
  phase: 'listing' | 'reading' | 'done';
}

/** One user-authored source -> target rule. */
export interface Mapping {
  fromKey: FontKey;
  to: ReplacementTarget;
}

/** Character range to rewrite, in code-unit offsets. */
export interface RangePlan {
  start: number;
  end: number;
}

/** One range with its own target font, used when a mixed node has several targets. */
export interface RangeTarget extends RangePlan {
  to: ReplacementTarget;
}

/** A resolved mixed-node segment shown in the review editor. */
export interface PlanSegment {
  start: number;
  end: number;
  font: FontRef;
  text: string;
  /** Intended target, or null when this range stays untouched. */
  to: ReplacementTarget | null;
  action: 'replace' | 'skip';
  excluded: boolean;
  reason?: SkipReason;
}

/** A user override for one mixed-node segment. `to: null` excludes it. */
export interface SegmentOverride {
  start: number;
  end: number;
  to: ReplacementTarget | null;
}

export interface ReplacementPlanEntry {
  nodeId: string;
  nodeName: string;
  from: FontRef[];
  to: ReplacementTarget | null;
  action: ReplacementAction;
  reason?: SkipReason;
  /** Whole-node replace (set `fontName`) vs. per-range rewrite (P6+). */
  wholeNode: boolean;
  ranges: RangePlan[];
  /** Authoritative per-range targets for mixed entries; apply prefers this. */
  rangeTargets?: RangeTarget[];
  /** Resolved segments for the mixed-node review editor. */
  segments?: PlanSegment[];
}

export interface ReplacementPlanTotals {
  total: number;
  replace: number;
  skip: number;
}

export interface ReplacementPlan {
  mode: PlanMode;
  scope: ScanScope;
  entries: ReplacementPlanEntry[];
  totals: ReplacementPlanTotals;
  /** Normalised mappings actually used by the plan. */
  mappings: Mapping[];
  /** Epoch ms, informational only; excluded from audit output for determinism. */
  generatedAt: number;
}

export type InstancePolicy = 'skip' | 'overrides-only' | 'push-to-main' | 'all';

/** What to do with text nodes linked to a text style. P8 updates style definitions. */
export type StyleLinkedPolicy = 'skip' | 'replace';

export type PluginErrorCode =
  | 'unknown-request'
  | 'invalid-payload'
  | 'scan-failed'
  | 'plan-failed'
  | 'apply-failed'
  | 'font-not-found'
  | 'font-load-failed'
  | 'node-locked'
  | 'node-deleted'
  | 'node-changed'
  | 'style-remote'
  | 'style-not-found'
  | 'variable-not-found'
  | 'variable-unsupported'
  | 'variable-mode-not-found'
  | 'instance-text'
  | 'not-implemented'
  | 'cancelled'
  | 'invalid-settings'
  | 'internal';

export interface PluginError {
  code: PluginErrorCode;
  message: string;
  /** Optional human-oriented detail; never a stack trace. */
  detail?: string;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: PluginError };

export interface ApplyError {
  nodeId?: string;
  nodeName?: string;
  code: PluginErrorCode;
  message: string;
}

export interface ApplySummary {
  total: number;
  changed: number;
  skipped: number;
  failed: number;
  durationMs: number;
  entries: ReplacementPlanEntry[];
  errors: ApplyError[];
}

export type StyleSkipReason =
  'remote' | 'missing-font' | 'no-mapping' | 'already-target' | 'missing-target-font' | 'ignored';

export interface StyleUpdateEntry {
  styleId: string;
  styleName: string;
  from: FontRef;
  to: FontRef;
}

export interface StyleUpdateSkip {
  styleId: string;
  styleName: string;
  reason: StyleSkipReason;
}

/** A style-level update plan, deliberately separate from node rewrites. */
export interface StyleUpdatePlan {
  entries: StyleUpdateEntry[];
  skipped: StyleUpdateSkip[];
  totals: { total: number; update: number; skip: number };
}

export interface StyleApplySummary {
  total: number;
  updated: number;
  skipped: number;
  failed: number;
  durationMs: number;
  errors: ApplyError[];
}

export type FontVariableField = 'fontFamily' | 'fontStyle' | 'fontWeight';

export interface FontVariableMode {
  modeId: string;
  name: string;
}

export interface FontVariableModeValue {
  modeId: string;
  modeName: string;
  value: string | number | null;
}

export interface FontVariableInfo {
  id: string;
  name: string;
  collectionId: string;
  collectionName: string;
  resolvedType: string;
  /** Text fields this variable is bound to. */
  fields: FontVariableField[];
  valuesByMode: FontVariableModeValue[];
}

export interface FontVariableCollection {
  id: string;
  name: string;
  modes: FontVariableMode[];
  variables: FontVariableInfo[];
}

export interface UnsupportedVariable {
  id: string;
  name: string;
  resolvedType: string;
  reason: 'not-bound-to-font' | 'unsupported-type';
}

export interface FontVariablesSnapshot {
  collections: FontVariableCollection[];
  unsupported: UnsupportedVariable[];
}

export interface VariableValueUpdate {
  variableId: string;
  variableName: string;
  modeId: string;
  modeName: string;
  value: string | number;
}

export interface VariableUpdatePlan {
  entries: VariableValueUpdate[];
  totals: { total: number; update: number };
}

export interface VariableApplySummary {
  total: number;
  updated: number;
  failed: number;
  durationMs: number;
  errors: ApplyError[];
}

export interface AuditReport {
  scope: ScanScope;
  documentName: string;
  pageName: string;
  mode: PlanMode;
  mappings: Mapping[];
  totals: ReplacementPlanTotals;
  entries: ReplacementPlanEntry[];
  missingFontKeys: FontKey[];
  mixedNodeCount: number;
  generatedAt: string;
}

export interface PluginSettings {
  scope: ScanScope;
  mappings: Mapping[];
  uiWidth: number;
  uiHeight: number;
  showMixed: boolean;
  instancePolicy: InstancePolicy;
  styleLinkedPolicy: StyleLinkedPolicy;
  /** UI theme: follow Figma/OS, or force light/dark. */
  theme: ThemeMode;
  /** Missing-font keys the user chose to ignore. */
  ignoredFontKeys: FontKey[];
}

export type ThemeMode = 'auto' | 'light' | 'dark';

export const DEFAULT_SETTINGS: PluginSettings = {
  scope: 'selection',
  mappings: [],
  uiWidth: 720,
  uiHeight: 560,
  showMixed: true,
  instancePolicy: 'skip',
  styleLinkedPolicy: 'skip',
  theme: 'auto',
  ignoredFontKeys: [],
};

/** Current storage key; the v1 key is read once for migration. */
export const SETTINGS_KEY = 'fontSwap.settings.v2';
export const LEGACY_SETTINGS_KEY = 'fontSwap.settings.v1';
export const MAX_IGNORED_FONTS = 500;
