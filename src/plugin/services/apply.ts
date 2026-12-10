import type {
  ApplyError,
  ApplySummary,
  FontKey,
  FontRef,
  RangePlan,
  ReplacementPlan,
  ReplacementPlanEntry,
  ReplacementTarget,
} from '../../shared/contracts';
import { fontLabel, makeFontKey } from '../../shared/fontKey';
import {
  bindableField,
  isVariableTarget,
  variableTargetBindings,
} from '../../shared/target';
import { GatewayError, type FontGateway, type TextNodeRead } from '../gateway/types';

export interface ApplyOptions {
  now?: () => number;
  onProgress?: (done: number, total: number) => void;
}

function sameFontSet(a: FontRef[], b: FontRef[]): boolean {
  const left = new Set(a.map(makeFontKey));
  const right = new Set(b.map(makeFontKey));
  if (left.size !== right.size) return false;
  for (const key of left) {
    if (!right.has(key)) return false;
  }
  return true;
}

/**
 * True when a whole-node entry has already reached its target.
 *
 * Writing a main component changes the font its instance text inherits, so a
 * later entry for that instance re-reads the target instead of the planned
 * source. The goal is met; there is nothing to write — and failing here would
 * report "changed since planning" errors for a run that actually succeeded.
 * Variable targets count as reached when the node carries the same bindings.
 */
function alreadyAtTarget(entry: ReplacementPlanEntry, current: TextNodeRead): boolean {
  if (!entry.wholeNode || !entry.to) return false;
  if (!isVariableTarget(entry.to)) return sameFontSet(current.fonts, [entry.to]);
  return variableTargetBindings(entry.to).every(({ field, binding }) =>
    (current.boundFontVariables[bindableField(field)] ?? []).includes(binding.id),
  );
}

/**
 * Instance text can inherit a main component's variable binding without the
 * instance node reporting that binding itself. If the instance already shows the
 * font the variable resolves to, the goal is met.
 */
async function instanceInheritedTarget(
  gateway: FontGateway,
  entry: ReplacementPlanEntry,
  current: TextNodeRead,
): Promise<boolean> {
  if (!entry.wholeNode || !entry.to || !isVariableTarget(entry.to) || !current.isInstanceText) {
    return false;
  }
  const resolved = await gateway.prepareVariableTarget(entry.nodeId, entry.to);
  return resolved !== null && sameFontSet(current.fonts, [resolved]);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return 'Unknown error';
}

function toApplyError(entry: ReplacementPlanEntry, error: unknown): ApplyError {
  const code = error instanceof GatewayError ? error.code : 'apply-failed';
  return { nodeId: entry.nodeId, nodeName: entry.nodeName, code, message: errorMessage(error) };
}

/** Literal fonts an entry needs loaded; variable targets need no font load. */
function literalTargets(entry: ReplacementPlanEntry): FontRef[] {
  const out: FontRef[] = [];
  if (entry.to && !isVariableTarget(entry.to)) out.push(entry.to);
  for (const range of entry.rangeTargets ?? []) {
    if (!isVariableTarget(range.to)) out.push(range.to);
  }
  return out;
}

function entryTargets(entry: ReplacementPlanEntry): ReplacementTarget[] {
  if (entry.rangeTargets && entry.rangeTargets.length > 0) {
    return entry.rangeTargets.map((range) => range.to);
  }
  return entry.to ? [entry.to] : [];
}

/** Writes one target on a whole node or a range, literal or variable-driven. */
async function writeTarget(
  gateway: FontGateway,
  nodeId: string,
  target: ReplacementTarget,
  range?: RangePlan,
): Promise<void> {
  if (!isVariableTarget(target)) {
    if (range) await gateway.setNodeRangeFont(nodeId, range.start, range.end, target);
    else await gateway.setNodeFont(nodeId, target);
    return;
  }

  // Figma rejects a binding until the font it resolves to is loaded (family and
  // style variables can change the face). Resolve per node/range mode first.
  await gateway.prepareVariableTarget(
    nodeId,
    target,
    range ? { start: range.start, end: range.end } : undefined,
  );

  for (const { field, binding } of variableTargetBindings(target)) {
    if (range) {
      await gateway.setNodeRangeBoundVariable(
        nodeId,
        range.start,
        range.end,
        bindableField(field),
        binding.id,
      );
    } else {
      await gateway.setNodeBoundVariable(nodeId, bindableField(field), binding.id);
    }
  }
}

/**
 * Applies a plan to the document.
 *
 * Ordering is the undo guarantee: every target font is loaded before the first
 * mutation, then all node writes are issued back to back and one `commitUndo`
 * groups them into a single undo step.
 *
 * Failures never abort the run: a locked node or a failed font load is recorded
 * in `summary.errors` and the remaining nodes still change.
 *
 * Every entry is revalidated against the live document before writing. If a node
 * disappeared or now uses a different font than the plan's `from`, it is reported
 * as `node-deleted` / `node-changed` instead of being overwritten.
 */
