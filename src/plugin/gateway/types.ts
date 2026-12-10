import type {
  DocumentInfo,
  FontRef,
  FontVariableField,
  FontVariablesSnapshot,
  PluginSettings,
  ScanScope,
  TextRun,
  TextStyleInfo,
  VariableTarget,
} from '../../shared/contracts';

/** Minimal per-node read model. Missing-font detection happens in the service layer. */
export interface TextNodeRead {
  id: string;
  name: string;
  pageId: string;
  pageName: string;
  instanceId: string | null;
  instanceName: string | null;
  componentId: string | null;
  componentName: string | null;
  characters: string;
  /** Distinct fonts used across the node (more than one => mixed). */
  fonts: FontRef[];
  /** Variable ids bound to each font field on the node (whole-node bindings). */
  boundFontVariables: Partial<Record<FontVariableField, string[]>>;
  /**
   * Linked text-style id, or `null` when the node has no style (Figma reports an
   * empty string in that case) or mixed styles. Implementations must normalize.
   */
  textStyleId: string | null;
  isInstanceText: boolean;
  instanceDepth: number;
  isMainComponentText: boolean;
  hasFontOverride: boolean;
  visible: boolean;
  locked: boolean;
}

export interface TextNodeRef {
  id: string;
  name: string;
}

export interface NotifyOptions {
  error?: boolean;
  timeout?: number;
}

/**
 * The only seam through which services may touch Figma.
 *
 * Rule: `figma.*` is referenced exclusively by gateway implementations.
 * Every service, planner and UI component depends on this interface instead,
 * which keeps them unit-testable in plain Node.
 */
export interface FontGateway {
  getDocumentInfo(): Promise<DocumentInfo>;
  listAvailableFonts(): Promise<FontRef[]>;
  loadFont(font: FontRef): Promise<void>;

  listTextNodeIds(scope: ScanScope): Promise<TextNodeRef[]>;
  readNode(nodeId: string): Promise<TextNodeRead | null>;
  /** Styled-text runs for one node, used by the mixed-node inspector. */
  readRuns(nodeId: string): Promise<TextRun[] | null>;
  setNodeFont(nodeId: string, font: FontRef): Promise<void>;
  setNodeRangeFont(nodeId: string, start: number, end: number, font: FontRef): Promise<void>;
  /** Binds a font-field variable on the whole node. */
  setNodeBoundVariable(nodeId: string, field: FontVariableField, variableId: string): Promise<void>;
  /** Binds a font-field variable on one character range. */
  setNodeRangeBoundVariable(
    nodeId: string,
    start: number,
    end: number,
    field: FontVariableField,
    variableId: string,
  ): Promise<void>;
  /**
   * Loads the font a variable target resolves to on this node (using the node's
   * variable mode) so Figma accepts the binding, and returns that font. Weight-only
   * targets need no load and return null.
   */
  prepareVariableTarget(
    nodeId: string,
    target: VariableTarget,
    range?: { start: number; end: number },
  ): Promise<FontRef | null>;
  selectAndZoom(nodeId: string): Promise<void>;

  listTextStyles(): Promise<TextStyleInfo[]>;
  /** Updates a local text style's font; remote/library styles must throw style-remote. */
  setTextStyleFont(styleId: string, font: FontRef): Promise<void>;

  /** Font-family/style/weight variables bound on text nodes or styles, with modes. */
  listFontVariables(): Promise<FontVariablesSnapshot>;
  setVariableValueForMode(variableId: string, modeId: string, value: string | number): Promise<void>;

  notify(message: string, options?: NotifyOptions): void;
  /** Groups all mutations performed since the last call into one undo step. */
  commitUndo(label: string): void;

  getSettings(): Promise<Partial<PluginSettings> | null>;
  saveSettings(settings: PluginSettings): Promise<void>;
  resizeUi(width: number, height: number): void;
}

/** Thrown by gateway implementations; carries a contract error code. */
export class GatewayError extends Error {
  readonly code:
    | 'font-not-found'
    | 'font-load-failed'
    | 'node-locked'
    | 'node-deleted'
    | 'instance-text'
    | 'style-remote'
    | 'style-not-found'
    | 'variable-not-found'
    | 'variable-unsupported'
    | 'variable-mode-not-found'
    | 'internal';

  constructor(code: GatewayError['code'], message: string) {
    super(message);
    this.name = 'GatewayError';
    this.code = code;
  }
}
