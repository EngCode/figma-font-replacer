import { useState } from 'react';
import type { FontVariablesSnapshot } from '../../shared/contracts';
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

/**
 * One compact control per family row: pick a target family, or switch to variable
 * bindings. Family mode is the default; the variable editor stays hidden until
 * the user asks for it.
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
  const mode: 'family' | 'variables' =
    value && value.kind === 'variables' ? 'variables' : value ? 'family' : pendingMode;

  const hasVariables = allowVariables && (variables?.collections.length ?? 0) > 0;

  const changeMode = (next: 'family' | 'variables'): void => {
    setPendingMode(next);
    if (value) onChange(null);
  };

  return (
    <div className="familyTarget">
      {mode === 'variables' ? (
        <>
          <div className="familyTarget__modeRow">
            <span className="familyTarget__modeLabel">Variables</span>
            <button
              type="button"
              className="linkButton"
              onClick={() => changeMode('family')}
              disabled={disabled}
            >
              Use family
            </button>
          </div>
          <VariableFields
            variables={variables}
            value={value && value.kind === 'variables' ? value : null}
            onChange={onChange}
            label={label}
            disabled={disabled}
          />
        </>
      ) : (
        <div className="familyTarget__familyRow">
          <FamilyPicker
            families={families}
            value={value && value.kind === 'family' ? value.family : null}
            onChange={(family) => onChange(family ? { kind: 'family', family } : null)}
            label={label}
            inputAriaLabel={inputAriaLabel ?? label}
            disabled={disabled}
          />
          {hasVariables ? (
            <button
              type="button"
              className="familyTarget__fx"
              aria-label={`Use variables for ${label}`}
              title="Bind variables instead"
              disabled={disabled}
              onClick={() => changeMode('variables')}
            >
              Vars
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