export async function applyPlan(
  gateway: FontGateway,
  plan: ReplacementPlan,
  options: ApplyOptions = {},
): Promise<ApplySummary> {
  const now = options.now ?? Date.now;
  const startedAt = now();

  const targets = new Map<FontKey, FontRef>();
  for (const entry of plan.entries) {
    if (entry.action !== 'replace') continue;
    for (const font of literalTargets(entry)) targets.set(makeFontKey(font), font);
  }

  const loadFailures = new Map<FontKey, string>();
  for (const [key, font] of targets) {
    try {
      await gateway.loadFont(font);
    } catch (error) {
      loadFailures.set(key, errorMessage(error));
    }
  }

  const errors: ApplyError[] = [];
  const appliedNodes = new Set<string>();
  let changed = 0;
  let skipped = 0;
  let failed = 0;
  let done = 0;

  for (const entry of plan.entries) {
    done += 1;
    if (entry.action !== 'replace') {
      skipped += 1;
      options.onProgress?.(done, plan.entries.length);
      continue;
    }

    // A plan should hold one entry per node. Older scans could list a node twice
    // when a selection overlapped; never write it twice.
    if (appliedNodes.has(entry.nodeId)) {
      skipped += 1;
      options.onProgress?.(done, plan.entries.length);
      continue;
    }
    appliedNodes.add(entry.nodeId);

    const targetsForEntry = entryTargets(entry);
    if (targetsForEntry.length === 0) {
      skipped += 1;
      options.onProgress?.(done, plan.entries.length);
      continue;
    }

    const loadFailure = literalTargets(entry)
      .map((font) => loadFailures.get(makeFontKey(font)))
      .find((message): message is string => message !== undefined);
    if (loadFailure) {
      failed += 1;
      errors.push({
        nodeId: entry.nodeId,
        nodeName: entry.nodeName,
        code: 'font-load-failed',
        message: loadFailure,
      });
      options.onProgress?.(done, plan.entries.length);
      continue;
    }

    try {
      let canWrite = true;
      // Revalidate every entry against the live document. Range entries use the
      // node's current font set; a collaborator edit still turns into node-changed
      // instead of writing stale offsets.
      const current = await gateway.readNode(entry.nodeId);
      if (!current) {
        failed += 1;
        canWrite = false;
        errors.push({
          nodeId: entry.nodeId,
          nodeName: entry.nodeName,
          code: 'node-deleted',
          message: `Text node "${entry.nodeName}" no longer exists.`,
        });
      } else if (!sameFontSet(current.fonts, entry.from)) {
        const reached =
          alreadyAtTarget(entry, current) ||
          (await instanceInheritedTarget(gateway, entry, current));
        if (reached) {
          // Reached through an earlier write (typically main component →
          // inherited instance text). Count it as changed; do not re-write.
          changed += 1;
          canWrite = false;
        } else {
          failed += 1;
          canWrite = false;
          const currentLabel = current.fonts.map(fontLabel).join(', ') || 'no font';
          const expectedLabel = entry.from.map(fontLabel).join(', ') || 'no font';
          errors.push({
            nodeId: entry.nodeId,
            nodeName: entry.nodeName,
            code: 'node-changed',
            message: `Font changed since planning (expected ${expectedLabel}, now ${currentLabel}). This node was left untouched — rescan and apply again.`,
          });
        }
      }

      if (canWrite) {
        if (entry.wholeNode && entry.to) {
          await writeTarget(gateway, entry.nodeId, entry.to);
        } else if (entry.rangeTargets && entry.rangeTargets.length > 0) {
          for (const range of entry.rangeTargets) {
            await writeTarget(gateway, entry.nodeId, range.to, range);
          }
        } else if (entry.to) {
          for (const range of entry.ranges) {
            await writeTarget(gateway, entry.nodeId, entry.to, range);
          }
        }
        changed += 1;
      }
    } catch (error) {
      failed += 1;
      errors.push(toApplyError(entry, error));
    }
    options.onProgress?.(done, plan.entries.length);
  }

  if (changed > 0) gateway.commitUndo(`Font Swap: ${changed} node${changed === 1 ? '' : 's'}`);
  if (failed > 0) {
    gateway.notify(`Font Swap: ${changed} changed, ${skipped} skipped, ${failed} failed`, {
      error: true,
    });
  } else if (changed > 0) {
    gateway.notify(`Font Swap: ${changed} node${changed === 1 ? '' : 's'} updated`);
  } else if (skipped > 0) {
    gateway.notify(`Font Swap: no changes — ${skipped} node${skipped === 1 ? '' : 's'} skipped`, {
      error: true,
    });
  } else {
    gateway.notify('Font Swap: nothing to do', { error: true });
  }

  return {
    total: plan.entries.length,
    changed,
    skipped,
    failed,
    durationMs: Math.max(0, now() - startedAt),
    entries: plan.entries,
    errors,
  };
}
