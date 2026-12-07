import { describe, expect, it } from 'vitest';
import type { AuditReport, ReplacementPlan, ScanSummary } from '../src/shared/contracts';
import { auditFilename, buildAuditReport, renderAuditCsv, renderAuditText } from '../src/shared/report';
import { FAMILY_ONLY_TARGET } from './helpers';

const report: AuditReport = {
  scope: 'page',
  documentName: 'Design "System", v2',
  pageName: 'Page 1',
  mode: 'pairwise',
  mappings: [{ fromKey: 'inter::regular', to: { family: 'Poppins', style: 'Bold' } }],
  totals: { total: 2, replace: 1, skip: 1 },
  entries: [
    {
      nodeId: 'n2',
      nodeName: 'Comma, quote " and\nline — café',
      from: [{ family: 'Inter', style: 'Regular' }],
      to: { family: 'Poppins', style: 'Bold' },
      action: 'replace',
      wholeNode: true,
      ranges: [{ start: 0, end: 5 }],
    },
    {
      nodeId: 'n1',
      nodeName: 'Locked',
      from: [{ family: 'Inter', style: 'Regular' }],
      to: null,
      action: 'skip',
      reason: 'locked',
      wholeNode: false,
      ranges: [],
    },
  ],
  missingFontKeys: ['missing-sans::regular'],
  mixedNodeCount: 1,
  generatedAt: '2026-12-01T00:00:00.000Z',
};

describe('renderAuditCsv', () => {
  it('escapes commas, quotes, newlines and unicode per RFC 4180', () => {
    expect(renderAuditCsv(report)).toMatchSnapshot();
  });

  it('is deterministic and excludes generatedAt', () => {
    const later = { ...report, generatedAt: '2031-06-15T12:00:00.000Z' };
    expect(renderAuditCsv(later)).toBe(renderAuditCsv(report));
    expect(renderAuditCsv(report)).not.toContain('2026-12-01');
  });
});

describe('renderAuditText', () => {
  it('summarises mappings, entries and missing fonts without generatedAt', () => {
    const text = renderAuditText(report);

    expect(text).toContain('Font Swap audit');
    expect(text).toContain('Document: Design "System", v2');
    expect(text).toContain('Totals: 1 replace, 1 skip, 2 total');
    expect(text).toContain('- inter::regular -> Poppins Bold');
    expect(text).toContain('replace Comma, quote " and');
    expect(text).toContain('skip Locked (n1)');
    expect(text).toContain('Locked in Figma');
    expect(text).toContain('Missing fonts');
    expect(text).toContain('Mixed-font nodes: 1');
    expect(text).not.toContain('2026-12-01');
  });

  it('renders variable targets in text and CSV reports', () => {
    const variableReport: AuditReport = {
      ...report,
      mappings: [{ fromKey: 'inter::regular', to: FAMILY_ONLY_TARGET }],
      entries: [
        {
          nodeId: 'n3',
          nodeName: 'Themed',
          from: [{ family: 'Inter', style: 'Regular' }],
          to: FAMILY_ONLY_TARGET,
          action: 'replace',
          wholeNode: true,
          ranges: [{ start: 0, end: 5 }],
        },
      ],
      totals: { total: 1, replace: 1, skip: 0 },
    };

    const text = renderAuditText(variableReport);
    expect(text).toContain('Variables (family “font/family”)');
    const csv = renderAuditCsv(variableReport);
    expect(csv).toContain('Variables (family “font/family”)');
  });

  it('is deterministic regardless of entry and mapping order', () => {
    const shuffled: AuditReport = {
      ...report,
      mappings: [...report.mappings].reverse(),
      entries: [...report.entries].reverse(),
      missingFontKeys: [...report.missingFontKeys].reverse(),
      generatedAt: '2031-06-15T12:00:00.000Z',
    };
    expect(renderAuditText(shuffled)).toBe(renderAuditText(report));
    expect(renderAuditCsv(shuffled)).toBe(renderAuditCsv(report));
  });
});

describe('buildAuditReport', () => {
  it('copies scan metadata and plan entries', () => {
    const scan: ScanSummary = {
      scope: 'page',
      documentName: 'Doc',
      pageName: 'Page 1',
      selectionCount: 0,
      scannedTextNodes: 1,
      availableFonts: [{ family: 'Inter', style: 'Regular' }],
      groups: [],
      nodes: [],
      missingFontKeys: ['missing-sans::regular'],
      mixedNodeCount: 2,
      cancelled: false,
      durationMs: 10,
    };
    const plan: ReplacementPlan = {
      mode: 'pairwise',
      scope: 'page',
      entries: [],
      totals: { total: 0, replace: 0, skip: 0 },
      mappings: [],
      generatedAt: 1,
    };

    expect(buildAuditReport(scan, plan, '2026-12-01T00:00:00.000Z')).toEqual({
      scope: 'page',
      documentName: 'Doc',
      pageName: 'Page 1',
      mode: 'pairwise',
      mappings: [],
      totals: { total: 0, replace: 0, skip: 0 },
      entries: [],
      missingFontKeys: ['missing-sans::regular'],
      mixedNodeCount: 2,
      generatedAt: '2026-12-01T00:00:00.000Z',
    });
  });
});

describe('auditFilename', () => {
  it('uses a stable filename per scope and format', () => {
    expect(auditFilename(report, 'csv')).toBe('font-swap-audit-page.csv');
    expect(auditFilename({ ...report, scope: 'file' }, 'text')).toBe('font-swap-audit-file.txt');
  });
});
