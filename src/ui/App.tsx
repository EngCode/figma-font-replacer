import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApplySummary,
  DocumentInfo,
  FontKey,
  FontRef,
  FontVariablesSnapshot,
  Mapping,
  PluginError,
  PluginSettings,
  ReplacementPlan,
  ScanScope,
  ScanProgress,
  ScanSummary,
  SegmentOverride,
  StyleApplySummary,
  StyleUpdatePlan,
  TextRun,
  TextStyleInfo,
  VariableApplySummary,
  VariableUpdatePlan,
} from '../shared/contracts';
import type { PluginResponse, UiRequest } from '../shared/messages';
import type { UiTransport } from './transport';
import { Tabs, type TabDef } from './components/Tabs';
import { StatusHeader } from './components/StatusHeader';
import { Banner, Panel } from './components/Panel';
import { EmptyState } from './components/EmptyState';
import { InventoryTable } from './components/InventoryTable';
import { ReplacePanel } from './components/ReplacePanel';
import { ReportPanel } from './components/ReportPanel';
import { StylesPanel } from './components/StylesPanel';
import { VariablesPanel } from './components/VariablesPanel';
import { copyTextToClipboard, downloadTextFile } from './clipboard';
import { buildAuditReport, renderAuditText } from '../shared/report';

interface Session {
  info: DocumentInfo;
  fonts: FontRef[];
  styles: TextStyleInfo[];
  settings: PluginSettings;
}

type TabId = 'inventory' | 'replace' | 'styles' | 'variables' | 'report' | 'settings';

const TABS: TabDef[] = [
  { id: 'inventory', label: 'Inventory' },
  { id: 'replace', label: 'Replace' },
  { id: 'styles', label: 'Styles' },
  { id: 'variables', label: 'Variables' },
  { id: 'report', label: 'Report' },
  { id: 'settings', label: 'Settings' },
];

export interface AppProps {
  transport: UiTransport;
}

