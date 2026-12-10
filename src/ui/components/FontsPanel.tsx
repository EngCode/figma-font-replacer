import { Fragment, useEffect, useMemo, useState } from 'react';
import type {
  ApplySummary,
  DocumentInfo,
  FontKey,
  FontRef,
  FontVariablesSnapshot,
  Mapping,
  ReplacementPlan,
  ScanProgress,
  ScanScope,
  ScanSummary,
  SegmentOverride,
  TextRun,
  VariableApplySummary,
  VariableUpdatePlan,
} from '../../shared/contracts';
import {
  collectMappings,
  familyOptions,
  familySuggestions,
  groupFamilies,
  mappedNodeCount,
  styleEquivalences,
  type FamilyGroup,
  type FamilyTarget,
} from '../../shared/family';
import { fontLabel } from '../../shared/fontKey';
import { describeSkipReason, filterPlanByNodeIds } from '../../shared/planner';
import { targetLabel } from '../../shared/target';
import { EmptyState } from './EmptyState';
import { FamilyTargetPicker } from './FamilyTargetPicker';
import { SegmentReview } from './SegmentReview';
import { ScopeSelector, scopeNodeIds } from './ScopeSelector';
import { VariablesPanel } from './VariablesPanel';

export interface FontsPanelProps {
  info: DocumentInfo;
  fonts: FontRef[];
  scope: ScanScope;
  scan: ScanSummary | null;
  plan: ReplacementPlan | null;
  result: ApplySummary | null;
  busy: boolean;
  progress: ScanProgress | null;
  showMixed: boolean;
  ignoredFontKeys: FontKey[];
  variables: FontVariablesSnapshot | null;
  variablesLoading: boolean;
  variableResult: VariableApplySummary | null;
  runsByNode: Record<string, TextRun[]>;
  onScopeChange: (scope: ScanScope) => void;
  onScan: () => void;
  onSetIgnored: (keys: FontKey[], ignored: boolean) => void;
  onApplyVariables: (plan: VariableUpdatePlan) => void;
  onPlan: (
    mappings: Mapping[],
    segmentOverrides?: Record<string, SegmentOverride[]>,
    options?: { applyAfterPlan?: boolean },
  ) => void;
  onApply: (plan: ReplacementPlan) => void;
  pendingApply: boolean;
  onPendingApplyConsumed: () => void;
  onReset: () => void;
  onLocate: (nodeId: string) => void;
  onInspect: (nodeId: string) => void;
}

const MAX_PREVIEW_ROWS = 6;
const CONFIRM_THRESHOLD = 25;
const SCOPES: Array<{ value: ScanScope; label: string }> = [
  { value: 'selection', label: 'Selection' },
  { value: 'page', label: 'Page' },
  { value: 'file', label: 'File' },
];

