import { Fragment, useMemo, useState } from 'react';
import type { FontKey, ScanSummary, TextRun } from '../../shared/contracts';
import { fontLabel } from '../../shared/fontKey';
import { EmptyState } from './EmptyState';

export interface InventoryTableProps {
  summary: ScanSummary;
  showMixed: boolean;
  ignoredFontKeys: FontKey[];
  runsByNode: Record<string, TextRun[]>;
  onLocate: (nodeId: string) => void;
  onInspect: (nodeId: string) => void;
}

type SortMode = 'count' | 'name';

export function InventoryTable({
  summary,
  showMixed,
  ignoredFontKeys,
  runsByNode,
  onLocate,
  onInspect,
}: InventoryTableProps): JSX.Element {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('count');
  const [expanded, setExpanded] = useState<string | null>(null);
  const ignored = useMemo(() => new Set(ignoredFontKeys), [ignoredFontKeys]);

  const nodeNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const node of summary.nodes) map.set(node.nodeId, node.name);
    return map;
  }, [summary.nodes]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = summary.groups.filter((group) => {
      if (!showMixed && group.mixedNodeIds.length === group.count) return false;
      if (!needle) return true;
      return `${group.font.family} ${group.font.style}`.toLowerCase().includes(needle);
    });
    return [...filtered].sort((a, b) => {
      if (sort === 'name') {
        return `${a.font.family} ${a.font.style}`.localeCompare(`${b.font.family} ${b.font.style}`);
      }
      return b.count - a.count;
    });
  }, [summary.groups, query, sort, showMixed]);

  const missingGroups = summary.groups.filter((group) => group.missing && !ignored.has(group.key));
  const missingNodeCount = new Set(missingGroups.flatMap((group) => group.nodeIds)).size;

  return (
    <div className="inventory">
      <div className="toolbar">
        <input
          className="toolbar__search"
          type="search"
          placeholder="Filter by family or style…"
          aria-label="Filter fonts"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="toolbar__meta">
          {summary.scannedTextNodes} text nodes · {summary.groups.length} fonts · {summary.durationMs} ms
          {summary.cancelled ? ' · scan cancelled' : ''}
        </span>
        <button
          type="button"
          className="button"
          onClick={() => setSort((current) => (current === 'count' ? 'name' : 'count'))}
        >
          Sort: {sort === 'count' ? 'usage' : 'name'}
        </button>
      </div>

      {missingGroups.length > 0 ? (
        <p className="inventory__note inventory__note--danger">
          {missingGroups.length} font{missingGroups.length === 1 ? '' : 's'} unavailable in this file affect{' '}
          {missingNodeCount} text node{missingNodeCount === 1 ? '' : 's'}. They are reported, not replaced
          yet.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon="⌕"
          title={summary.scannedTextNodes === 0 ? 'No text nodes in scope' : 'No fonts match this filter'}
          description={
            summary.scannedTextNodes === 0
              ? 'Select something on the canvas or switch the scan scope.'
              : 'Try a different family or style, or clear the filter.'
          }
          action={
            summary.scannedTextNodes > 0 ? (
              <button type="button" className="button button--sm" onClick={() => setQuery('')}>
                Clear filter
              </button>
            ) : null
          }
        />
      ) : (
        <div className="tableWrap">
          <table className="table table--inventory">
            <thead>
              <tr>
                <th scope="col">Font</th>
                <th scope="col" className="table__num">
                  Nodes
                </th>
                <th scope="col">Signals</th>
                <th scope="col" className="table__actions">
                  <span className="visuallyHidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((group) => {
                const firstNode = group.nodeIds.at(0);
                const isExpanded = expanded === group.key;
                return (
                  <Fragment key={group.key}>
                    <tr className={group.missing ? 'table__row--missing' : undefined}>
                      <td>
                        <span className="fontName">{group.font.family}</span>
                        <span className="fontStyle">{group.font.style}</span>
                      </td>
                      <td className="table__num" data-label="Nodes">
                        {group.count}
                      </td>
                      <td data-label="Signals">
                        <span className="badges">
                          {group.missing && !ignored.has(group.key) ? (
                            <span className="chip chip--danger">missing</span>
                          ) : null}
                          {ignored.has(group.key) ? (
                            <span className="chip" title="Ignored in Settings">
                              ignored
                            </span>
                          ) : null}
                          {group.mixedNodeIds.length > 0 ? (
                            <button
                              type="button"
                              className="chip chip--warn chip--button"
                              aria-expanded={isExpanded}
                              aria-label={`Show mixed runs for ${fontLabel(group.font)} (${group.mixedNodeIds.length} nodes)`}
                              title={`${group.mixedNodeIds.length} mixed nodes — show runs`}
                              onClick={() => setExpanded(isExpanded ? null : group.key)}
                            >
                              mixed ×{group.mixedNodeIds.length}
                            </button>
                          ) : null}
                          {group.styleLinkedNodeIds.length > 0 ? (
                            <span className="chip" title="Linked to a text style">
                              style ×{group.styleLinkedNodeIds.length}
                            </span>
                          ) : null}
                          {group.instanceNodeIds.length > 0 ? (
                            <span className="chip" title="Inside component instances">
                              instance ×{group.instanceNodeIds.length}
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="table__actions" data-label="Actions">
                        {firstNode ? (
                          <button
                            type="button"
                            className="linkButton"
                            aria-label={`Locate ${fontLabel(group.font)}`}
                            onClick={() => onLocate(firstNode)}
                          >
                            Locate
                          </button>
                        ) : null}
                      </td>
                    </tr>

                    {isExpanded ? (
                      <tr className="inventory__detail">
                        <td colSpan={4}>
                          <ul className="runs">
                            {group.mixedNodeIds.map((nodeId) => {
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
    </div>
  );
}