export function App({ transport }: AppProps): JSX.Element {
  const [session, setSession] = useState<Session | null>(null);
  const [scan, setScan] = useState<ScanSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [tab, setTab] = useState<TabId>('inventory');
  const [error, setError] = useState<PluginError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<ReplacementPlan | null>(null);
  const [pendingApply, setPendingApply] = useState(false);
  const [applyResult, setApplyResult] = useState<ApplySummary | null>(null);
  const [styleResult, setStyleResult] = useState<StyleApplySummary | null>(null);
  const [variables, setVariables] = useState<FontVariablesSnapshot | null>(null);
  const [variableResult, setVariableResult] = useState<VariableApplySummary | null>(null);
  const [variablesLoading, setVariablesLoading] = useState(false);
  const [runsByNode, setRunsByNode] = useState<Record<string, TextRun[]>>({});
  const [lastPlan, setLastPlan] = useState<ReplacementPlan | null>(null);
  const [reportStatus, setReportStatus] = useState<string | null>(null);
  const scopeRef = useRef<ScanScope>('selection');
  const scanRef = useRef<ScanSummary | null>(null);
  const pendingExportRef = useRef<'csv' | 'text' | null>(null);

  useEffect(() => {
    const unsubscribe = transport.subscribe((response: PluginResponse) => {
      switch (response.type) {
        case 'ready':
          setSession({
            info: response.info,
            fonts: response.fonts,
            styles: response.styles,
            settings: response.settings,
          });
          break;
        case 'settingsResult':
          setSession((current) => (current ? { ...current, settings: response.settings } : current));
          break;
        case 'scanResult':
          setScan(response.summary);
          setScanProgress(null);
          setBusy(false);
          setAnnouncement(
            `Scan finished: ${response.summary.groups.length} font${
              response.summary.groups.length === 1 ? '' : 's'
            } across ${response.summary.scannedTextNodes} text node${
              response.summary.scannedTextNodes === 1 ? '' : 's'
            }.`,
          );
          break;
        case 'planResult':
          setPlan(response.plan);
          // Keep the plan as the audit source after apply clears the active plan.
          setLastPlan(response.plan);
          setApplyResult(null);
          setReportStatus(null);
          setBusy(false);
          setAnnouncement(
            `Plan ready: ${response.plan.totals.replace} to replace, ${response.plan.totals.skip} to skip.`,
          );
          break;
        case 'applyResult':
          setApplyResult(response.summary);
          setBusy(false);
          setAnnouncement(
            `Apply finished: ${response.summary.changed} changed, ${response.summary.skipped} skipped, ${response.summary.failed} failed.`,
          );
          if (response.summary.changed > 0) {
            // The inventory and plan describe the pre-apply document. Refresh it
            // so a second Apply cannot silently rewrite nodes that already changed.
            setPlan(null);
            setBusy(true);
            transport.send({ type: 'scan', scope: scopeRef.current });
          }
          break;
        case 'exportResult': {
          const pending = pendingExportRef.current;
          pendingExportRef.current = null;
          const downloaded =
            pending === 'csv' ? downloadTextFile(response.filename, response.content, 'text/csv') : false;
          setReportStatus(
            downloaded
              ? `Downloaded ${response.filename}`
              : `Export ready: ${response.filename}. Copy the preview if the download is blocked.`,
          );
          break;
        }
        case 'stylesResult':
          setSession((current) => (current ? { ...current, styles: response.styles } : current));
          break;
        case 'styleApplyResult':
          setStyleResult(response.summary);
          setBusy(false);
          setAnnouncement(
            `Style apply finished: ${response.summary.updated} updated, ${response.summary.skipped} skipped, ${response.summary.failed} failed.`,
          );
          if (response.summary.updated > 0) {
            transport.send({ type: 'listStyles' });
            if (scanRef.current) {
              setBusy(true);
              transport.send({ type: 'scan', scope: scopeRef.current });
            }
          }
          break;
        case 'fontVariablesResult':
          setVariables(response.snapshot);
          setVariablesLoading(false);
          break;
        case 'variableApplyResult':
          setVariableResult(response.summary);
          setBusy(false);
          setAnnouncement(
            `Variable apply finished: ${response.summary.updated} updated, ${response.summary.failed} failed.`,
          );
          if (response.summary.updated > 0) {
            setVariablesLoading(true);
            transport.send({ type: 'listFontVariables' });
            if (scanRef.current) {
              setBusy(true);
              transport.send({ type: 'scan', scope: scopeRef.current });
            }
          }
          break;
        case 'runsResult':
          setRunsByNode((current) => ({ ...current, [response.nodeId]: response.runs }));
          break;
        case 'scanProgress':
          setScanProgress(response.progress.phase === 'done' ? null : response.progress);
          setBusy(response.progress.phase !== 'done');
          break;
        case 'notify':
          if (response.level === 'error') setError({ code: 'internal', message: response.message });
          else setNotice(response.message);
          break;
        case 'error':
          pendingExportRef.current = null;
          setPendingApply(false);
          setVariablesLoading(false);
          setScanProgress(null);
          setError(response.error);
          setBusy(false);
          break;
        default:
          break;
      }
    });

    transport.send({ type: 'ready' });
    return unsubscribe;
  }, [transport]);

  const send = useCallback(
    (request: UiRequest) => {
      transport.send(request);
    },
    [transport],
  );

  const patchSettings = useCallback(
    (patch: Partial<PluginSettings>) => {
      // Planning policies are baked into a plan. Clear it so Apply can never use
      // a preview made under different settings.
      if (
        patch.instancePolicy !== undefined ||
        patch.styleLinkedPolicy !== undefined ||
        patch.ignoredFontKeys !== undefined
      ) {
        setPendingApply(false);
        setPlan(null);
        setApplyResult(null);
      }
      setSession((current) =>
        current ? { ...current, settings: { ...current.settings, ...patch } } : current,
      );
      send({ type: 'setSettings', settings: patch });
    },
    [send],
  );

  const toggleIgnored = useCallback(
    (key: FontKey, ignored: boolean) => {
      const current = session?.settings.ignoredFontKeys ?? [];
      const next = ignored
        ? [...new Set([...current, key])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        : current.filter((candidate) => candidate !== key);
      patchSettings({ ignoredFontKeys: next });
    },
    [session, patchSettings],
  );

  const scope: ScanScope = session?.settings.scope ?? 'selection';
  scopeRef.current = scope;
  scanRef.current = scan;

  const onScopeChange = (next: ScanScope): void => {
    patchSettings({ scope: next });
    if (scan && scan.scope !== next) setScan(null);
    setPendingApply(false);
    setPlan(null);
    setLastPlan(null);
    setApplyResult(null);
    setReportStatus(null);
  };

  const onRescan = (): void => {
    setError(null);
    setBusy(true);
    send({ type: 'scan', scope });
  };

  const onPlan = (
    mappings: Mapping[],
    segmentOverrides?: Record<string, SegmentOverride[]>,
    options: { applyAfterPlan?: boolean } = {},
  ): void => {
    setError(null);
    setBusy(true);
    setPendingApply(options.applyAfterPlan ?? false);
    setPlan(null);
    setApplyResult(null);
    setReportStatus(null);
    send({ type: 'plan', mode: 'pairwise', scope, mappings, segmentOverrides });
  };

  const onApply = (next: ReplacementPlan): void => {
    setError(null);
    setBusy(true);
    send({ type: 'apply', plan: next, confirm: true });
  };

  const onApplyStyles = (next: StyleUpdatePlan): void => {
    setError(null);
    setBusy(true);
    setStyleResult(null);
    send({ type: 'applyStyles', plan: next, confirm: true });
  };

  const onApplyVariables = (next: VariableUpdatePlan): void => {
    setError(null);
    setBusy(true);
    setVariableResult(null);
    send({ type: 'applyVariables', plan: next, confirm: true });
  };

  const openTab = (id: TabId): void => {
    setTab(id);
    if (id === 'variables') {
      setVariablesLoading(true);
      send({ type: 'listFontVariables' });
    }
  };

  const resetReplace = (): void => {
    setPendingApply(false);
    setPlan(null);
    setLastPlan(null);
    setApplyResult(null);
    setReportStatus(null);
  };

  const reportPlan = plan ?? lastPlan;
  const report = useMemo(
    () => (scan && reportPlan ? buildAuditReport(scan, reportPlan, new Date().toISOString()) : null),
    [scan, reportPlan],
  );
  const reportPreview = useMemo(() => (report ? renderAuditText(report) : ''), [report]);

  const copyReport = async (): Promise<void> => {
    if (!report) return;
    const copied = await copyTextToClipboard(renderAuditText(report));
    setReportStatus(
      copied ? 'Report copied to clipboard.' : 'Clipboard unavailable — copy the preview manually.',
    );
    if (!copied) {
      setError({
        code: 'internal',
        message: 'Could not write to the clipboard. Select the preview text and copy it manually.',
      });
    }
  };

  const exportCsv = (): void => {
    if (!report) return;
    pendingExportRef.current = 'csv';
    setReportStatus('Preparing CSV…');
    send({ type: 'exportAudit', report, format: 'csv' });
  };

  const tabs = useMemo<TabDef[]>(() => {
    const variableCount =
      variables?.collections.reduce((sum, collection) => sum + collection.variables.length, 0) ?? 0;
    return TABS.map((tab) => {
      if (tab.id === 'inventory' && scan) return { ...tab, badge: scan.groups.length };
      if (tab.id === 'styles' && session) return { ...tab, badge: session.styles.length };
      if (tab.id === 'variables' && variableCount > 0) return { ...tab, badge: variableCount };
      return tab;
    });
  }, [scan, session, variables]);

  const working = busy || variablesLoading;
  const workingLabel =
    tab === 'variables' && variablesLoading
      ? 'Loading font variables…'
      : scanProgress && scanProgress.phase !== 'done'
        ? `Scanning ${scanProgress.scanned}/${scanProgress.total} text nodes…`
        : 'Working on your document…';

  return (
    <main className={`app${working ? ' app--busy' : ''}`}>
      <div className="visuallyHidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <header className="app__header">
        <div className="app__brand">
          <span className="app__logo" aria-hidden="true">
            Aa
          </span>
          <div>
            <h1 className="app__title">Font Swap</h1>
            <p className="app__subtitle">Audit and consolidate fonts — no network access.</p>
          </div>
        </div>
        <span className="app__version">v{__APP_VERSION__}</span>
      </header>

      {error ? (
        <Banner kind="error" onDismiss={() => setError(null)}>
          {error.message}
          {error.code === 'not-implemented' ? ' Scheduled in a later phase.' : null}
        </Banner>
      ) : null}
      {notice ? (
        <Banner kind="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Banner>
      ) : null}

      <Tabs tabs={tabs} active={tab} onChange={(id) => openTab(id as TabId)} />

      {working ? (
        <div className="busyBar" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <span>{workingLabel}</span>
        </div>
      ) : null}

      <div
        className="app__body"
        id="tabpanel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        aria-busy={working}
      >
        {!session ? (
          <div className="loading" role="status">
            Reading document…
          </div>
        ) : null}

        {session && tab === 'inventory' ? (
          <>
            <StatusHeader
              info={session.info}
              scope={scope}
              scan={scan}
              busy={busy}
              ignoredFontKeys={session.settings.ignoredFontKeys}
              onScopeChange={onScopeChange}
              onRescan={onRescan}
            />
            <Panel
              title="Font inventory"
              hint="Every font in scope with usage counts, mixed nodes and missing fonts."
            >
              {scan ? (
                <InventoryTable
                  summary={scan}
                  showMixed={session.settings.showMixed}
                  ignoredFontKeys={session.settings.ignoredFontKeys}
                  runsByNode={runsByNode}
                  onLocate={(nodeId) => send({ type: 'locate', nodeId })}
                  onInspect={(nodeId) => send({ type: 'inspectNode', nodeId })}
                />
              ) : busy ? (
                <EmptyState
                  tone="busy"
                  icon="◌"
                  title="Scanning the document…"
                  description="Reading text nodes, available fonts and their usage."
                />
              ) : (
                <EmptyState
                  icon="⌕"
                  title="No inventory yet"
                  description="Pick a scope, then scan to list every font, its usage count and its risk signals."
                  action={
                    <button type="button" className="button button--primary" onClick={onRescan}>
                      Scan now
                    </button>
                  }
                />
              )}
            </Panel>
          </>
        ) : null}

        {session ? (
          <div hidden={tab !== 'replace'}>
            <Panel
              title="Replace fonts"
              hint="Map source fonts to a target, preview the plan, then apply in one undoable step."
            >
              <ReplacePanel
                fonts={session.fonts}
                scan={scan}
                plan={plan}
                result={applyResult}
                busy={busy}
                ignoredFontKeys={session.settings.ignoredFontKeys}
                onToggleIgnored={toggleIgnored}
                onScan={onRescan}
                onPlan={onPlan}
                onApply={onApply}
                pendingApply={pendingApply}
                onPendingApplyConsumed={() => setPendingApply(false)}
                onReset={resetReplace}
              />
            </Panel>
          </div>
        ) : null}

        {session && tab === 'styles' ? (
          <Panel
            title="Text styles"
            hint="Update local style definitions without breaking textStyleId links."
          >
            <StylesPanel
              styles={session.styles}
              fonts={session.fonts}
              scan={scan}
              busy={busy}
              ignoredFontKeys={session.settings.ignoredFontKeys}
              result={styleResult}
              onApply={onApplyStyles}
            />
          </Panel>
        ) : null}

        {session && tab === 'variables' ? (
          <Panel title="Font variables" hint="Modes × values for variables bound to text font fields.">
            <VariablesPanel
              snapshot={variables}
              busy={busy || variablesLoading}
              result={variableResult}
              onApply={onApplyVariables}
            />
          </Panel>
        ) : null}

        {session && tab === 'report' ? (
          <Panel title="Audit report" hint="Copy or export a record of every planned and applied change.">
            {report ? (
              <ReportPanel
                report={report}
                preview={reportPreview}
                status={reportStatus}
                busy={busy}
                onCopyText={() => {
                  void copyReport();
                }}
                onDownloadCsv={exportCsv}
              />
            ) : (
              <EmptyState
                icon="▤"
                title="No audit report yet"
                description="Run a scan, preview a plan in Replace, then come back here to copy or export the audit."
                action={
                  <button type="button" className="button button--primary" onClick={() => openTab('replace')}>
                    Open Replace
                  </button>
                }
              />
            )}
          </Panel>
        ) : null}

        {session && tab === 'settings' ? (
          <Panel title="Settings" hint="Defaults persist per user via figma.clientStorage.">
            <div className="settingsSection">
              <h4 className="settingsSection__title">Scanning</h4>
              <p className="settingsSection__hint">
                Scope controls what a scan reads. The choice is remembered per user.
              </p>
              <div className="settingsGrid">
                <label className="field">
                  <span className="field__label">Default scan scope</span>
                  <select
                    className="field__input"
                    value={session.settings.scope}
                    onChange={(event) => onScopeChange(event.target.value as ScanScope)}
                  >
                    <option value="selection">Selection</option>
                    <option value="page">Page</option>
                    <option value="file">File</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="settingsSection">
              <h4 className="settingsSection__title">Replacement rules</h4>
              <p className="settingsSection__hint">
                These policies decide which text nodes a replacement plan may touch.
              </p>
              <div className="settingsGrid">
                <label className="field">
                  <span className="field__label">Component instances</span>
                  <select
                    className="field__input"
                    value={session.settings.instancePolicy}
                    onChange={(event) =>
                      patchSettings({
                        instancePolicy: event.target.value as PluginSettings['instancePolicy'],
                      })
                    }
                  >
                    <option value="skip">Skip instance text</option>
                    <option value="overrides-only">Only existing font overrides</option>
                    <option value="push-to-main">Main component text only</option>
                    <option value="all">Include all instance text</option>
                  </select>
                </label>

                <label className="field">
                  <span className="field__label">Style-linked text</span>
                  <select
                    className="field__input"
                    value={session.settings.styleLinkedPolicy}
                    onChange={(event) =>
                      patchSettings({
                        styleLinkedPolicy: event.target.value as PluginSettings['styleLinkedPolicy'],
                      })
                    }
                  >
                    <option value="skip">Skip (recommended)</option>
                    <option value="replace">Replace (creates overrides)</option>
                  </select>
                </label>
              </div>

              <label className="field field--inline">
                <input
                  type="checkbox"
                  checked={session.settings.showMixed}
                  onChange={(event) => patchSettings({ showMixed: event.target.checked })}
                />
                <span className="field__label">Show mixed-font nodes in inventory</span>
              </label>

              <p className="settingsHint">
                Style-linked text is skipped by default; the Styles tab updates local definitions. Instance
                policies: “skip” leaves instance text alone, “only existing font overrides” edits direct font
                overrides, “main component text only” pushes to masters, and “all” includes inherited instance
                text.
              </p>
            </div>

            <div className="settingsSection">
              <h4 className="settingsSection__title">File at a glance</h4>
              <dl className="meta">
                <dt>Available fonts</dt>
                <dd>{session.fonts.length}</dd>
                <dt>Text styles</dt>
                <dd>{session.styles.length}</dd>
                <dt>Ignored fonts</dt>
                <dd>{session.settings.ignoredFontKeys.length}</dd>
                <dt>Document</dt>
                <dd>{session.info.documentName}</dd>
              </dl>
            </div>
          </Panel>
        ) : null}
      </div>

      <footer className="app__footer">
        Read-only until you press Apply. Every write is grouped into a single undo step.
      </footer>
    </main>
  );
}
