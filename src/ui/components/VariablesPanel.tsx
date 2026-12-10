import { useEffect, useMemo, useState } from 'react';
import type {
  FontVariableInfo,
  FontVariableMode,
  FontVariablesSnapshot,
  VariableApplySummary,
  VariableUpdatePlan,
  VariableValueUpdate,
} from '../../shared/contracts';
import { EmptyState } from './EmptyState';

export interface VariablesPanelProps {
  snapshot: FontVariablesSnapshot | null;
  busy: boolean;
  result: VariableApplySummary | null;
  onApply: (plan: VariableUpdatePlan) => void;
}

const FIELD_LABELS: Record<string, string> = {
  fontFamily: 'family',
  fontStyle: 'style',
  fontWeight: 'weight',
};

function draftValue(value: string | number | null): string {
  return value === null ? '' : String(value);
}

export function VariablesPanel({ snapshot, busy, result, onApply }: VariablesPanelProps): JSX.Element {
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [applyAll, setApplyAll] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!snapshot) return;
    const next: Record<string, Record<string, string>> = {};
    for (const collection of snapshot.collections) {
      for (const variable of collection.variables) {
        next[variable.id] = {};
        for (const value of variable.valuesByMode) {
          next[variable.id]![value.modeId] = draftValue(value.value);
        }
      }
    }
    setDrafts(next);
  }, [snapshot]);

  const variables = useMemo(
    () => snapshot?.collections.flatMap((collection) => collection.variables) ?? [],
    [snapshot],
  );

  const plan = useMemo<VariableUpdatePlan>(() => {
    const entries: VariableValueUpdate[] = [];
    for (const collection of snapshot?.collections ?? []) {
      for (const variable of collection.variables) {
        for (const value of variable.valuesByMode) {
          const draft = drafts[variable.id]?.[value.modeId];
          if (draft === undefined || draft === draftValue(value.value)) continue;
          const parsed = variable.resolvedType === 'FLOAT' ? Number(draft) : draft;
          if (variable.resolvedType === 'FLOAT' && !Number.isFinite(parsed)) continue;
          entries.push({
            variableId: variable.id,
            variableName: variable.name,
            modeId: value.modeId,
            modeName: value.modeName,
            value: parsed,
          });
        }
      }
    }
    return { entries, totals: { total: entries.length, update: entries.length } };
  }, [snapshot, drafts]);

  if (!snapshot) {
    return (
      <EmptyState
        tone={busy ? 'busy' : 'default'}
        icon={busy ? '◌' : '{}'}
        title={busy ? 'Reading font variables…' : 'Font variables not loaded'}
        description="Variables that bind font family, style or weight appear here with one value per mode."
      />
    );
  }

  if (snapshot.collections.length === 0) {
    return (
      <div className="variables">
        <EmptyState
          icon="{}"
          title="No font variables found"
          description="Font family, style or weight must be bound to a variable in this file."
        />
        <UnsupportedList snapshot={snapshot} />
      </div>
    );
  }

  const updateDraft = (variable: FontVariableInfo, mode: FontVariableMode, value: string): void => {
    setDrafts((current) => {
      const next = { ...current, [variable.id]: { ...current[variable.id] } };
      if (applyAll.has(variable.id)) {
        for (const modeValue of variable.valuesByMode) next[variable.id]![modeValue.modeId] = value;
      } else {
        next[variable.id]![mode.modeId] = value;
      }
      return next;
    });
  };

  return (
    <div className="variables">
      <p className="variables__hint">
        Edit a mode value, or switch on <strong>All modes</strong> to write the same value to every
        mode. Other modes stay untouched.
      </p>

      {snapshot.collections.map((collection) => (
        <section
          key={collection.id}
          className="variableCollection"
          aria-label={`Collection ${collection.name}`}
        >
          <h4 className="variableCollection__title">{collection.name}</h4>
          <div className="variables__scroll">
            <table className="table variables__table">
              <thead>
                <tr>
                  <th scope="col">Variable</th>
                  {collection.modes.map((mode) => (
                    <th key={mode.modeId} scope="col">
                      {mode.name}
                    </th>
                  ))}
                  <th scope="col" className="variables__applyHead">
                    Apply
                  </th>
                </tr>
              </thead>
              <tbody>
                {collection.variables.map((variable) => (
                  <tr key={variable.id}>
                    <td>
                      <span className="fontName">{variable.name}</span>
                      <span className="variables__fields">
                        {variable.fields.map((field) => (
                          <span key={field} className="chip">
                            {FIELD_LABELS[field] ?? field}
                          </span>
                        ))}
                        <span className="chip">{variable.resolvedType.toLowerCase()}</span>
                      </span>
                    </td>
                    {collection.modes.map((mode) => (
                      <td key={mode.modeId} data-label={mode.name}>
                        <input
                          className="field__input variables__input"
                          type={variable.resolvedType === 'FLOAT' ? 'number' : 'text'}
                          aria-label={`${variable.name} ${mode.name}`}
                          value={drafts[variable.id]?.[mode.modeId] ?? ''}
                          disabled={busy}
                          onChange={(event) => updateDraft(variable, mode, event.target.value)}
                        />
                      </td>
                    ))}
                    <td data-label="Apply" className="variables__allCell">
                      <label className="switch">
                        <input
                          type="checkbox"
                          className="switch__input"
                          aria-label={`Apply ${variable.name} to all modes`}
                          checked={applyAll.has(variable.id)}
                          disabled={busy}
                          onChange={(event) => {
                            setApplyAll((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(variable.id);
                              else next.delete(variable.id);
                              return next;
                            });
                          }}
                        />
                        <span className="switch__track" aria-hidden="true">
                          <span className="switch__thumb" />
                        </span>
                        <span className="switch__label">All modes</span>
                      </label>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <UnsupportedList snapshot={snapshot} />

      <div className="variables__actions">
        <button
          type="button"
          className="button button--primary"
          disabled={busy || plan.totals.update === 0}
          onClick={() => onApply(plan)}
        >
          {busy ? 'Working…' : `Apply ${plan.totals.update} value${plan.totals.update === 1 ? '' : 's'}`}
        </button>
        {result ? (
          <span className="variables__result" role="status">
            {result.failed > 0 ? 'Applied with errors' : 'Applied'} — {result.updated} updated,{' '}
            {result.failed} failed
          </span>
        ) : null}
        {variables.length === 0 ? <span className="variables__hint">No editable font variables.</span> : null}
      </div>
    </div>
  );
}

function UnsupportedList({ snapshot }: { snapshot: FontVariablesSnapshot }): JSX.Element | null {
  if (snapshot.unsupported.length === 0) return null;
  return (
    <details className="unsupported">
      <summary>
        {snapshot.unsupported.length} unsupported variable{snapshot.unsupported.length === 1 ? '' : 's'}
      </summary>
      <ul>
        {snapshot.unsupported.map((entry) => (
          <li key={entry.id}>
            <span>{entry.name}</span>
            <span className="textMuted">
              {entry.resolvedType} ·{' '}
              {entry.reason === 'not-bound-to-font' ? 'not bound to font' : 'unsupported type'}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
