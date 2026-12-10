import { useMemo, useState } from 'react';
import type {
  FontVariableInfo,
  FontVariablesSnapshot,
  VariableBinding,
} from '../../shared/contracts';
import type { FamilyOption, FamilyTarget } from '../../shared/family';
import { FamilyPicker } from './FamilyPicker';
import { VariableFields } from './VariableFields';

export interface FamilyTargetPickerProps {
  families: FamilyOption[];
  variables: FontVariablesSnapshot | null;
  value: FamilyTarget | null;
  onChange: (target: FamilyTarget | null) => void;
  /** Accessible context, e.g. "Replacement for Inter". */
  label: string;
  inputAriaLabel?: string;
  disabled?: boolean;
  /** Offer variable bindings as an alternative to a font family. */
  allowVariables?: boolean;
}

function bindingValue(
  binding: VariableBinding | undefined,
  byId: Map<string, FontVariableInfo>,
): string | null {
  if (!binding) return null;
  const info = byId.get(binding.id);
  const value = info?.valuesByMode[0]?.value;
  return value === null || value === undefined ? binding.name : String(value);
}

/**
 * One compact control per family row: a select-like family picker, or a variable
 * target summarised as three chips. Family mode is the default; the variable
 * editor opens only when asked for.
 */
export function FamilyTargetPicker({
  families,
  variables,
  value,
  onChange,
  label,
  inputAriaLabel,
  disabled = false,
  allowVariables = true,
}: FamilyTargetPickerProps): JSX.Element {
  const [pendingMode, setPendingMode] = useState<'family' | 'variables'>('family');
  const [editing, setEditing] = useState(false);
  const mode: 'family' | 'variables' =
    value && value.kind === 'variables' ? 'variables' : value ? 'family' : pendingMode;

  const variableList = useMemo(
    () => variables?.collections.flatMap((collection) => collection.variables) ?? [],
    [variables],
  );
  const variableById = useMemo(
    () => new Map(variableList.map((variable) => [variable.id, variable])),
    [variableList],
  );
  const hasVariables = allowVariables && (variables?.collections.length ?? 0) > 0;
  const target = value && value.kind === 'variables' ? value : null;

  const changeMode = (next: 'family' | 'variables'): void => {
    setPendingMode(next);
    if (value) onChange(null);
    setEditing(next === 'variables');
  };

  const familyValue = bindingValue(target?.family, variableById);
  const styleValue = bindingValue(target?.style, variableById);
  const weightValue = bindingValue(target?.weight, variableById);

  return (
    <div className="familyTarget">
      {mode === 'variables' ? (
        <>
          <div className="varChips">
            <button
              type="button"
              className="varChip varChip--family"
              aria-label={`Edit family variable for ${label}`}
              disabled={disabled}
              onClick={() => setEditing((current) => !current)}
            >
              Variable<span className="varChip__dot" aria-hidden="true" />
              {familyValue ? <span className="varChip__value">{familyValue}</span> : null}
            </button>
            <button
              type="button"
              className="varChip"
              aria-label={`Edit style variable for ${label}`}
              disabled={disabled}
              onClick={() => setEditing((current) => !current)}
            >
              Style {styleValue ?? 'None'}
            </button>
            <button
              type="button"
              className="varChip"
              aria-label={`Edit weight variable for ${label}`}
              disabled={disabled}
              onClick={() => setEditing((current) => !current)}
            >
              Weight {weightValue ?? 'Auto'}
            </button>
          </div>
          {editing ? (
            <VariableFields
              variables={variables}
              value={target}
              onChange={onChange}
              label={label}
              disabled={disabled}
            />
          ) : null}
          <div className="familyTarget__links">
            <button
              type="button"
              className="linkButton"
              onClick={() => setEditing((current) => !current)}
              disabled={disabled}
            >
              {editing ? 'Done' : 'Edit variables'}
            </button>
            <button
              type="button"
              className="linkButton"
              onClick={() => changeMode('family')}
              disabled={disabled}
            >
              Use family
            </button>
          </div>
        </>
      ) : (
        <FamilyPicker
          families={families}
          value={value && value.kind === 'family' ? value.family : null}
          onChange={(family) => onChange(family ? { kind: 'family', family } : null)}
          label={label}
          inputAriaLabel={inputAriaLabel ?? label}
          disabled={disabled}
          onUseVariables={hasVariables ? () => changeMode('variables') : undefined}
        />
      )}
    </div>
  );
}
