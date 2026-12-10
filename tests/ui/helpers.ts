import { act, screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import type {
  ApplySummary,
  FontRef,
  PluginSettings,
  ReplacementPlan,
  ReplacementPlanEntry,
  ScanScope,
  ScanSummary,
  SkipReason,
} from '../../src/shared/contracts';
import { DEFAULT_SETTINGS } from '../../src/shared/contracts';
import type { PluginResponse, UiRequest } from '../../src/shared/messages';
import type { PluginRouter } from '../../src/plugin/router';
import type { UiTransport } from '../../src/ui/transport';

export const INTER: FontRef = { family: 'Inter', style: 'Regular' };
export const INTER_BOLD: FontRef = { family: 'Inter', style: 'Bold' };
export const INTER_SEMI_BOLD: FontRef = { family: 'Inter', style: 'Semi Bold' };
export const POPPINS_BOLD: FontRef = { family: 'Poppins', style: 'Bold' };
export const POPPINS_REGULAR: FontRef = { family: 'Poppins', style: 'Regular' };
export const POPPINS_SEMI_BOLD: FontRef = { family: 'Poppins', style: 'SemiBold' };
export const MONO_REGULAR: FontRef = { family: 'Roboto Mono', style: 'Regular' };

export const READY: Extract<PluginResponse, { type: 'ready' }> = {
  type: 'ready',
  info: {
    documentName: 'Test file',
    pageName: 'Page 1',
    pageId: '1:1',
    selectionCount: 1,
    textNodeCount: 2,
  },
  fonts: [INTER, INTER_BOLD, INTER_SEMI_BOLD, POPPINS_REGULAR, POPPINS_SEMI_BOLD, MONO_REGULAR],
  styles: [],
  settings: { ...DEFAULT_SETTINGS, scope: 'page' },
};

export const SCAN: ScanSummary = {
  scope: 'page',
  documentName: 'Test file',
  pageName: 'Page 1',
  selectionCount: 1,
  scannedTextNodes: 2,
  availableFonts: [INTER, POPPINS_BOLD],
  groups: [
    {
      key: 'inter::regular',
      font: INTER,
      count: 2,
      nodeIds: ['n1', 'n2'],
      mixedNodeIds: [],
      styleLinkedNodeIds: [],
      instanceNodeIds: [],
      missing: false,
    },
  ],
  nodes: [],
  missingFontKeys: [],
  mixedNodeCount: 0,
  cancelled: false,
  durationMs: 12,
};

function usageGroup(font: FontRef, count: number, nodeIds: string[]): ScanSummary['groups'][number] {
  return {
    key: `${font.family.toLowerCase()}::${font.style.toLowerCase()}`,
    font,
    count,
    nodeIds,
    mixedNodeIds: [],
    styleLinkedNodeIds: [],
    instanceNodeIds: [],
    missing: false,
  };
}

/** Inter Regular + Semi Bold, so weight-preserving targets can be asserted. */
export const FAMILY_SCAN: ScanSummary = {
  ...SCAN,
  scannedTextNodes: 3,
  availableFonts: [INTER, INTER_SEMI_BOLD, POPPINS_REGULAR, POPPINS_SEMI_BOLD, MONO_REGULAR],
  groups: [usageGroup(INTER, 2, ['n1', 'n2']), usageGroup(INTER_SEMI_BOLD, 1, ['n3'])],
};

export const MISSING_SCAN: ScanSummary = {
  ...FAMILY_SCAN,
  scannedTextNodes: 4,
  groups: [
    ...FAMILY_SCAN.groups,
    {
      ...usageGroup({ family: 'Missing Sans', style: 'Regular' }, 1, ['n4']),
      missing: true,
    },
  ],
  missingFontKeys: ['missing sans::regular'],
};

function replacementEntries(count: number): ReplacementPlanEntry[] {
  return Array.from({ length: count }, (_, index) => ({
    nodeId: `n${index + 1}`,
    nodeName: `Node ${index + 1}`,
    from: [INTER],
    to: POPPINS_BOLD,
    action: 'replace' as const,
    wholeNode: true,
    ranges: [{ start: 0, end: 5 }],
  }));
}

export interface PlanOptions {
  replace?: number;
  skip?: number;
  scope?: ScanScope;
  skipReasons?: SkipReason[];
}

export function planResponse(options: PlanOptions = {}): Extract<PluginResponse, { type: 'planResult' }> {
  const replace = options.replace ?? 1;
  const skip = options.skip ?? options.skipReasons?.length ?? 0;
  const replacements = replacementEntries(replace);
  const skips: ReplacementPlanEntry[] = (options.skipReasons ?? []).map((reason, index) => ({
    nodeId: `skip${index + 1}`,
    nodeName: `Skipped ${index + 1}`,
    from: [INTER],
    to: null,
    action: 'skip' as const,
    reason,
    wholeNode: false,
    ranges: [],
  }));
  const entries = [...replacements, ...skips];
  const plan: ReplacementPlan = {
    mode: 'pairwise',
    scope: options.scope ?? 'page',
    entries,
    totals: { total: replace + skip, replace, skip },
    mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    generatedAt: 0,
  };
  return { type: 'planResult', plan };
}

export function applyResponse(
  changed: number,
  overrides: Partial<ApplySummary> = {},
): Extract<PluginResponse, { type: 'applyResult' }> {
  return {
    type: 'applyResult',
    summary: {
      total: changed,
      changed,
      skipped: 0,
      failed: 0,
      durationMs: 5,
      entries: [],
      errors: [],
      ...overrides,
    },
  };
}

export function readyResponse(
  settings: Partial<PluginSettings> = {},
): Extract<PluginResponse, { type: 'ready' }> {
  return { ...READY, settings: { ...READY.settings, ...settings } };
}

/** Picks a font through the shared searchable combobox. */
export async function chooseFont(
  user: UserEvent,
  label: string,
  query: string,
  option: string | RegExp,
): Promise<void> {
  const input = await screen.findByRole('combobox', { name: label });
  await user.click(input);
  await user.clear(input);
  await user.type(input, query);
  await user.click(screen.getByRole('option', { name: option }));
}

/** Records outgoing requests and lets a test emit plugin responses. */
export class TestTransport implements UiTransport {
  readonly requests: UiRequest[] = [];
  private readonly listeners = new Set<(response: PluginResponse) => void>();

  send = (request: UiRequest): void => {
    this.requests.push(request);
  };

  subscribe = (listener: (response: PluginResponse) => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  emit(response: PluginResponse): void {
    for (const listener of [...this.listeners]) listener(response);
  }

  ofType<T extends UiRequest['type']>(type: T): Array<Extract<UiRequest, { type: T }>> {
    return this.requests.filter(
      (request): request is Extract<UiRequest, { type: T }> => request.type === type,
    );
  }
}

/**
 * Runs requests through the real router in order, so a settings change is always
 * processed before the plan request that follows it.
 */
export function createRouterTransport(router: PluginRouter): UiTransport {
  const listeners = new Set<(response: PluginResponse) => void>();
  let queue: Promise<void> = Promise.resolve();

  return {
    send(request) {
      queue = queue.then(async () => {
        try {
          const response = await router.handle(request);
          act(() => {
            for (const listener of [...listeners]) listener(response);
          });
        } catch (error) {
          act(() => {
            for (const listener of [...listeners]) {
              listener({
                type: 'error',
                error: { code: 'internal', message: error instanceof Error ? error.message : String(error) },
              });
            }
          });
        }
      });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