function normalizeStyle(style: string): string {
  return style.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function summaryStyleCount(families: FamilyGroup[]): number {
  return families.reduce((total, family) => total + family.styles.length, 0);
}

export function FontsPanel({
  info,
  fonts,
  scope,
  scan,
  plan,
  result,
  busy,
  progress,
  showMixed,
  ignoredFontKeys,
  variables,
  variablesLoading,
  variableResult,
  runsByNode,
  onScopeChange,
  onScan,
  onSetIgnored,
  onApplyVariables,
  onPlan,
  onApply,
  pendingApply,
  onPendingApplyConsumed,
  onReset,
  onLocate,
  onInspect,
}: FontsPanelProps): JSX.Element {
  const [targets, setTargets] = useState<Record<string, FamilyTarget>>({});
  const [confirming, setConfirming] = useState(false);
  const [segmentOverrides, setSegmentOverrides] = useState<Record<string, SegmentOverride[]>>({});
  const [scopeFilter, setScopeFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    setConfirming(false);
  }, [plan]);

  const families = useMemo(
    () => groupFamilies(scan ? scan.groups.filter((group) => group.count > 0) : []),
    [scan],
  );
  const catalog = useMemo(() => familyOptions(fonts), [fonts]);
  const ignored = useMemo(() => new Set(ignoredFontKeys), [ignoredFontKeys]);

  const mappings = useMemo(
    () => collectMappings(families, targets, fonts, ignoredFontKeys),
    [families, targets, fonts, ignoredFontKeys],
  );

  const scopedPlan = useMemo(() => {
    if (!plan) return null;
    const nodeIds = scopeNodeIds(scan, scopeFilter);
    return nodeIds ? filterPlanByNodeIds(plan, nodeIds) : plan;
  }, [plan, scan, scopeFilter]);

  const nodeNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of scan?.nodes ?? []) map.set(node.nodeId, node.name);
    return map;
  }, [scan]);

  const visibleFamilies = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return families;
    return families.filter(
      (family) =>
        family.family.toLowerCase().includes(needle) ||
        family.styles.some((style) => style.font.style.toLowerCase().includes(needle)),
    );
  }, [families, query]);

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

  const applyCount =
    scopedPlan?.totals.replace ?? mappedNodeCount(families, targets, fonts, ignoredFontKeys);
  const canApply = scopedPlan ? scopedPlan.totals.replace > 0 : mappings.length > 0;

  const unresolvedCount = useMemo(() => {
    if (scopedPlan) {
      return scopedPlan.entries.reduce(
        (count, entry) =>
          count +
          (entry.reason === 'missing-source-font' ? 1 : 0) +
          (entry.segments?.filter((segment) => segment.reason === 'missing-source-font').length ?? 0),
        0,
      );
    }
    return families
      .filter((family) => family.missing && !targets[family.key])
      .reduce(
        (total, family) =>
          total +
          family.styles
            .filter((style) => style.missing && !ignored.has(style.key))
            .reduce((sum, style) => sum + style.count, 0),
        0,
      );
  }, [scopedPlan, families, targets, ignored]);

  const chooseTarget = (key: string, target: FamilyTarget | null): void => {
    setSegmentOverrides({});
    setTargets((current) => {
      const next = { ...current };
      if (target) next[key] = target;
      else delete next[key];
      return next;
    });
    onReset();
  };

  const toggleFamilyIgnored = (family: FamilyGroup): void => {
    const keys = family.styles.filter((style) => style.missing).map((style) => style.key);
    if (keys.length === 0) return;
    const allIgnored = keys.every((key) => ignored.has(key));
    onSetIgnored(keys, !allIgnored);
    chooseTarget(family.key, null);
  };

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

  const confirmingApply = (): void => {
    if (!scopedPlan) return;
    setConfirming(false);
    onApply(scopedPlan);
  };

  const hint = !canApply
    ? 'Pick a target family to continue.'
    : unresolvedCount > 0
      ? `${unresolvedCount} node${unresolvedCount === 1 ? ' uses' : 's use'} an unavailable font and will be skipped unless you pick a substitute.`
      : `${applyCount} node${applyCount === 1 ? '' : 's'} will be rewritten. Weights are matched automatically.`;

  return (
    <div className="fonts">
      <div className="fontsBar">
        <div className="segmented" role="group" aria-label="Scan scope">
          {SCOPES.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`segmented__item${scope === option.value ? ' segmented__item--active' : ''}`}
              aria-pressed={scope === option.value}
              onClick={() => onScopeChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <button type="button" className="button button--primary" onClick={onScan} disabled={busy}>
          {busy ? 'Scanning…' : scan ? 'Rescan' : 'Scan'}
        </button>
        <span className="fontsBar__meta">
          {scan
            ? `${families.length} famil${families.length === 1 ? 'y' : 'ies'} · ${summaryStyleCount(
                families,
              )} fonts · ${scan.scannedTextNodes} nodes`
            : info.pageName}
          {progress && progress.phase !== 'done'
            ? ` · ${progress.scanned}/${progress.total}`
            : null}
        </span>
        {scan ? (
          <input
            className="fontsBar__filter"
            type="search"
            placeholder="Filter families…"
            aria-label="Filter font families"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        ) : null}
      </div>

      {!scan ? (
        <EmptyState
          tone={busy ? 'busy' : 'default'}
          icon={busy ? '◌' : '⌕'}
          title={busy ? 'Scanning the document…' : 'No scan yet'}
          description={
            busy
              ? 'Reading text nodes and available fonts.'
              : 'Pick a scope and scan to list every font family and its usage.'
          }
          action={
            busy ? null : (
              <button type="button" className="button button--primary" onClick={onScan}>
                Scan now
              </button>
            )
          }
        />
      ) : families.length === 0 ? (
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
        <>
          <div className="tableWrap fonts__tableWrap">
            <table className="table fontsTable">
              <thead>
                <tr>
                  <th scope="col">Family</th>
                  <th scope="col">Styles used</th>
                  <th scope="col" className="table__num">
                    Nodes
                  </th>
                  <th scope="col">Replace with</th>
                </tr>
              </thead>
              <tbody>
                {visibleFamilies.map((family) => {
                  const target = targets[family.key] ?? null;
                  const missingKeys = family.styles.filter((style) => style.missing).map((style) => style.key);
                  const familyIgnored = missingKeys.length > 0 && missingKeys.every((key) => ignored.has(key));
                  const isExpanded = expanded === family.key;
                  const pairs =
                    target && target.kind === 'family'
                      ? styleEquivalences(family, target.family, fonts, ignoredFontKeys)
                      : [];
                  const changedPairs = pairs.filter(
                    (pair) => pair.to && normalizeStyle(pair.from.style) !== normalizeStyle(pair.to.style),
                  );
                  const suggestions =
                    family.missing && !familyIgnored && !target
                      ? familySuggestions(family.styles[0]!.font, fonts, ignoredFontKeys, 3)
                      : [];
                  return (
                    <Fragment key={family.key}>
                      <tr className={family.missing ? 'fontsTable__row--missing' : undefined}>
                        <td>
                          <span className="fontName">{family.family}</span>
                          <span className="badges fontsTable__signals">
                            {family.missing ? (
                              <span className="chip chip--danger">
                                missing{family.missingStyleCount > 1 ? ` ×${family.missingStyleCount}` : ''}
                              </span>
                            ) : null}
                            {familyIgnored ? <span className="chip">skipped</span> : null}
                            {showMixed && family.mixedNodeIds.length > 0 ? (
                              <button
                                type="button"
                                className="chip chip--button chip--warn"
                                aria-expanded={isExpanded}
                                title={`${family.mixedNodeIds.length} mixed nodes — show runs`}
                                onClick={() => setExpanded(isExpanded ? null : family.key)}
                              >
                                mixed ×{family.mixedNodeIds.length}
                              </button>
                            ) : null}
                            {family.styleLinkedCount > 0 ? (
                              <span className="chip" title="Linked to a text style">
                                style ×{family.styleLinkedCount}
                              </span>
                            ) : null}
                            {family.instanceCount > 0 ? (
                              <span className="chip" title="Inside component instances">
                                instance ×{family.instanceCount}
                              </span>
                            ) : null}
                          </span>
                        </td>
                        <td data-label="Styles">
                          <span className="fontsTable__styles">
                            {family.styles.map((style) => style.font.style).join(' · ')}
                          </span>
                        </td>
                        <td className="table__num" data-label="Nodes">
                          {family.count}
                        </td>
                        <td data-label="Replacement">
                          <FamilyTargetPicker
                            families={catalog}
                            variables={variables}
                            value={target}
                            onChange={(next) => chooseTarget(family.key, next)}
                            label={`Replacement for ${family.family}`}
                            inputAriaLabel={`Replace ${family.family} with`}
                            disabled={busy || familyIgnored}
                          />
                          {target && target.kind === 'family' && family.styles.length > 0 ? (
                            changedPairs.length > 0 ? (
                              <p className="fontsTable__equivalence">
                                {changedPairs
                                  .map((pair) => `${pair.from.style} → ${pair.to?.style ?? 'unavailable'}`)
                                  .join(' · ')}
                              </p>
                            ) : (
                              <p className="fontsTable__equivalence fontsTable__equivalence--ok">
                                Weights match
                              </p>
                            )
                          ) : null}
                          {suggestions.length > 0 ? (
                            <div className="fontsTable__suggestions">
                              <span className="fontsTable__suggestionLabel">Try</span>
                              {suggestions.map((suggestion) => (
                                <button
                                  key={suggestion.family}
                                  type="button"
                                  className="chip chip--button"
                                  onClick={() =>
                                    chooseTarget(family.key, {
                                      kind: 'family',
                                      family: suggestion.family,
                                    })
                                  }
                                  disabled={busy}
                                >
                                  {suggestion.family}
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {missingKeys.length > 0 ? (
                            <button
                              type="button"
                              className="linkButton fontsTable__skip"
                              onClick={() => toggleFamilyIgnored(family)}
                              disabled={busy}
                            >
                              {familyIgnored ? 'Unskip' : 'Skip'}
                            </button>
                          ) : null}
                        </td>
                      </tr>

                      {isExpanded ? (
                        <tr className="fontsTable__detail">
                          <td colSpan={4}>
                            <ul className="runs">
                              {family.mixedNodeIds.map((nodeId) => {
                                const runs = runsByNode[nodeId];
                                return (
                                  <li key={nodeId} className="runs__node">
                                    <div className="runs__head">
                                      <span className="runs__name">{nodeNames.get(nodeId) ?? nodeId}</span>
                                      {runs ? null : (
                                        <button
                                          type="button"
                                          className="linkButton"
                                          aria-label={`Show runs for ${nodeNames.get(nodeId) ?? nodeId}`}
                                          onClick={() => onInspect(nodeId)}
                                        >
                                          Show runs
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="linkButton"
                                        aria-label={`Locate ${nodeNames.get(nodeId) ?? nodeId}`}
                                        onClick={() => onLocate(nodeId)}
                                      >
                                        Locate
                                      </button>
                                    </div>
                                    {runs ? (
                                      <ul className="runs__list">
                                        {runs.map((run) => (
                                          <li key={`${run.start}-${run.end}`} className="runs__run">
                                            <span className="runs__font">{fontLabel(run.font)}</span>
                                            <span className="runs__range">
                                              {run.start}–{run.end}
                                            </span>
                                            <span className="runs__text">“{run.text.slice(0, 48)}”</span>
                                          </li>
                                        ))}
                                      </ul>
                                    ) : null}
                                  </li>
                                );
                              })}
                            </ul>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {visibleFamilies.length === 0 ? (
            <p className="fonts__noMatch">
              No families match “{query}”.{' '}
              <button type="button" className="linkButton" onClick={() => setQuery('')}>
                Clear filter
              </button>
            </p>
          ) : null}

          <div className="fonts__actions" role="group" aria-label="Replace actions">
            <span className="fonts__hint" aria-live="polite">
              {hint}
            </span>
            <button
              type="button"
              className="button"
              onClick={() => onPlan(mappings, segmentOverrides)}
              disabled={busy || mappings.length === 0}
            >
              Preview plan
            </button>
            <button
              type="button"
              className="button button--primary"
              onClick={requestApply}
              disabled={busy || !canApply}
            >
              Apply {applyCount} change{applyCount === 1 ? '' : 's'}
            </button>
          </div>

          {confirming && scopedPlan ? (
            <section className="replace__confirm" aria-live="polite" aria-label="Confirm apply">
              <h4 className="replace__confirmTitle">
                Apply {scopedPlan.totals.replace} change{scopedPlan.totals.replace === 1 ? '' : 's'}?
              </h4>
              <p>
                This rewrites text nodes in the <strong>{scopedPlan.scope}</strong> scope. Figma records
                the run as one undo step.
              </p>
              <div className="replace__confirmActions">
                <button type="button" className="button button--primary" onClick={confirmingApply} disabled={busy}>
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
            <section
              className={`result${result.failed > 0 || result.changed === 0 ? ' result--error' : ''}`}
              aria-label="Apply result"
            >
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
                <>
                  <ul className="result__errors">
                    {result.errors.map((error, index) => (
                      <li key={`${error.nodeId ?? 'node'}-${index}`}>
                        <strong>{error.nodeName ?? error.nodeId ?? 'Node'}</strong>: {error.message}
                      </li>
                    ))}
                  </ul>
                  <div className="result__actions">
                    <button type="button" className="button button--sm" onClick={onScan} disabled={busy}>
                      Rescan and try again
                    </button>
                  </div>
                </>
              ) : (
                <p className="result__ok">Undo (⌘Z / Ctrl+Z) reverts the whole run in one step.</p>
              )}
            </section>
          ) : null}

          <details className="fonts__advanced">
            <summary>Advanced</summary>
            <ScopeSelector
              scan={scan}
              value={scopeFilter}
              onChange={(value) => {
                setScopeFilter(value);
                setConfirming(false);
              }}
            />
            <details className="replaceVariables">
              <summary>
                Variables in this file
                {variables
                  ? ` (${variables.collections.reduce((sum, collection) => sum + collection.variables.length, 0)})`
                  : ''}
              </summary>
              <VariablesPanel
                snapshot={variables}
                busy={busy || variablesLoading}
                result={variableResult}
                onApply={onApplyVariables}
              />
            </details>
          </details>
        </>
      )}
    </div>
  );
}
