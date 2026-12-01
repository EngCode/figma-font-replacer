import type {
  ApplyError,
  FontKey,
  FontRef,
  StyleApplySummary,
  StyleUpdateEntry,
  StyleUpdatePlan,
} from '../../shared/contracts';
import { makeFontKey } from '../../shared/fontKey';
import { GatewayError, type FontGateway } from '../gateway/types';

export interface StyleApplyOptions {
  now?: () => number;
}

function errorMessage(error: unknown): string {
  if (error instanceof GatewayError || error instanceof Error) return error.message;
  return 'Unexpected style update error.';
}

function toStyleError(entry: StyleUpdateEntry, error: unknown): ApplyError {
  const code = error instanceof GatewayError ? error.code : 'internal';
  return {
    nodeId: entry.styleId,
    nodeName: entry.styleName,
    code,
    message: errorMessage(error),
  };
}

/**
 * Applies style-level updates: load every target font first, then update each
 * local style definition. Library nodes are untouched; their `textStyleId`
 * links stay intact because only the style definition changes.
 */
export async function applyStylePlan(
  gateway: FontGateway,
  plan: StyleUpdatePlan,
  options: StyleApplyOptions = {},
): Promise<StyleApplySummary> {
  const now = options.now ?? Date.now;
  const startedAt = now();

  const targets = new Map<FontKey, FontRef>();
  for (const entry of plan.entries) targets.set(makeFontKey(entry.to), entry.to);

  const loadFailures = new Map<FontKey, string>();
  for (const [key, font] of targets) {
    try {
      await gateway.loadFont(font);
    } catch (error) {
      loadFailures.set(key, errorMessage(error));
    }
  }

  const errors: ApplyError[] = [];
  let updated = 0;
  let failed = 0;

  for (const entry of plan.entries) {
    const loadFailure = loadFailures.get(makeFontKey(entry.to));
    if (loadFailure) {
      failed += 1;
      errors.push({
        nodeId: entry.styleId,
        nodeName: entry.styleName,
        code: 'font-load-failed',
        message: loadFailure,
      });
      continue;
    }

    try {
      await gateway.setTextStyleFont(entry.styleId, entry.to);
      updated += 1;
    } catch (error) {
      failed += 1;
      errors.push(toStyleError(entry, error));
    }
  }

  if (updated > 0) {
    gateway.commitUndo(`Font Swap: ${updated} text style${updated === 1 ? '' : 's'}`);
  }
  if (failed > 0) {
    gateway.notify(`Font Swap: ${updated} style${updated === 1 ? '' : 's'} updated, ${failed} failed`, {
      error: true,
    });
  } else if (updated > 0) {
    gateway.notify(`Font Swap: ${updated} text style${updated === 1 ? '' : 's'} updated`);
  }

  return {
    total: plan.totals.total,
    updated,
    skipped: plan.skipped.length,
    failed,
    durationMs: Math.max(0, now() - startedAt),
    errors,
  };
}
