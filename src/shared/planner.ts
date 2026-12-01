import type {
  FontKey,
  InstancePolicy,
  Mapping,
  PlanMode,
  ReplacementPlan,
  ReplacementPlanEntry,
  ScanScope,
  SkipReason,
  StyleLinkedPolicy,
  TextNodeSnapshot,
  TextRun,
} from './contracts';
import { makeFontKey } from './fontKey';
import type { FontRef } from './contracts';
import { resolveSegments } from './segments';

export interface PlanInput {
  mode: PlanMode;
  scope: ScanScope;
  nodes: TextNodeSnapshot[];
  mappings: Mapping[];
  availableFonts: FontRef[];
  /** Nodes the user explicitly excluded in the UI. */
  excludedNodeIds?: string[];
  /** Font runs for mixed nodes, fetched on demand by the router. */
  runsByNode?: Record<string, TextRun[]>;
  instancePolicy?: InstancePolicy;
  styleLinkedPolicy?: StyleLinkedPolicy;
  now?: () => number;
}

function normalizeMappings(mappings: Mapping[]): Mapping[] {
  const bySource = new Map<FontKey, Mapping>();
  for (const mapping of mappings) {
    if (!bySource.has(mapping.fromKey)) bySource.set(mapping.fromKey, mapping);
  }
  return [...bySource.values()].sort((a, b) => (a.fromKey < b.fromKey ? -1 : a.fromKey > b.fromKey ? 1 : 0));
}

type MixedResolution =
  { target: FontRef; ranges: Array<{ start: number; end: number }> } | { reason: SkipReason };

/**
 * A mixed node can only become one font in a single entry, because the plan
 * contract carries one `to` per node. Every mapped font must therefore agree on
 * the same target; runs already using that target are left alone.
 */
function resolveMixedNode(
  node: TextNodeSnapshot,
  mappings: Mapping[],
  targetBySource: Map<FontKey, FontRef>,
  availableKeys: Set<FontKey>,
  runs: TextRun[] | undefined,
): MixedResolution {
  if (!runs || runs.length === 0) return { reason: 'mixed-fonts' };

  const targets = new Map<FontKey, FontRef>();
  for (const font of node.fonts) {
    const target = targetBySource.get(makeFontKey(font));
    if (target) targets.set(makeFontKey(target), target);
  }
  if (targets.size !== 1) return { reason: 'mixed-fonts' };

  const [targetKey, target] = [...targets.entries()][0]!;
  if (!availableKeys.has(targetKey)) return { reason: 'missing-target-font' };

  const withSelf = mappings.some((mapping) => mapping.fromKey === targetKey)
    ? mappings
    : [...mappings, { fromKey: targetKey, to: target }];

  const resolution = resolveSegments({
    runs,
    mappings: withSelf,
    characterCount: node.characterCount,
  });
  if (resolution.replacements.length !== 1) return { reason: 'mixed-fonts' };

  const group = resolution.replacements[0];
  if (!group || group.ranges.length === 0) return { reason: 'mixed-fonts' };
  for (const segment of resolution.segments) {
    if (segment.action === 'replace') {
      if (!segment.target || makeFontKey(segment.target) !== targetKey) return { reason: 'mixed-fonts' };
    } else if (segment.reason !== 'already-target') {
      return { reason: 'mixed-fonts' };
    }
  }

  return { target: group.target, ranges: group.ranges };
}

/**
 * Builds a deterministic replacement plan. Pure: no gateway, no Figma, no time.
 * Mixed-font nodes are skipped until phase P6 provides per-range plans.
 * Locked nodes and style-linked nodes are skipped by default so the preview
 * never promises a write that apply would refuse or silently override.
 */
