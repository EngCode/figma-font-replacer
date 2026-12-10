import { useMemo } from 'react';
import type {
  FontVariableInfo,
  FontVariablesSnapshot,
  VariableBinding,
  VariableTarget,
} from '../../shared/contracts';
import { variableTargetBindings, type VariableTargetField } from '../../shared/target';

const FIELD_LABEL: Record<VariableTargetField, string> = {
  family: 'Family',
  style: 'Style',
  weight: 'Weight',
};

const FIELD_TYPE: Record<VariableTargetField, 'STRING' | 'FLOAT'> = {
  family: 'STRING',
  style: 'STRING',
  weight: 'FLOAT',
};

const FIELDS: VariableTargetField[] = ['family', 'style', 'weight'];

function toBinding(variable: FontVariableInfo): VariableBinding {
  return {
    id: variable.id,
    name: variable.name,
    collectionId: variable.collectionId,
    collectionName: variable.collectionName,
    resolvedType: variable.resolvedType,
  };
}

function currentValue(variable: FontVariableInfo | undefined): string {
  const value = variable?.valuesByMode[0]?.value;
  return value === null || value === undefined ? '—' : String(value);
}

/** "Typography / brand/family (Poppins)" — compact label for a variable row. */
export function variableLabel(variable: FontVariableInfo): string {
  return `${variable.collectionName} / ${variable.name} (${currentValue(variable)})`;
}

/** Current mode values plus the collection, shown under the variable selects. */
export function variableTargetSummary(
  variables: FontVariablesSnapshot | null,
  target: VariableTarget | null,
): string | null {
  if (!target) return null;
  const list = variables?.collections.flatMap((collection) => collection.variables) ?? [];
  const byId = new Map(list.map((variable) => [variable.id, variable]));
  const bindings = variableTargetBindings(target);
  const parts = bindings.map(({ field, binding }) => {
    const variable = byId.get(binding.id);
    return `${FIELD_LABEL[field]} ${currentValue(variable)}`;
  });
  const collection = bindings[0]?.binding.collectionName;
  return collection ? `${parts.join(' · ')} · ${collection}` : parts.join(' · ');
}

export interface VariableFieldsProps {
  variables: FontVariablesSnapshot | null;
  value: VariableTarget | null;
  onChange: (target: VariableTarget | null) => void;
  /** Accessible context, e.g. the row this target belongs to. */
  label: string;
  disabled?: boolean;
}

/**
 * Three optional field bindings: family and style use STRING variables, weight
 * uses FLOAT. At least one field keeps the target alive.
 */
export function VariableFields({
  variables,
  value,
  onChange,
  label,
  disabled = false,
}: VariableFieldsProps): JSX.Element {
  const variableList = useMemo(
    () => variables?.collections.flatMap((collection) => collection.variables) ?? [],
    [variables],
  );
  const variableById = useMemo(
    () => new Map(variableList.map((variable) => [variable.id, variable])),
    [variableList],
  );

  const changeField = (field: VariableTargetField, variableId: string): void => {
    const next: VariableTarget = { ...(value ?? { kind: 'variables' }) };
    if (variableId) {
      const variable = variableById.get(variableId);
      if (variable) next[field] = toBinding(variable);
    } else {
      delete next[field];
    }
    onChange(variableTargetBindings(next).length > 0 ? next : null);
  };

  const meta = variableTargetSummary(variables, value);

  return (
    <div className="targetPicker__variables">
      {FIELDS.map((field) => {
        const binding = value?.[field];
        const options = variableList.filter((variable) => variable.resolvedType === FIELD_TYPE[field]);
        const selectLabel = `${FIELD_LABEL[field]} variable for ${label}`;
        return (
          <label className="targetPicker__field" key={field}>
            <span className="targetPicker__fieldLabel">{FIELD_LABEL[field]}</span>
            <select
              className="field__input targetPicker__select"
              aria-label={selectLabel}
              value={binding?.id ?? ''}
              disabled={disabled || options.length === 0}
              onChange={(event) => changeField(field, event.target.value)}
            >
              <option value="">None</option>
              {options.map((variable) => (
                <option key={variable.id} value={variable.id}>
                  {variableLabel(variable)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      {meta ? <p className="targetPicker__meta">{meta}</p> : null}
      {variableList.length === 0 ? (
        <p className="targetPicker__empty">No usable STRING or FLOAT variables in this file.</p>
      ) : null}
    </div>
  );
}
