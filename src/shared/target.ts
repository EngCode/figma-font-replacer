import type {
  FontRef,
  FontVariableField,
  ReplacementTarget,
  VariableBinding,
  VariableTarget,
} from './contracts';
import { fontLabel, makeFontKey } from './fontKey';

/**
 * Target helpers shared by planning, apply, messages, UI and the audit report.
 *
 * A target is either a plain {@link FontRef} or a {@link VariableTarget}. Variable
 * targets are recognised by their `kind: 'variables'` discriminant; plain fonts
 * keep the shape they have always had so persisted settings keep loading.
 */

export type VariableTargetField = 'family' | 'style' | 'weight';

export const VARIABLE_TARGET_FIELDS: VariableTargetField[] = ['family', 'style', 'weight'];

const BINDABLE_FIELD: Record<VariableTargetField, FontVariableField> = {
  family: 'fontFamily',
  style: 'fontStyle',
  weight: 'fontWeight',
};

const EXPECTED_TYPE: Record<VariableTargetField, 'STRING' | 'FLOAT'> = {
  family: 'STRING',
  style: 'STRING',
  weight: 'FLOAT',
};

export function bindableField(field: VariableTargetField): FontVariableField {
  return BINDABLE_FIELD[field];
}

export function expectedVariableType(field: VariableTargetField): 'STRING' | 'FLOAT' {
  return EXPECTED_TYPE[field];
}

export function isVariableTarget(target: ReplacementTarget): target is VariableTarget {
  return (
    typeof target === 'object' &&
    target !== null &&
    'kind' in target &&
    (target as { kind?: unknown }).kind === 'variables'
  );
}

export function isFontTarget(target: ReplacementTarget): target is FontRef {
  return !isVariableTarget(target);
}

/** The literal font a target resolves to, or null for variable targets. */
export function targetFont(target: ReplacementTarget): FontRef | null {
  return isVariableTarget(target) ? null : target;
}

export function variableTargetBindings(
  target: VariableTarget,
): Array<{ field: VariableTargetField; binding: VariableBinding }> {
  const out: Array<{ field: VariableTargetField; binding: VariableBinding }> = [];
  for (const field of VARIABLE_TARGET_FIELDS) {
    const binding = target[field];
    if (binding) out.push({ field, binding });
  }
  return out;
}

export function targetFieldCount(target: ReplacementTarget): number {
  return isVariableTarget(target) ? variableTargetBindings(target).length : 1;
}

/** Stable grouping key; literal fonts keep their normalised family::style key. */
export function targetKey(target: ReplacementTarget): string {
  if (!isVariableTarget(target)) return `font:${makeFontKey(target)}`;
  const ids = VARIABLE_TARGET_FIELDS.map((field) => target[field]?.id ?? '');
  return `vars:${ids.join('|')}`;
}

/** Human-readable label used in previews, reports and toasts. */
export function targetLabel(target: ReplacementTarget): string {
  if (!isVariableTarget(target)) return fontLabel(target);
  const parts = variableTargetBindings(target).map(({ field, binding }) => `${field} “${binding.name}”`);
  return `Variables (${parts.join(', ')})`;
}

/**
 * Returns a contract error code when a variable target is unusable:
 * no fields selected, or a binding type that cannot drive its field.
 */
export function variableTargetError(target: VariableTarget): 'invalid-payload' | 'variable-unsupported' | null {
  const bindings = variableTargetBindings(target);
  if (bindings.length === 0) return 'invalid-payload';
  for (const { field, binding } of bindings) {
    if (binding.resolvedType !== EXPECTED_TYPE[field]) return 'variable-unsupported';
  }
  return null;
}