export function buildPlan(input: PlanInput): ReplacementPlan {
  const mappings = normalizeMappings(input.mappings);
  const targetBySource = new Map<FontKey, FontRef>();
  for (const mapping of mappings) targetBySource.set(mapping.fromKey, mapping.to);

  const availableKeys = new Set(input.availableFonts.map(makeFontKey));
  const excluded = new Set(input.excludedNodeIds ?? []);
  const instancePolicy: InstancePolicy = input.instancePolicy ?? 'skip';
  const styleLinkedPolicy: StyleLinkedPolicy = input.styleLinkedPolicy ?? 'skip';

  const sortedNodes = [...input.nodes].sort((a, b) =>
    a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0,
  );
  const entries: ReplacementPlanEntry[] = [];

  for (const node of sortedNodes) {
    const skip = (reason: SkipReason, to: FontRef | null = null): ReplacementPlanEntry => ({
      nodeId: node.nodeId,
      nodeName: node.name,
      from: node.fonts,
      to,
      action: 'skip',
      reason,
      wholeNode: false,
      ranges: [],
    });

    if (excluded.has(node.nodeId)) {
      entries.push(skip('excluded'));
      continue;
    }
    if (node.characterCount <= 0) {
      entries.push(skip('empty-text'));
      continue;
    }
    if (node.isInstanceText && instancePolicy === 'skip') {
      entries.push(skip('instance-main'));
      continue;
    }
    if (node.isLocked) {
      entries.push(skip('locked'));
      continue;
    }
    if (node.textStyleId !== null && styleLinkedPolicy === 'skip') {
      entries.push(skip('style-linked'));
      continue;
    }
    if (node.isMixed) {
      const mixed = resolveMixedNode(
        node,
        mappings,
        targetBySource,
        availableKeys,
        input.runsByNode?.[node.nodeId],
      );
      if ('reason' in mixed) {
        entries.push(skip(mixed.reason));
        continue;
      }
      entries.push({
        nodeId: node.nodeId,
        nodeName: node.name,
        from: node.fonts,
        to: mixed.target,
        action: 'replace',
        wholeNode: false,
        ranges: mixed.ranges,
      });
      continue;
    }

    const source = node.fonts[0];
    if (!source) {
      entries.push(skip('not-text'));
      continue;
    }

    const sourceKey = makeFontKey(source);
    const target = targetBySource.get(sourceKey);
    if (!target) {
      entries.push(skip('no-mapping'));
      continue;
    }

    const targetKey = makeFontKey(target);
    if (targetKey === sourceKey) {
      entries.push(skip('already-target', target));
      continue;
    }
    if (!availableKeys.has(targetKey)) {
      entries.push(skip('missing-target-font', target));
      continue;
    }

    entries.push({
      nodeId: node.nodeId,
      nodeName: node.name,
      from: [source],
      to: target,
      action: 'replace',
      wholeNode: true,
      ranges: [{ start: 0, end: node.characterCount }],
    });
  }

  const replace = entries.filter((entry) => entry.action === 'replace').length;
  return {
    mode: input.mode,
    scope: input.scope,
    entries,
    totals: { total: entries.length, replace, skip: entries.length - replace },
    mappings,
    generatedAt: (input.now ?? Date.now)(),
  };
}

/** Human-readable explanation for a skipped entry, used by the preview table. */
export function describeSkipReason(reason: SkipReason | undefined): string {
  switch (reason) {
    case 'mixed-fonts':
      return 'Mixed fonts — no single target for every run';
    case 'no-mapping':
      return 'No target font chosen';
    case 'missing-target-font':
      return 'Target font is not available';
    case 'already-target':
      return 'Already the target font';
    case 'excluded':
      return 'Excluded by you';
    case 'instance-main':
      return 'Inside a component instance';
    case 'locked':
      return 'Locked in Figma';
    case 'style-linked':
      return 'Linked to a text style (P8)';
    case 'empty-text':
      return 'Empty text node';
    case 'not-text':
      return 'No font on this node';
    case 'missing-source-font':
      return 'Source font is unavailable';
    default:
      return 'Skipped';
  }
}

/** Convenience for the UI: every mapping collapsed to one target font. */
export function consolidateMappings(sourceKeys: FontKey[], target: FontRef): Mapping[] {
  return sourceKeys.map((fromKey) => ({ fromKey, to: target }));
}

export function planEntriesByAction(plan: ReplacementPlan): {
  replace: ReplacementPlanEntry[];
  skip: ReplacementPlanEntry[];
} {
  return {
    replace: plan.entries.filter((entry) => entry.action === 'replace'),
    skip: plan.entries.filter((entry) => entry.action === 'skip'),
  };
}
