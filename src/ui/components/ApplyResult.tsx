import type { ApplySummary } from '../../shared/contracts';

export interface ApplyResultProps {
  result: ApplySummary;
  groups: Array<{ label: string; count: number }>;
  busy: boolean;
  onScan: () => void;
}

export function ApplyResult({ result, groups, busy, onScan }: ApplyResultProps): JSX.Element {
  return (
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
      {groups.length > 0 ? (
        <ul className="result__groups" aria-label="Results by scope">
          {groups.map((group) => (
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
  );
}
