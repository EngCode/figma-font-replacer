import { describe, expect, it } from 'vitest';
import type { FontRef, ScanProgress } from '../src/shared/contracts';
import { makeFontKey } from '../src/shared/fontKey';
import { buildPlan } from '../src/shared/planner';
import { FakeGateway, type FakeNodeSpec } from '../src/plugin/gateway/fakeGateway';
import { applyPlan } from '../src/plugin/services/apply';
import { scanFonts } from '../src/plugin/services/inventory';

const INTER: FontRef = { family: 'Inter', style: 'Regular' };
const POPPINS: FontRef = { family: 'Poppins', style: 'Bold' };
const FONTS: FontRef[] = [INTER, POPPINS];

function syntheticTree(count: number): FakeNodeSpec {
  return {
    id: 'page',
    name: 'Perf page',
    type: 'PAGE',
    children: [
      {
        id: 'frame',
        name: 'Perf frame',
        type: 'FRAME',
        children: Array.from({ length: count }, (_, index) => ({
          id: `text-${index}`,
          name: `Text ${index}`,
          type: 'TEXT' as const,
          text: { characters: 'Hello performance', fonts: [INTER] },
        })),
      },
    ],
  };
}

function gateway(count: number): FakeGateway {
  return new FakeGateway({
    tree: syntheticTree(count),
    availableFonts: FONTS,
    documentName: 'Perf file',
    pageName: 'Perf page',
    pageId: 'perf-page',
  });
}

async function timed<T>(work: () => Promise<T> | T): Promise<{ result: T; ms: number }> {
  const started = performance.now();
  const result = await work();
  return { result, ms: performance.now() - started };
}

function heapMb(): number {
  return Math.round((process.memoryUsage().heapUsed / 1024 / 1024) * 10) / 10;
}

describe('performance budgets', () => {
  it('scans and plans 1k and 5k text nodes within budget', async () => {
    const rows: Array<Record<string, string | number | boolean>> = [];

    for (const count of [1000, 5000]) {
      const gw = gateway(count);
      const progress: ScanProgress[] = [];
      const scanStartHeap = heapMb();
      const scanned = await timed(() =>
        scanFonts(gw, {
          scope: 'page',
          onProgress: (entry) => progress.push(entry),
        }),
      );

      for (let index = 1; index < progress.length; index += 1) {
        expect(progress[index]!.scanned).toBeGreaterThanOrEqual(progress[index - 1]!.scanned);
      }
      expect(scanned.result.scannedTextNodes).toBe(count);
      expect(scanned.result.cancelled).toBe(false);
      expect(progress.at(-1)).toMatchObject({ phase: 'done', scanned: count, total: count });

      const planned = await timed(() =>
        buildPlan({
          mode: 'pairwise',
          scope: 'page',
          nodes: scanned.result.nodes,
          mappings: [{ fromKey: makeFontKey(INTER), to: POPPINS }],
          availableFonts: FONTS,
        }),
      );

      expect(planned.result.totals).toEqual({ total: count, replace: count, skip: 0 });
      expect(scanned.ms).toBeLessThan(5000);
      expect(planned.ms).toBeLessThan(1000);

      rows.push({
        nodes: count,
        scanMs: Math.round(scanned.ms),
        planMs: Math.round(planned.ms),
        heapMb: Math.round((heapMb() - scanStartHeap) * 10) / 10,
      });
    }

    // eslint-disable-next-line no-console
    console.table(rows);
  }, 30000);

  it('applies a 5k-node plan within budget and keeps one undo step', async () => {
    const count = 5000;
    const gw = gateway(count);
    const scan = await scanFonts(gw, { scope: 'page' });
    const plan = buildPlan({
      mode: 'pairwise',
      scope: 'page',
      nodes: scan.nodes,
      mappings: [{ fromKey: makeFontKey(INTER), to: POPPINS }],
      availableFonts: FONTS,
    });

    const applied = await timed(() => applyPlan(gw, plan));
    const timing = {
      nodes: count,
      applyMs: Math.round(applied.ms),
      writes: gw.writes.length,
      undoSteps: gw.undoLabels.length,
    };
    // eslint-disable-next-line no-console
    console.table([timing]);

    expect(applied.result).toMatchObject({ changed: count, failed: 0, skipped: 0 });
    expect(gw.writes).toHaveLength(count);
    expect(gw.undoLabels).toHaveLength(1);
    expect(applied.ms).toBeLessThan(5000);
  }, 30000);

  it('keeps a 5k scan cancellable and monotonic', async () => {
    const gw = gateway(5000);
    const progress: ScanProgress[] = [];
    let chunks = 0;
    const summary = await scanFonts(gw, {
      scope: 'page',
      onProgress: (entry) => {
        progress.push(entry);
        if (entry.phase === 'reading') chunks += 1;
      },
      shouldCancel: () => chunks >= 2,
    });

    expect(summary.cancelled).toBe(true);
    expect(summary.nodes.length).toBeLessThan(5000);
    for (let index = 1; index < progress.length; index += 1) {
      expect(progress[index]!.scanned).toBeGreaterThanOrEqual(progress[index - 1]!.scanned);
    }
  }, 30000);
});
