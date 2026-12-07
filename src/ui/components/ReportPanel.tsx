import type { AuditReport } from '../../shared/contracts';
import { targetLabel } from '../../shared/target';

export interface ReportPanelProps {
  report: AuditReport;
  preview: string;
  status: string | null;
  busy: boolean;
  onCopyText: () => void;
  onDownloadCsv: () => void;
}

export function ReportPanel({
  report,
  preview,
  status,
  busy,
  onCopyText,
  onDownloadCsv,
}: ReportPanelProps): JSX.Element {
  return (
    <div className="report">
      <dl className="report__meta">
        <div>
          <dt>Document</dt>
          <dd>{report.documentName}</dd>
        </div>
        <div>
          <dt>Page</dt>
          <dd>{report.pageName}</dd>
        </div>
        <div>
          <dt>Scope</dt>
          <dd>{report.scope}</dd>
        </div>
        <div>
          <dt>Planned changes</dt>
          <dd>
            {report.totals.replace} replace · {report.totals.skip} skip · {report.mixedNodeCount} mixed
          </dd>
        </div>
      </dl>

      {report.mappings.length > 0 ? (
        <div>
          <h4 className="report__title">Mappings</h4>
          <ul className="report__mappings">
            {report.mappings.map((mapping) => (
              <li key={mapping.fromKey}>
                <span className="report__from">{mapping.fromKey}</span>
                <span aria-hidden="true"> → </span>
                <span>{targetLabel(mapping.to)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <pre className="report__preview" aria-label="Report preview">
        {preview}
      </pre>

      <div className="report__actions">
        <button type="button" className="button button--primary" onClick={onCopyText} disabled={busy}>
          Copy text
        </button>
        <button type="button" className="button" onClick={onDownloadCsv} disabled={busy}>
          Download CSV
        </button>
        <span className="report__status" role="status">
          {status ?? 'RFC 4180 CSV · no document writes'}
        </span>
      </div>
    </div>
  );
}
