import { useEffect, useMemo, useState } from 'react';
import type {
  ApplySummary,
  FontKey,
  FontRef,
  FontVariablesSnapshot,
  Mapping,
  ReplacementPlan,
  ReplacementTarget,
  ScanSummary,
  SegmentOverride,
  VariableApplySummary,
  VariableUpdatePlan,
} from '../../shared/contracts';
import { fontLabel } from '../../shared/fontKey';
import { describeSkipReason, filterPlanByNodeIds } from '../../shared/planner';
import { targetLabel } from '../../shared/target';
import { EmptyState } from './EmptyState';
import { SegmentReview } from './SegmentReview';
import { MissingFontWizard } from './MissingFontWizard';
import { ScopeSelector, scopeNodeIds } from './ScopeSelector';
import { TargetPicker } from './TargetPicker';
import { VariablesPanel } from './VariablesPanel';

export interface ReplacePanelProps {
  fonts: FontRef[];
  scan: ScanSummary | null;
  plan: ReplacementPlan | null;
  result: ApplySummary | null;
  busy: boolean;
  ignoredFontKeys: FontKey[];
  variables: FontVariablesSnapshot | null;
  variablesLoading: boolean;
  variableResult: VariableApplySummary | null;
  onApplyVariables: (plan: VariableUpdatePlan) => void;
  onToggleIgnored: (key: FontKey, ignored: boolean) => void;
  onScan: () => void;
  onPlan: (
    mappings: Mapping[],
    segmentOverrides?: Record<string, SegmentOverride[]>,
    options?: { applyAfterPlan?: boolean },
  ) => void;
  onApply: (plan: ReplacementPlan) => void;
  pendingApply: boolean;
  onPendingApplyConsumed: () => void;
  onReset: () => void;
}

const MAX_PREVIEW_ROWS = 8;
const CONFIRM_THRESHOLD = 25;

