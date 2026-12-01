import type {
  ApplyError,
  VariableApplySummary,
  VariableUpdatePlan,
  VariableValueUpdate,
} from '../../shared/contracts';
import { GatewayError, type FontGateway } from '../gateway/types';

export interface VariableApplyOptions {
  now?: () => number;
}

function errorMessage(error: unknown): string {
  if (error instanceof GatewayError || error instanceof Error) return error.message;
  return 'Unexpected variable update error.';
}

function toVariableError(entry: VariableValueUpdate, error: unknown): ApplyError {
  const code = error instanceof GatewayError ? error.code : 'internal';
  return {
    nodeId: entry.variableId,
    nodeName: `${entry.variableName} · ${entry.modeName}`,
    code,
    message: errorMessage(error),
  };
}

/**
 * Applies per-mode variable values without touching node bindings: only the
 * variable's value for the requested mode changes. All updates share one undo.
 */
export async function applyVariablePlan(
  gateway: FontGateway,
  plan: VariableUpdatePlan,
  options: VariableApplyOptions = {},
): Promise<VariableApplySummary> {
  const now = options.now ?? Date.now;
  const startedAt = now();
  const errors: ApplyError[] = [];
  let updated = 0;
  let failed = 0;

  for (const entry of plan.entries) {
    try {
      await gateway.setVariableValueForMode(entry.variableId, entry.modeId, entry.value);
      updated += 1;
    } catch (error) {
      failed += 1;
      errors.push(toVariableError(entry, error));
    }
  }

  if (updated > 0) {
    gateway.commitUndo(`Font Swap: ${updated} variable value${updated === 1 ? '' : 's'}`);
  }
  if (failed > 0) {
    gateway.notify(
      `Font Swap: ${updated} variable value${updated === 1 ? '' : 's'} updated, ${failed} failed`,
      {
        error: true,
      },
    );
  } else if (updated > 0) {
    gateway.notify(`Font Swap: ${updated} variable value${updated === 1 ? '' : 's'} updated`);
  }

  return {
    total: plan.totals.total,
    updated,
    failed,
    durationMs: Math.max(0, now() - startedAt),
    errors,
  };
}
