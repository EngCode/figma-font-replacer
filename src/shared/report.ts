import type { AuditReport, Mapping, ReplacementPlan, ReplacementPlanEntry, ScanSummary } from './contracts';
import { fontLabel } from './fontKey';
import { describeSkipReason } from './planner';
import { targetLabel } from './target';

/**
 * Pure audit-report pipeline (P5-T2).
 *
 * Builders and renderers are deterministic: `generatedAt` is carried for
 * provenance but never rendered, so the same scan and plan always produce
 * byte-identical output.
 */

/** Composes an audit report from the scan the user reviewed and the plan they previewed. */
export function buildAuditReport(scan: ScanSummary, plan: ReplacementPlan, generatedAt: string): AuditReport {
  return {
    scope: plan.scope,
    documentName: scan.documentName,
    pageName: scan.pageName,
    mode: plan.mode,
    mappings: plan.mappings,
    totals: plan.totals,
    entries: plan.entries,
    missingFontKeys: scan.missingFontKeys,
    mixedNodeCount: scan.mixedNodeCount,
    generatedAt,
  };
}

function sortedEntries(entries: ReplacementPlanEntry[]): ReplacementPlanEntry[] {
  return [...entries].sort((a, b) => (a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0));
}

function sortedMappings(mappings: Mapping[]): Mapping[] {
  return [...mappings].sort((a, b) => (a.fromKey < b.fromKey ? -1 : a.fromKey > b.fromKey ? 1 : 0));
}

function rangeLabel(entry: ReplacementPlanEntry): string {
  return entry.ranges.map((range) => `${range.start}-${range.end}`).join('; ');
}

/** Human-readable audit used by the Report tab and the copy button. */
export function renderAuditText(report: AuditReport): string {
  const lines: string[] = [
    'Font Swap audit',
    `Document: ${report.documentName}`,
    `Page: ${report.pageName}`,
    `Scope: ${report.scope}`,
    `Mode: ${report.mode}`,
    `Totals: ${report.totals.replace} replace, ${report.totals.skip} skip, ${report.totals.total} total`,
    '',
    'Mappings',
  ];

  const mappings = sortedMappings(report.mappings);
  if (mappings.length === 0) lines.push('- none');
  for (const mapping of mappings) lines.push(`- ${mapping.fromKey} -> ${targetLabel(mapping.to)}`);

  lines.push('', 'Entries');
  const entries = sortedEntries(report.entries);
  if (entries.length === 0) lines.push('- none');
  for (const entry of entries) {
    const from = entry.from.map(fontLabel).join(', ') || 'none';
    if (entry.action === 'replace') {
      lines.push(
        `- replace ${entry.nodeName} (${entry.nodeId}): ${from} -> ${entry.to ? targetLabel(entry.to) : 'none'}`,
      );
    } else {
      lines.push(`- skip ${entry.nodeName} (${entry.nodeId}): ${from} [${describeSkipReason(entry.reason)}]`);
    }
  }

  if (report.missingFontKeys.length > 0) {
    lines.push('', 'Missing fonts');
    for (const key of [...report.missingFontKeys].sort()) lines.push(`- ${key}`);
  }

  lines.push('', `Mixed-font nodes: ${report.mixedNodeCount}`);
  return `${lines.join('\n')}\n`;
}

/** RFC 4180 field: quote when the value contains a comma, quote or line break. */
function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

const CSV_COLUMNS = ['action', 'reason', 'nodeId', 'nodeName', 'from', 'to', 'wholeNode', 'ranges'] as const;

/** One row per plan entry, CRLF-terminated, with RFC 4180 escaping. */
export function renderAuditCsv(report: AuditReport): string {
  const rows: string[][] = [CSV_COLUMNS.map((column) => column)];
  for (const entry of sortedEntries(report.entries)) {
    rows.push([
      entry.action,
      entry.reason ?? '',
      entry.nodeId,
      entry.nodeName,
      entry.from.map(fontLabel).join(', '),
      entry.to ? targetLabel(entry.to) : '',
      entry.wholeNode ? 'yes' : 'no',
      rangeLabel(entry),
    ]);
  }
  return `${rows.map((row) => row.map(csvField).join(',')).join('\r\n')}\r\n`;
}

/** Stable download name; contains no document text so it is safe on every OS. */
export function auditFilename(report: AuditReport, format: 'csv' | 'text'): string {
  return `font-swap-audit-${report.scope}.${format === 'csv' ? 'csv' : 'txt'}`;
}