export function ReplacePanel({
  fonts,
  scan,
  plan,
  result,
  busy,
  ignoredFontKeys,
  variables,
  variablesLoading,
  variableResult,
  onApplyVariables,
  onToggleIgnored,
  onScan,
  onPlan,
  onApply,
  pendingApply,
  onPendingApplyConsumed,
  onReset,
}: ReplacePanelProps): JSX.Element {
  const [targets, setTargets] = useState<Record<FontKey, ReplacementTarget>>({});
  const [consolidate, setConsolidate] = useState<ReplacementTarget | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [segmentOverrides, setSegmentOverrides] = useState<Record<string, SegmentOverride[]>>({});
  const [scopeFilter, setScopeFilter] = useState('all');

  useEffect(() => {
    setConfirming(false);
  }, [plan]);

  const sources = useMemo(() => (scan ? scan.groups.filter((group) => group.count > 0) : []), [scan]);
  const missingGroups = useMemo(() => (scan ? scan.groups.filter((group) => group.missing) : []), [scan]);
  const ignored = useMemo(() => new Set(ignoredFontKeys), [ignoredFontKeys]);

  const mappings = useMemo<Mapping[]>(() => {
    const out: Mapping[] = [];
    for (const group of sources) {
      const target = targets[group.key];
      if (target) out.push({ fromKey: group.key, to: target });
    }
    return out;
  }, [sources, targets]);

  const scopedPlan = useMemo(() => {
    if (!plan) return null;
    const nodeIds = scopeNodeIds(scan, scopeFilter);
    return nodeIds ? filterPlanByNodeIds(plan, nodeIds) : plan;
  }, [plan, scan, scopeFilter]);

  const scopeLabels = useMemo(() => {
    const labels = new Map<string, string>();
    for (const node of scan?.nodes ?? []) {
      labels.set(
        node.nodeId,
        node.instanceName
          ? `Instance ${node.instanceName}`
          : node.componentName
            ? `Component ${node.componentName}`
            : node.pageName,
      );
    }
    return labels;
  }, [scan]);

  const resultGroups = useMemo(() => {
    if (!result) return [] as Array<{ label: string; count: number }>;
    const counts = new Map<string, number>();
    for (const entry of result.entries) {
      if (entry.action !== 'replace') continue;
      const label = scopeLabels.get(entry.nodeId) ?? 'Other';
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  }, [result, scopeLabels]);

  const setTargetForAll = (target: ReplacementTarget | null): void => {
    setConsolidate(target);
    setSegmentOverrides({});
    onReset();
    if (!target) {
      setTargets({});
      return;
    }
    const next: Record<FontKey, ReplacementTarget> = {};
    for (const group of sources) next[group.key] = target;
    setTargets(next);
  };

  const chooseTarget = (fromKey: FontKey, target: ReplacementTarget): void => {
    setConsolidate(null);
    setSegmentOverrides({});
    onReset();
    setTargets((current) => ({ ...current, [fromKey]: target }));
  };

  const clearTarget = (fromKey: FontKey): void => {
    setConsolidate(null);
    setSegmentOverrides({});
    onReset();
    setTargets((current) => {
      const next = { ...current };
      delete next[fromKey];
      return next;
    });
  };

  const skipCounts = useMemo(() => {
    if (!scopedPlan) return [] as Array<{ reason: string; count: number }>;
    const counts = new Map<string, number>();
    for (const entry of scopedPlan.entries) {
      if (entry.action !== 'skip') continue;
      const label = describeSkipReason(entry.reason);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()].map(([reason, count]) => ({ reason, count }));
  }, [scopedPlan]);

  const mappedNodeCount = useMemo(
    () => sources.reduce((sum, group) => (targets[group.key] ? sum + group.count : sum), 0),
    [sources, targets],
  );
  const applyCount = scopedPlan?.totals.replace ?? mappedNodeCount;
  const canApply = scopedPlan ? scopedPlan.totals.replace > 0 : mappings.length > 0;
  const unresolvedCount = scopedPlan
    ? scopedPlan.entries.reduce(
        (count, entry) =>
          count +
          (entry.reason === 'missing-source-font' ? 1 : 0) +
          (entry.segments?.filter((segment) => segment.reason === 'missing-source-font').length ?? 0),
        0,
      )
    : missingGroups
        .filter((group) => !targets[group.key])
        .reduce((sum, group) => sum + group.count, 0);

  const requestApply = (): void => {
    if (scopedPlan) {
      if (scopedPlan.totals.replace === 0) return;
      if (scopedPlan.scope === 'file' || scopedPlan.totals.replace > CONFIRM_THRESHOLD) {
        setConfirming(true);
        return;
      }
      onApply(scopedPlan);
      return;
    }
    if (mappings.length === 0) return;
    setConfirming(false);
    onPlan(mappings, segmentOverrides, { applyAfterPlan: true });
  };

  const confirmApply = (): void => {
    if (!scopedPlan) return;
    setConfirming(false);
    onApply(scopedPlan);
  };

  useEffect(() => {
    if (!pendingApply || !scopedPlan) return;
    onPendingApplyConsumed();
    if (scopedPlan.totals.replace === 0) {
      setConfirming(false);
      return;
    }
    if (scopedPlan.scope === 'file' || scopedPlan.totals.replace > CONFIRM_THRESHOLD) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    onApply(scopedPlan);
  }, [pendingApply, scopedPlan, onApply, onPendingApplyConsumed]);

  const updateSegments = (nodeId: string, overrides: SegmentOverride[]): void => {
    const next = { ...segmentOverrides, [nodeId]: overrides };
    setSegmentOverrides(next);
    onPlan(mappings, next);
  };

  if (!scan) {
    return (
      <div className="replace">
        <EmptyState
          tone={busy ? 'busy' : 'default'}
          icon={busy ? '◌' : '⌕'}
          title={busy ? 'Scanning the document…' : 'No scan yet'}
          description={
            busy
              ? 'Reading text nodes, available fonts and their usage.'
              : 'Run a scan first: the inventory tells us which fonts exist and how many nodes each one touches.'
          }
          action={
            busy ? null : (
              <button type="button" className="button button--primary" onClick={onScan}>
                Scan now
              </button>
            )
          }
        />
      </div>
    );
  }

  return (
    <div className="replace">
      <div className="replace__summary" aria-label="Scan summary">
        <span>
          <strong>{sources.length}</strong> source font{sources.length === 1 ? '' : 's'}
        </span>
        <span className="replace__dot" aria-hidden="true">
          ·
        </span>
        <span>
          <strong>{scan.scannedTextNodes}</strong> text node{scan.scannedTextNodes === 1 ? '' : 's'}
        </span>
        <span className="replace__dot" aria-hidden="true">
          ·
        </span>
        <span>{scan.scope} scope</span>
        {scan.cancelled ? <span className="chip chip--warn">cancelled</span> : null}
        <button type="button" className="linkButton replace__rescan" onClick={onScan} disabled={busy}>
          Rescan
        </button>
      </div>

      <section className="replaceStep" aria-labelledby="replace-targets-title">
        <header className="replaceStep__header">
          <span className="replaceStep__index" aria-hidden="true">
            1
          </span>
          <div>
            <h4 className="replaceStep__title" id="replace-targets-title">
              Choose targets
            </h4>
            <p className="replaceStep__hint">
              Map each source font, or consolidate everything to one font. Rows stay unchanged until you pick
              a target.
            </p>
          </div>
        </header>

        <div className="replace__bulk">
          <TargetPicker
            id="consolidate-target"
            fonts={fonts}
            variables={variables}
            value={consolidate}
            onChange={setTargetForAll}
            label="Consolidate every font to"
            placeholder="Pick one target font…"
            disabled={sources.length === 0}
          />
        </div>

        <ScopeSelector
          scan={scan}
          value={scopeFilter}
          onChange={(value) => {
            setScopeFilter(value);
            setConfirming(false);
          }}
        />

        <MissingFontWizard
          groups={missingGroups}
          fonts={fonts}
          targets={targets}
          busy={busy}
          ignoredFontKeys={ignoredFontKeys}
          onChoose={chooseTarget}
          onToggleIgnored={onToggleIgnored}
        />

        {sources.length === 0 ? (
          <EmptyState
            icon="⌕"
            title="No text nodes in scope"
            description="Select something on the canvas or switch the scope, then rescan."
            action={
              <button type="button" className="button button--sm" onClick={onScan} disabled={busy}>
                Rescan
              </button>
            }
          />
        ) : (
          <div className="tableWrap">
            <table className="table table--mapping">
              <thead>
                <tr>
                  <th scope="col">Source font</th>
                  <th scope="col" className="table__num">
                    Nodes
                  </th>
                  <th scope="col">Replacement</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((group) => {
                  const target = targets[group.key] ?? null;
                  const groupIgnored = ignored.has(group.key);
                  return (
                    <tr key={group.key} className={group.missing ? 'table__row--missing' : undefined}>
                      <td>
                        <span className="fontName">{group.font.family}</span>
                        <span className="fontStyle">
                          {group.font.style}
                          {group.missing ? ' · unavailable' : ''}
                          {groupIgnored ? ' · skipped' : ''}
                        </span>
                      </td>
                      <td className="table__num" data-label="Nodes">
                        {group.count}
                      </td>
                      <td data-label="Replacement">
                        <TargetPicker
                          compact
                          id={`target-${group.key.replace(/[^a-z0-9-]/gi, '-')}`}
                          fonts={fonts}
                          variables={variables}
                          value={target}
                          onChange={(next) => {
                            // A plan belongs to the mappings that produced it. Editing a
                            // target must invalidate it so Apply cannot use old mappings.
                            if (next) chooseTarget(group.key, next);
                            else clearTarget(group.key);
                          }}
                          label={`Target font for ${fontLabel(group.font)}`}
                          inputAriaLabel={`Target font for ${fontLabel(group.font)}`}
                          placeholder="Keep as is"
                          disabled={busy || groupIgnored}
                        />
                        {group.missing ? (
                          <button
                            type="button"
                            className="linkButton table__inlineAction"
                            onClick={() => onToggleIgnored(group.key, !groupIgnored)}
                            disabled={busy}
                          >
                            {groupIgnored ? 'Unskip' : 'Skip missing font'}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="replaceStep" aria-labelledby="replace-plan-title">
        <header className="replaceStep__header">
          <span className="replaceStep__index" aria-hidden="true">
            2
          </span>
          <div>
            <h4 className="replaceStep__title" id="replace-plan-title">
              Preview and apply
            </h4>
            <p className="replaceStep__hint">
              Preview writes nothing. Apply is one undoable step, grouped by Figma.
            </p>
          </div>
        </header>

        <div className="replace__hint" aria-live="polite">
          {!canApply
            ? 'Choose at least one replacement target.'
            : unresolvedCount > 0
              ? `${unresolvedCount} node${unresolvedCount === 1 ? '' : 's'} will be skipped because the source font is unavailable.`
              : `${mappings.length || scopedPlan?.mappings.length || 0} source font(s) mapped.`}
        </div>

        {confirming && scopedPlan ? (
          <section className="replace__confirm" aria-live="polite" aria-label="Confirm apply">
            <h4 className="replace__confirmTitle">
              Apply {scopedPlan.totals.replace} change{scopedPlan.totals.replace === 1 ? '' : 's'}?
            </h4>
            <p>
              This rewrites text nodes in the <strong>{scopedPlan.scope}</strong> scope. Figma records the run
              as one undo step.
            </p>
            <div className="replace__confirmActions">
              <button type="button" className="button button--primary" onClick={confirmApply} disabled={busy}>
                Yes, apply
              </button>
              <button type="button" className="button" onClick={() => setConfirming(false)} disabled={busy}>
                Cancel
              </button>
            </div>
          </section>
        ) : null}

        {scopedPlan ? (
          <section className="plan" aria-label="Plan preview">
            <h4 className="plan__title">
              Plan: {scopedPlan.totals.replace} to replace, {scopedPlan.totals.skip} to skip
            </h4>
            <ul className="plan__list">
              {scopedPlan.entries
                .filter((entry) => entry.action === 'replace')
                .slice(0, MAX_PREVIEW_ROWS)
                .map((entry) => (
                  <li key={entry.nodeId} className="plan__item">
                    <span className="plan__node">{entry.nodeName}</span>
                    <span className="plan__change">
                      {entry.from.map(fontLabel).join(', ') || '—'} →{' '}
                      {entry.to
                        ? targetLabel(entry.to)
                        : entry.rangeTargets && entry.rangeTargets.length > 0
                          ? `${entry.rangeTargets.length} targets`
                          : '—'}
                    </span>
                  </li>
                ))}
            </ul>
            {scopedPlan.totals.replace > MAX_PREVIEW_ROWS ? (
              <p className="plan__more">+{scopedPlan.totals.replace - MAX_PREVIEW_ROWS} more…</p>
            ) : null}
            {skipCounts.length > 0 ? (
              <ul className="plan__skips">
                {skipCounts.map((item) => (
                  <li key={item.reason}>
                    {item.reason}: {item.count}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {scopedPlan ? (
          <SegmentReview
            entries={scopedPlan.entries}
            fonts={fonts}
            mappings={mappings}
            overrides={segmentOverrides}
            busy={busy}
            onChange={updateSegments}
          />
        ) : null}

        {result ? (
          <section className={`result${result.failed > 0 || result.changed === 0 ? ' result--error' : ''}`} aria-label="Apply result">
            <h4 className="result__title">
              {result.changed === 0 && result.failed === 0
                ? `Nothing changed — ${result.skipped} skipped`
                : result.failed > 0
                  ? 'Applied with errors'
                  : 'Applied'}{' '}
              — {result.changed} changed, {result.skipped} skipped, {result.failed} failed ·{' '}
              {result.durationMs} ms
            </h4>
            {resultGroups.length > 0 ? (
              <ul className="result__groups" aria-label="Results by scope">
                {resultGroups.map((group) => (
                  <li key={group.label}>
                    <span>{group.label}</span>
                    <span>{group.count} changed</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {result.errors.length > 0 ? (
              <ul className="result__errors">
                {result.errors.map((error, index) => (
                  <li key={`${error.nodeId ?? 'node'}-${index}`}>
                    <strong>{error.nodeName ?? error.nodeId ?? 'Node'}</strong>: {error.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="result__ok">Undo (⌘Z / Ctrl+Z) reverts the whole run in one step.</p>
            )}
          </section>
        ) : null}
      </section>

      <section className="replaceStep" aria-labelledby="replace-variables-title">
        <header className="replaceStep__header">
          <span className="replaceStep__index" aria-hidden="true">
            3
          </span>
          <div>
            <h4 className="replaceStep__title" id="replace-variables-title">
              Variables in this file
            </h4>
            <p className="replaceStep__hint">
              Inspect or edit mode values for STRING and FLOAT variables that can drive a font field.
            </p>
          </div>
        </header>
        <details className="replaceVariables">
          <summary>
            Variables in this file
            {variables ? ` (${variables.collections.reduce((sum, c) => sum + c.variables.length, 0)})` : ''}
          </summary>
          <VariablesPanel
            snapshot={variables}
            busy={busy || variablesLoading}
            result={variableResult}
            onApply={onApplyVariables}
          />
        </details>
      </section>

      <div className="replace__actionBar" role="group" aria-label="Replace actions">
        <button
          type="button"
          className="button"
          onClick={() => onPlan(mappings, segmentOverrides)}
          disabled={busy || mappings.length === 0}
        >
          {busy ? 'Working…' : 'Preview plan'}
        </button>
        <button
          type="button"
          className="button button--primary"
          onClick={requestApply}
          disabled={busy || !canApply}
        >
          Apply {applyCount} change{applyCount === 1 ? '' : 's'}
        </button>
        {plan || result ? (
          <button type="button" className="linkButton" onClick={onReset}>
            Reset
          </button>
        ) : null}
      </div>
    </div>
  );
}
