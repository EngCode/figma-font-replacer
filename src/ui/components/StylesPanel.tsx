import { useMemo, useState } from 'react';
import type {
  FontKey,
  FontRef,
  Mapping,
  ScanSummary,
  StyleApplySummary,
  StyleSkipReason,
  StyleUpdatePlan,
  TextStyleInfo,
} from '../../shared/contracts';
import { fontLabel, makeFontKey } from '../../shared/fontKey';
import { planStyleUpdates } from '../../shared/stylePlanner';
import { EmptyState } from './EmptyState';
import { FontPicker } from './FontPicker';

export interface StylesPanelProps {
  styles: TextStyleInfo[];
  fonts: FontRef[];
  scan: ScanSummary | null;
  busy: boolean;
  ignoredFontKeys: FontKey[];
  result: StyleApplySummary | null;
  onApply: (plan: StyleUpdatePlan) => void;
}

const SKIP_LABELS: Record<StyleSkipReason, string> = {
  remote: 'remote or library',
  'missing-font': 'missing font',
  'no-mapping': 'no target',
  'already-target': 'already target',
  'missing-target-font': 'target unavailable',
  ignored: 'ignored',
};

export function StylesPanel({
  styles,
  fonts,
  scan,
  busy,
  ignoredFontKeys,
  result,
  onApply,
}: StylesPanelProps): JSX.Element {
  const [query, setQuery] = useState('');
  const [targets, setTargets] = useState<Record<FontKey, FontKey>>({});

  const fontByKey = useMemo(() => new Map(fonts.map((font) => [makeFontKey(font), font])), [fonts]);

  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of scan?.nodes ?? []) {
      if (!node.textStyleId) continue;
      counts.set(node.textStyleId, (counts.get(node.textStyleId) ?? 0) + 1);
    }
    return counts;
  }, [scan]);

  const mappings = useMemo<Mapping[]>(() => {
    const out: Mapping[] = [];
    for (const [fromKey, targetKey] of Object.entries(targets)) {
      const target = fontByKey.get(targetKey);
      if (target) out.push({ fromKey, to: target });
    }
    return out;
  }, [targets, fontByKey]);

  const plan = useMemo(
    () =>
      planStyleUpdates({
        styles,
        mappings,
        availableFonts: fonts,
        ignoredFontKeys,
      }),
    [styles, mappings, fonts, ignoredFontKeys],
  );

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return styles;
    return styles.filter((style) => {
      const label = style.font ? fontLabel(style.font) : 'missing font';
      return `${style.name} ${label}`.toLowerCase().includes(needle);
    });
  }, [styles, query]);

  if (styles.length === 0) {
    return (
      <EmptyState
        icon="¶"
        title="No text styles in this file."
        description="Create a text style in Figma to update its font definition without breaking style links."
      />
    );
  }

  const skipCounts = new Map<StyleSkipReason, number>();
  for (const skip of plan.skipped) skipCounts.set(skip.reason, (skipCounts.get(skip.reason) ?? 0) + 1);

  return (
    <div className="stylesPanel">
      <div className="toolbar">
        <input
          className="toolbar__search"
          type="search"
          placeholder="Filter by style or font…"
          aria-label="Filter styles"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="toolbar__meta">
          {styles.length} style{styles.length === 1 ? '' : 's'} ·{' '}
          {scan ? `${usage.size} linked style${usage.size === 1 ? '' : 's'} in scan` : 'run a scan for usage'}
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon="⌕"
          title="No styles match this filter"
          description="Try a different style name or font family."
          action={
            <button type="button" className="button button--sm" onClick={() => setQuery('')}>
              Clear filter
            </button>
          }
        />
      ) : (
        <div className="tableWrap">
          <table className="table table--styles">
            <thead>
              <tr>
                <th scope="col">Style</th>
                <th scope="col">Font</th>
                <th scope="col" className="table__num">
                  Linked nodes
                </th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((style) => {
                const readOnly = style.remote || style.isLibrary;
                const fromKey = style.font ? makeFontKey(style.font) : null;
                return (
                  <tr key={style.id} className={readOnly ? 'table__row--muted' : undefined}>
                    <td>
                      <span className="fontName">{style.name}</span>
                      {readOnly ? <span className="chip">read-only</span> : null}
                    </td>
                    <td data-label="Font">
                      {style.font ? fontLabel(style.font) : <span className="textMuted">not set</span>}
                    </td>
                    <td className="table__num" data-label="Linked nodes">
                      {scan ? (usage.get(style.id) ?? 0) : '—'}
                    </td>
                    <td data-label="Target">
                      {readOnly || !fromKey ? (
                        <span className="textMuted">library styles cannot be changed</span>
                      ) : (
                        <FontPicker
                          compact
                          id={`style-target-${style.id.replace(/[^a-z0-9-]/gi, '-')}`}
                          fonts={fonts}
                          value={targets[fromKey] ? (fontByKey.get(targets[fromKey]) ?? null) : null}
                          onChange={(font) => {
                            setTargets((current) => {
                              const next = { ...current };
                              if (font) next[fromKey] = makeFontKey(font);
                              else delete next[fromKey];
                              return next;
                            });
                          }}
                          label={`Target font for style ${style.name}`}
                          inputAriaLabel={`Target font for style ${style.name}`}
                          placeholder="Keep as is"
                          disabled={busy}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="stylePlan" aria-label="Style plan">
        <h4 className="stylePlan__title">
          Style plan: {plan.totals.update} update, {plan.totals.skip} skip
        </h4>
        {plan.entries.length > 0 ? (
          <ul className="stylePlan__list">
            {plan.entries.map((entry) => (
              <li key={entry.styleId}>
                <span>{entry.styleName}</span>
                <span className="stylePlan__change">
                  {fontLabel(entry.from)} → {fontLabel(entry.to)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="stylePlan__empty">Map a style font to a new font to build a style update.</p>
        )}

        {skipCounts.size > 0 ? (
          <ul className="stylePlan__skips">
            {[...skipCounts.entries()].map(([reason, count]) => (
              <li key={reason}>
                {SKIP_LABELS[reason]}: {count}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="stylePlan__actions">
          <button
            type="button"
            className="button button--primary"
            disabled={busy || plan.totals.update === 0}
            onClick={() => onApply(plan)}
          >
            {busy
              ? 'Working…'
              : `Apply ${plan.totals.update} style update${plan.totals.update === 1 ? '' : 's'}`}
          </button>
          {result ? (
            <span className="stylePlan__result" role="status">
              {result.failed > 0 ? 'Applied with errors' : 'Applied'} — {result.updated} updated,{' '}
              {result.skipped} skipped, {result.failed} failed
            </span>
          ) : null}
        </div>
      </section>
    </div>
  );
}
