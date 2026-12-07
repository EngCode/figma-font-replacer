import { useMemo, useState } from 'react';
import type {
  FontRef,
  FontVariableInfo,
  FontVariablesSnapshot,
  ReplacementTarget,
  VariableBinding,
  VariableTarget,
} from '../../shared/contracts';
import { fontLabel } from '../../shared/fontKey';
import {
  isVariableTarget,
  variableTargetBindings,
  type VariableTargetField,
} from '../../shared/target';
import { FontPicker } from './FontPicker';

export interface TargetPickerProps {
  fonts: FontRef[];
  variables: FontVariablesSnapshot | null;
  value: ReplacementTarget | null;
  onChange: (target: ReplacementTarget | null) => void;
  label: string;
  inputAriaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  /** In-table variant: no visible label, smaller controls. */
  compact?: boolean;
}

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

/**
 * Chooses a replacement as either a literal font or a set of variable bindings.
 *
 * Variable targets bind family/style/weight independently, so the control shows
 * one select per field and only reports a target once at least one field is set.
 * The mode toggle is local while no target is chosen, then follows the value so
 * bulk actions and row edits stay in sync.
 */
export function TargetPicker({
  fonts,
  variables,
  value,
  onChange,
  label,
  inputAriaLabel,
  placeholder = 'Search fonts…',
  disabled = false,
  id,
  compact = false,
}: TargetPickerProps): JSX.Element {
  const [pendingMode, setPendingMode] = useState<'font' | 'variables'>('font');
  const mode: 'font' | 'variables' = value ? (isVariableTarget(value) ? 'variables' : 'font') : pendingMode;
  const variableTarget = value && isVariableTarget(value) ? value : null;

  const variableList = useMemo(
    () => variables?.collections.flatMap((collection) => collection.variables) ?? [],
    [variables],
  );
  const variableById = useMemo(
    () => new Map(variableList.map((variable) => [variable.id, variable])),
    [variableList],
  );

  const optionsFor = (field: VariableTargetField): FontVariableInfo[] =>
    variableList.filter((variable) => variable.resolvedType === FIELD_TYPE[field]);

  const changeMode = (next: 'font' | 'variables'): void => {
    setPendingMode(next);
    if (next === 'font' && value && isVariableTarget(value)) onChange(null);
    if (next === 'variables' && value && !isVariableTarget(value)) onChange(null);
  };

  const changeField = (field: VariableTargetField, variableId: string): void => {
    const base: VariableTarget = variableTarget ?? { kind: 'variables' };
    const next: VariableTarget = { ...base };
    if (variableId) {
      const variable = variableById.get(variableId);
      if (variable) next[field] = toBinding(variable);
    } else {
      delete next[field];
    }
    onChange(variableTargetBindings(next).length > 0 ? next : null);
  };

  const meta = useMemo(() => {
    if (!variableTarget) return null;
    const parts = variableTargetBindings(variableTarget).map(({ field, binding }) => {
      const variable = variableById.get(binding.id);
      return `${FIELD_LABEL[field]} ${currentValue(variable)}`;
    });
    const collection = variableTargetBindings(variableTarget)[0]?.binding.collectionName;
    return collection ? `${parts.join(' · ')} · ${collection}` : parts.join(' · ');
  }, [variableTarget, variableById]);

  const accessibleLabel = inputAriaLabel ?? label;

  return (
    <div
      className={['targetPicker', compact ? 'targetPicker--compact' : ''].filter(Boolean).join(' ')}
      id={id}
    >
      <div className="targetPicker__mode" role="group" aria-label={`${accessibleLabel} type`}>
        <button
          type="button"
          className={`targetPicker__modeButton${mode === 'font' ? ' targetPicker__modeButton--active' : ''}`}
          aria-pressed={mode === 'font'}
          disabled={disabled}
          onClick={() => changeMode('font')}
        >
          Font
        </button>
        <button
          type="button"
          className={`targetPicker__modeButton${
            mode === 'variables' ? ' targetPicker__modeButton--active' : ''
          }`}
          aria-pressed={mode === 'variables'}
          disabled={disabled}
          onClick={() => changeMode('variables')}
        >
          Variables
        </button>
      </div>

      {mode === 'font' ? (
        <FontPicker
          id={id ? `${id}-font` : undefined}
          fonts={fonts}
          value={value && !isVariableTarget(value) ? value : null}
          onChange={onChange}
          label={label}
          inputAriaLabel={accessibleLabel}
          placeholder={placeholder}
          disabled={disabled}
          compact={compact}
        />
      ) : (
        <div className="targetPicker__variables">
          {FIELDS.map((field) => {
            const binding = variableTarget?.[field];
            const options = optionsFor(field);
            const selectLabel = `${FIELD_LABEL[field]} variable for ${accessibleLabel}`;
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
                      {variable.collectionName} / {variable.name} ({currentValue(variable)})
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
      )}

      {!compact && value ? (
        <div className="fontPicker__value">
          <span className="fontPicker__name">
            {isVariableTarget(value)
              ? variableTargetBindings(value)
                  .map(({ field, binding }) => `${FIELD_LABEL[field]} “${binding.name}”`)
                  .join(', ')
              : fontLabel(value)}
          </span>
          <button type="button" className="linkButton" onClick={() => onChange(null)} disabled={disabled}>
            Clear
          </button>
        </div>
      ) : null}
    </div>
  );
}
