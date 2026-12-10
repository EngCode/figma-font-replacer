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
import { Banner, Panel } from './components/Panel';
import { EmptyState } from './components/EmptyState';
import { FontsPanel } from './components/FontsPanel';
import { ReportPanel } from './components/ReportPanel';
import { StylesPanel } from './components/StylesPanel';
import { ResizeHandle } from './components/ResizeHandle';
import { copyTextToClipboard, downloadTextFile } from './clipboard';
import { buildAuditReport, renderAuditText } from '../shared/report';
import { applyTheme } from './theme';
import appIcon from '../../assets/icon.png';

interface Session {
  info: DocumentInfo;
  fonts: FontRef[];
  styles: TextStyleInfo[];
  settings: PluginSettings;
}

type TabId = 'fonts' | 'styles' | 'report' | 'settings';

const TABS: TabDef[] = [
  { id: 'fonts', label: 'Fonts' },
  { id: 'styles', label: 'Styles' },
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
  const [tab, setTab] = useState<TabId>('fonts');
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
          setVariablesLoading(true);
          transport.send({ type: 'listFontVariables' });
          // One screen, one step: scan the current scope as soon as the panel opens.
          if (response.settings.scope !== 'selection' || response.info.selectionCount > 0) {
            scopeRef.current = response.settings.scope;
            setBusy(true);
            transport.send({ type: 'scan', scope: response.settings.scope });
          }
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
          if (response.summary.changed > 0 || response.summary.failed > 0) {
            // The inventory and plan describe the pre-apply document. Refresh it
            // so a second Apply cannot silently rewrite nodes that already changed,
            // and so failed "node changed" entries are re-read from the document.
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

  const requestResize = useCallback(
    (width: number, height: number, final: boolean) => {
      send({ type: 'resize', width, height, final });
      // The browser harness frame listens for this and resizes its iframe; Figma
      // ignores the custom message and uses figma.ui.resize instead.
      if (window.parent !== window) {
        window.parent.postMessage({ type: 'font-swap:resize', width, height }, '*');
      }
    },
    [send],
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

  const setIgnored = useCallback(
    (keys: FontKey[], ignored: boolean) => {
      const current = session?.settings.ignoredFontKeys ?? [];
      const next = ignored
        ? [...new Set([...current, ...keys])].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        : current.filter((candidate) => !keys.includes(candidate));
      patchSettings({ ignoredFontKeys: next });
    },
    [session, patchSettings],
  );

  const scope: ScanScope = session?.settings.scope ?? 'selection';
  scopeRef.current = scope;
  scanRef.current = scan;

  const themeMode = session?.settings.theme ?? 'auto';
  const hasSession = session !== null;

  useEffect(() => {
    if (!hasSession) return;
    applyTheme(themeMode);
    if (themeMode !== 'auto') return;
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = (): void => {
      applyTheme('auto');
    };
    media?.addEventListener?.('change', onChange);
    // Figma updates its injected --figma-color-* variables when the app theme
    // changes; a head observer keeps "Auto" in sync without a plugin event.
    const observer = new MutationObserver(onChange);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      media?.removeEventListener?.('change', onChange);
      observer.disconnect();
    };
  }, [themeMode, hasSession]);

  const onScopeChange = (next: ScanScope): void => {
    patchSettings({ scope: next });
    setPendingApply(false);
    setPlan(null);
    setLastPlan(null);
    setApplyResult(null);
    setReportStatus(null);
    // Switching scope is a request to look at that scope: scan it immediately.
    setScan(null);
    setError(null);
    setBusy(true);
    send({ type: 'scan', scope: next });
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

  const tabs: TabDef[] = TABS;

  const working = busy;
  const workingLabel =
    scanProgress && scanProgress.phase !== 'done'
      ? `Scanning ${scanProgress.scanned}/${scanProgress.total} text nodes…`
      : 'Working on your document…';

  return (
    <main className={`app${working ? ' app--busy' : ''}`}>
      <div className="visuallyHidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <header className="appHeader">
        <div className="appHeader__brand">
          <img className="appHeader__icon" src={appIcon} alt="" />
          <div>
            <h1 className="appHeader__title">Font Swap</h1>
            <p className="appHeader__subtitle">Replace fonts across your design</p>
          </div>
        </div>
        <div className="appHeader__meta">
          <span
            className="appHeader__status"
            title="Scans and writes stay in this file. No network access."
          >
            <span
              className={`appHeader__dot${working ? ' appHeader__dot--busy' : ''}`}
              aria-hidden="true"
            />
            {working ? 'Scanning…' : 'Local scan'}
          </span>
          <span className="appHeader__version">v{__APP_VERSION__}</span>
          <button
            type="button"
            className="appHeader__close"
            aria-label="Close Font Swap"
            title="Close"
            onClick={() => send({ type: 'close' })}
          >
            ×
          </button>
        </div>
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

        {session ? (
          <div hidden={tab !== 'fonts'}>
            <FontsPanel
              info={session.info}
              fonts={session.fonts}
              scope={scope}
              scan={scan}
              plan={plan}
              result={applyResult}
              busy={busy}
              progress={scanProgress}
              showMixed={session.settings.showMixed}
              ignoredFontKeys={session.settings.ignoredFontKeys}
              variables={variables}
              variablesLoading={variablesLoading}
              variableResult={variableResult}
              runsByNode={runsByNode}
              onScopeChange={onScopeChange}
              onScan={onRescan}
              onSetIgnored={setIgnored}
              onApplyVariables={onApplyVariables}
              onPlan={onPlan}
              onApply={onApply}
              pendingApply={pendingApply}
              onPendingApplyConsumed={() => setPendingApply(false)}
              onReset={resetReplace}
              onLocate={(nodeId) => send({ type: 'locate', nodeId })}
              onInspect={(nodeId) => send({ type: 'inspectNode', nodeId })}
            />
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
                description="Scan and assign targets on the Fonts tab, then come back here to copy or export the audit."
                action={
                  <button type="button" className="button button--primary" onClick={() => openTab('fonts')}>
                    Open Fonts
                  </button>
                }
              />
            )}
          </Panel>
        ) : null}

        {session && tab === 'settings' ? (
          <Panel title="Settings" hint="Defaults persist per user via figma.clientStorage.">
            <div className="settingsSection">
              <h4 className="settingsSection__title">Appearance</h4>
              <p className="settingsSection__hint">
                Match Figma (or your OS in the browser), or lock Font Swap to light or dark.
              </p>
              <div className="segmented themeSwitch" role="group" aria-label="Theme">
                {(
                  [
                    { value: 'auto', label: 'Auto' },
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`segmented__item${
                      session.settings.theme === option.value ? ' segmented__item--active' : ''
                    }`}
                    aria-pressed={session.settings.theme === option.value}
                    onClick={() => patchSettings({ theme: option.value })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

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
                <span className="field__label">Show mixed-font signals and runs</span>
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

      <ResizeHandle onResize={requestResize} />
    </main>
  );
}
