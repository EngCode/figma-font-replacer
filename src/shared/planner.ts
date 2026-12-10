import type {
  FontKey,
  FontRef,
  InstancePolicy,
  Mapping,
  PlanMode,
  PlanSegment,
  RangeTarget,
  ReplacementPlan,
  ReplacementPlanEntry,
  ReplacementTarget,
  ScanScope,
  SegmentOverride,
  SkipReason,
  StyleLinkedPolicy,
  TextNodeSnapshot,
  TextRun,
} from './contracts';
import { makeFontKey } from './fontKey';
import { isVariableTarget } from './target';
import { resolveSegments, type ResolvedSegment } from './segments';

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
  /** Per-range target/exclusion edits from the segment review. */
  segmentOverrides?: Record<string, SegmentOverride[]>;
  /** Missing-font keys the user chose to ignore. */
  ignoredFontKeys?: FontKey[];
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
  | {
      target: ReplacementTarget | null;
      ranges: Array<{ start: number; end: number }>;
      rangeTargets: RangeTarget[];
      segments: PlanSegment[];
    }
  | { reason: SkipReason; segments?: PlanSegment[] };

const MAX_SEGMENT_TEXT = 80;

function mixedSkipReason(segments: ResolvedSegment[]): SkipReason {
  if (segments.length === 0) return 'mixed-fonts';
  if (segments.every((segment) => segment.reason === 'excluded')) return 'excluded';
  const actionable = segments.filter((segment) => segment.reason !== 'already-target');
  if (actionable.length > 0 && actionable.every((segment) => segment.reason === 'ignored')) {
    return 'ignored';
  }
  if (actionable.length > 0 && actionable.every((segment) => segment.reason === 'missing-source-font')) {
    return 'missing-source-font';
  }
  if (actionable.length > 0 && actionable.every((segment) => segment.reason === 'missing-target-font')) {
    return 'missing-target-font';
  }
  return 'mixed-fonts';
}

/**
 * Mixed nodes resolve per range. Runs already using a target, missing mappings
 * and user exclusions stay in the segment list but are not written. `to` is set
 * only when every replaced range shares one target.
 */
function resolveMixedNode(
  node: TextNodeSnapshot,
  mappings: Mapping[],
  availableFonts: FontRef[],
  runs: TextRun[] | undefined,
  overrides: SegmentOverride[] | undefined,
  ignored: Set<FontKey>,
): MixedResolution {
  if (!runs || runs.length === 0) return { reason: 'mixed-fonts' };

  const resolution = resolveSegments({
    runs,
    mappings,
    characterCount: node.characterCount,
    availableFonts,
    overrides,
    ignoredFontKeys: [...ignored],
  });

  const segments: PlanSegment[] = resolution.segments.map((segment) => ({
    start: segment.start,
    end: segment.end,
    font: segment.font,
    text:
      segment.text.length > MAX_SEGMENT_TEXT ? `${segment.text.slice(0, MAX_SEGMENT_TEXT)}…` : segment.text,
    to: segment.target,
    action: segment.action,
    excluded: segment.reason === 'excluded',
    reason: segment.reason,
  }));

  if (resolution.replacements.length === 0) {
    return { reason: mixedSkipReason(resolution.segments), segments };
  }

  const rangeTargets: RangeTarget[] = [];
  for (const group of resolution.replacements) {
    for (const range of group.ranges) {
      rangeTargets.push({ start: range.start, end: range.end, to: group.target });
    }
  }
  rangeTargets.sort((a, b) => (a.start === b.start ? a.end - b.end : a.start - b.start));
  if (rangeTargets.length === 0) return { reason: 'mixed-fonts', segments };

  return {
    target: resolution.replacements.length === 1 ? resolution.replacements[0]!.target : null,
    ranges: rangeTargets.map((range) => ({ start: range.start, end: range.end })),
    rangeTargets,
    segments,
  };
}

/**
 * Builds a deterministic replacement plan. Pure: no gateway, no Figma, no time.
 * Mixed nodes become per-range entries when runs are supplied; unresolved nodes
 * keep the `mixed-fonts` skip. Locked nodes and style-linked nodes are skipped by
 * default so the preview never promises a write that apply would refuse or
 * silently override.
 */
