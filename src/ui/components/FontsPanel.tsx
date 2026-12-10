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
import { filterPlanByNodeIds } from '../../shared/planner';
import { ApplyResult } from './ApplyResult';
import { EmptyState } from './EmptyState';
import { FamilyTargetPicker } from './FamilyTargetPicker';
import { ReviewChanges } from './ReviewChanges';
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

type View = 'map' | 'review';

const CONFIRM_THRESHOLD = 25;
const SCOPES: Array<{ value: ScanScope; label: string }> = [
  { value: 'selection', label: 'Selection' },
  { value: 'page', label: 'Page' },
  { value: 'file', label: 'File' },
];

function normalizeStyle(style: string): string {
  return style.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function scopeLabel(scope: ScanScope): string {
  return scope === 'selection' ? 'current selection' : scope === 'page' ? 'current page' : 'whole file';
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
  const [view, setView] = useState<View>('map');
  const [reviewPending, setReviewPending] = useState(false);

  useEffect(() => {
    setConfirming(false);
  }, [plan]);

  useEffect(() => {
    if (reviewPending && plan) {
      setReviewPending(false);
      setView('review');
    }
  }, [reviewPending, plan]);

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
    setView('map');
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

  const openReview = (): void => {
    if (scopedPlan) {
      setView('review');
      return;
    }
    if (mappings.length === 0) return;
    setReviewPending(true);
    onPlan(mappings, segmentOverrides);
  };

  const confirmingApply = (): void => {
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

  const footerTitle = !canApply
    ? 'Pick a target family'
    : unresolvedCount > 0
      ? `${applyCount} layer${applyCount === 1 ? '' : 's'} ready, some skipped`
      : `${applyCount} layer${applyCount === 1 ? '' : 's'} ready to update`;
  const footerSub = !canApply
    ? 'Every row stays unchanged until you choose a replacement.'
    : unresolvedCount > 0
      ? `${unresolvedCount} missing layer${unresolvedCount === 1 ? '' : 's'} ${
          unresolvedCount === 1 ? 'needs' : 'need'
        } a substitute or Skip.`
      : 'Weights are matched automatically.';

  if (!scan) {
    return (
      <div className="fonts">
        <div className="fontsHead">
          <div>
            <h2 className="fontsTitle">Map fonts</h2>
            <p className="fontsSubtitle">{info.pageName}</p>
          </div>
          <button type="button" className="button" onClick={onScan} disabled={busy}>
            {busy ? 'Scanning…' : 'Rescan'}
          </button>
        </div>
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
      </div>
    );
  }

  const confirmBlock = confirming && scopedPlan ? (
    <section className="replace__confirm" aria-live="polite" aria-label="Confirm apply">
      <h4 className="replace__confirmTitle">
        Apply {scopedPlan.totals.replace} change{scopedPlan.totals.replace === 1 ? '' : 's'}?
      </h4>
      <p>
        This rewrites text nodes in the <strong>{scopeLabel(scopedPlan.scope)}</strong> scope. Figma
        records the run as one undo step.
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
  ) : null;

  if (view === 'review' && scopedPlan) {
    return (
      <div className="fonts">
        <ReviewChanges
          families={families}
          targets={targets}
          fonts={fonts}
          variables={variables}
          scan={scan}
          plan={scopedPlan}
          scope={scope}
          ignoredFontKeys={ignoredFontKeys}
          busy={busy}
          segmentOverrides={segmentOverrides}
          onSegmentChange={updateSegments}
          onRescan={onScan}
        />
        {result ? (
          <ApplyResult result={result} groups={resultGroups} busy={busy} onScan={onScan} />
        ) : null}
        {confirmBlock}
        <div className="fontsFooter">
          <div className="fontsFooter__status">
            <strong>
              {applyCount} change{applyCount === 1 ? '' : 's'} in this plan
            </strong>
            <span>Scope: {scopeLabel(scopedPlan.scope)}</span>
          </div>
          <div className="fontsFooter__actions">
            <button type="button" className="button" onClick={() => setView('map')} disabled={busy}>
              Back to fonts
            </button>
            <button
              type="button"
              className="button button--primary"
              onClick={requestApply}
              disabled={busy || applyCount === 0}
            >
              Apply {applyCount} change{applyCount === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fonts">
      <div className="fontsHead">
        <div>
          <h2 className="fontsTitle">Map fonts</h2>
          <p className="fontsSubtitle">
            {families.length} font famil{families.length === 1 ? 'y' : 'ies'} ·{' '}
            {scan.scannedTextNodes} text layer{scan.scannedTextNodes === 1 ? '' : 's'}
            {scan.cancelled ? ' · scan cancelled' : ''}
          </p>
        </div>
        <button type="button" className="button" onClick={onScan} disabled={busy}>
          {busy ? 'Scanning…' : 'Rescan'}
        </button>
      </div>

      <div className="fontsToolbar">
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
        <div className="fontsFilter">
          <span className="fontsFilter__icon" aria-hidden="true">
            ⌕
          </span>
          <input
            type="search"
            placeholder="Filter families…"
            aria-label="Filter font families"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {families.length === 0 ? (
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
        <div className="fontsTableCard">
          <table className="table fontsTable">
            <thead>
              <tr>
                <th scope="col">Current font</th>
                <th scope="col" className="fontsTable__layersHead">
                  Layers
                </th>
                <th scope="col">Replacement</th>
              </tr>
            </thead>
            <tbody>
              {visibleFamilies.map((family) => {
                const target = targets[family.key] ?? null;
                const missingKeys = family.styles
                  .filter((style) => style.missing)
                  .map((style) => style.key);
                const familyIgnored =
                  missingKeys.length > 0 && missingKeys.every((key) => ignored.has(key));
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
                    <tr
                      className={
                        family.missing
                          ? 'fontsTable__row--missing'
                          : target
                            ? 'fontsTable__row--mapped'
                            : undefined
                      }
                    >
                      <td>
                        <span className="fontsTable__family">{family.family}</span>
                        <span className="fontsTable__style">
                          {family.styles.map((style) => style.font.style).join(' · ')}
                          {family.instanceCount > 0
                            ? ` · ${family.instanceCount} instance${family.instanceCount === 1 ? '' : 's'}`
                            : ''}
                          {family.missing ? ' · unavailable' : ''}
                          {familyIgnored ? ' · skipped' : ''}
                        </span>
                        {showMixed || family.missing ? (
                          <span className="badges fontsTable__signals">
                            {family.missing ? <span className="chip chip--danger">missing</span> : null}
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
                          </span>
                        ) : null}
                      </td>
                      <td className="fontsTable__layers" data-label="Layers">
                        {family.count}
                      </td>
                      <td data-label="Replacement">
                        <div className="replaceCell">
                          <span className="replaceCell__arrow" aria-hidden="true">
                            {target ? '→' : ''}
                          </span>
                          <div className="replaceCell__main">
                            <FamilyTargetPicker
                              families={catalog}
                              variables={variables}
                              value={target}
                              onChange={(next) => chooseTarget(family.key, next)}
                              label={`Replacement for ${family.family}`}
                              inputAriaLabel={`Replace ${family.family} with`}
                              disabled={busy || familyIgnored}
                            />
                            {changedPairs.length > 0 ? (
                              <p className="fontsTable__equivalence">
                                {changedPairs
                                  .map((pair) => `${pair.from.style} → ${pair.to?.style ?? 'unavailable'}`)
                                  .join(' · ')}
                              </p>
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
                                {familyIgnored ? 'Unskip' : 'Skip missing'}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </td>
                    </tr>

                    {isExpanded ? (
                      <tr className="fontsTable__detail">
                        <td colSpan={3}>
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
      )}

      {visibleFamilies.length === 0 && query.trim() ? (
        <p className="fonts__noMatch">
          No families match “{query}”.{' '}
          <button type="button" className="linkButton" onClick={() => setQuery('')}>
            Clear filter
          </button>
        </p>
      ) : null}

      <details className="fonts__advanced">
        <summary>
          <span className="fonts__advancedChevron" aria-hidden="true">
            ▾
          </span>
          Advanced settings
          <span className="fonts__advancedMeta">
            {variables
              ? `${variables.collections.reduce((sum, collection) => sum + collection.variables.length, 0)} variables`
              : 'scope & variables'}
          </span>
        </summary>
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

      {result ? <ApplyResult result={result} groups={resultGroups} busy={busy} onScan={onScan} /> : null}
      {confirmBlock}

      <div className="fontsFooter">
        <div className="fontsFooter__status">
          <strong>{footerTitle}</strong>
          <span>
            {progress && progress.phase !== 'done'
              ? `Scanning ${progress.scanned}/${progress.total} text layers…`
              : footerSub}
          </span>
        </div>
        <div className="fontsFooter__actions">
          <button
            type="button"
            className="button"
            onClick={openReview}
            disabled={busy || (!scopedPlan && mappings.length === 0)}
          >
            Review plan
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
      </div>
    </div>
  );
}
