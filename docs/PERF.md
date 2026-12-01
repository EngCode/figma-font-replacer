# Performance budgets (P11-T1)

Reference run: **2026-12-02** on Windows 10 Pro, Node 24.19.0, pnpm 12.15.0, against
`FakeGateway` (in-memory, no Figma sandbox or network). Real Figma reads are slower; use
these numbers as regression budgets, not absolute promises.

## Run

```bash
pnpm bench
```

The benchmark uses `vitest.bench.config.ts`, so it does not run as part of `pnpm test`.
Fixtures are generated in `tests/perf.bench.ts`:

- 1,000 and 5,000 single-font text nodes on one page.
- Page-scope scan with the default chunk size of 200.
- Pairwise plan `Inter Regular → Poppins Bold`.
- Apply the 5,000-node plan through `FakeGateway`.

## Budgets

| Phase                | Fixture | Budget   | Reference | Result |
| -------------------- | ------- | -------- | --------- | ------ |
| Scan                 | 1k      | 500 ms   | 85 ms     | ✅     |
| Scan                 | 5k      | 3,000 ms | 979 ms    | ✅     |
| Plan                 | 1k      | 250 ms   | 3 ms      | ✅     |
| Plan                 | 5k      | 250 ms   | 7 ms      | ✅     |
| Apply (5k, one undo) | 5k      | 4,000 ms | 1,116 ms  | ✅     |
| Heap delta (scan)    | 5k      | 100 MB   | 4.3 MB*   | ✅     |

\* Heap numbers fluctuate with GC; the 1k run reported 14.6 MB. Treat the 100 MB
budget as a ceiling, not a precise measurement.

## What the benchmark asserts

- Progress `scanned` is monotonic and ends at `phase: 'done'` with `scanned = total`.
- A 5,000-node scan keeps the same cancellation contract: two chunks, then cancel leaves
  partial results and `cancelled: true`.
- Apply writes exactly 5,000 nodes and commits exactly one undo step.
- Scan/plan/apply stay inside the budgets above.

## Hardening already in place

- Chunked scans (200 nodes per chunk) yield to the event loop between chunks.
- Cancellation is checked before every chunk; partial results are returned.
- Planning is pure and synchronous over the captured snapshots.
- Apply preloads all targets before writing and revalidates each node.

## Known measurement caveats

- The fake gateway deep-copies the synthetic tree, so setup time is excluded from the
  phase timings but included in overall benchmark runtime.
- `scannedTextNodes` currently counts refs rather than successful reads; see `FSW-254`.
- The benchmark does not measure Figma sandbox latency, real font loading or undo.
  Those remain covered by the manual desktop QA pass.