export function buildPlan(input: PlanInput): ReplacementPlan {
  const mappings = normalizeMappings(input.mappings);
  const targetBySource = new Map<FontKey, ReplacementTarget>();
  for (const mapping of mappings) targetBySource.set(mapping.fromKey, mapping.to);

  const ignored = new Set(input.ignoredFontKeys ?? []);
  const availableKeys = new Set(input.availableFonts.map(makeFontKey).filter((key) => !ignored.has(key)));
  const excluded = new Set(input.excludedNodeIds ?? []);
  const instancePolicy: InstancePolicy = input.instancePolicy ?? 'skip';
  const styleLinkedPolicy: StyleLinkedPolicy = input.styleLinkedPolicy ?? 'skip';

  const uniqueNodes = new Map<string, TextNodeSnapshot>();
  for (const node of input.nodes) {
    if (!uniqueNodes.has(node.nodeId)) uniqueNodes.set(node.nodeId, node);
  }
  const sortedNodes = [...uniqueNodes.values()].sort((a, b) =>
    a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0,
  );
  const entries: ReplacementPlanEntry[] = [];

  for (const node of sortedNodes) {
    const skip = (reason: SkipReason, to: ReplacementTarget | null = null): ReplacementPlanEntry => ({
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
    if (node.isInstanceText) {
      if (instancePolicy === 'skip' || instancePolicy === 'push-to-main') {
        entries.push(skip('instance-main'));
        continue;
      }
      if (instancePolicy === 'overrides-only' && !node.hasFontOverride) {
        entries.push(skip('instance-no-override'));
        continue;
      }
    } else if (node.isMainComponentText && instancePolicy === 'overrides-only') {
      entries.push(skip('main-component'));
      continue;
    }
    if (node.isLocked) {
      entries.push(skip('locked'));
      continue;
    }
    // Figma reports an empty string for text with no style applied; only real
    // style ids count as links. readNode normalizes this too, but the guard keeps
    // the policy safe for any snapshot source.
    if (node.textStyleId !== null && node.textStyleId !== '' && styleLinkedPolicy === 'skip') {
      entries.push(skip('style-linked'));
      continue;
    }
    if (node.isMixed) {
      const mixed = resolveMixedNode(
        node,
        mappings,
        input.availableFonts.filter((font) => !ignored.has(makeFontKey(font))),
        input.runsByNode?.[node.nodeId],
        input.segmentOverrides?.[node.nodeId],
        ignored,
      );
      if ('reason' in mixed) {
        const skipped = skip(mixed.reason);
        if (mixed.segments) skipped.segments = mixed.segments;
        entries.push(skipped);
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
        rangeTargets: mixed.rangeTargets,
        segments: mixed.segments,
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
      const reason: SkipReason = ignored.has(sourceKey)
        ? 'ignored'
        : availableKeys.has(sourceKey)
          ? 'no-mapping'
          : 'missing-source-font';
      entries.push(skip(reason));
      continue;
    }

    const targetKey = isVariableTarget(target) ? null : makeFontKey(target);
    if (targetKey !== null && targetKey === sourceKey) {
      entries.push(skip('already-target', target));
      continue;
    }
    if (targetKey !== null && !availableKeys.has(targetKey)) {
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

/** Narrows a plan to a scope selection (page/component/instance) without replanning. */
export function filterPlanByNodeIds(plan: ReplacementPlan, nodeIds: ReadonlySet<string>): ReplacementPlan {
  const entries = plan.entries.filter((entry) => nodeIds.has(entry.nodeId));
  const replace = entries.filter((entry) => entry.action === 'replace').length;
  return {
    ...plan,
    entries,
    totals: { total: entries.length, replace, skip: entries.length - replace },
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
    case 'ignored':
      return 'Missing font ignored';
    case 'instance-main':
      return 'Inside a component instance';
    case 'instance-no-override':
      return 'Instance text has no font override';
    case 'main-component':
      return 'Main component text is protected by overrides-only';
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
