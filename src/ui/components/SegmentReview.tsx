import type {
  FontRef,
  Mapping,
  PlanSegment,
  ReplacementPlanEntry,
  SegmentOverride,
} from '../../shared/contracts';
import { fontLabel, makeFontKey } from '../../shared/fontKey';
import { targetFont } from '../../shared/target';
import { FontPicker } from './FontPicker';

export interface SegmentReviewProps {
  entries: ReplacementPlanEntry[];
  fonts: FontRef[];
  mappings: Mapping[];
  overrides: Record<string, SegmentOverride[]>;
  busy: boolean;
  onChange: (nodeId: string, overrides: SegmentOverride[]) => void;
}

function upsert(overrides: SegmentOverride[], next: SegmentOverride): SegmentOverride[] {
  return [
    ...overrides.filter((override) => override.start !== next.start || override.end !== next.end),
    next,
  ].sort((a, b) => (a.start === b.start ? a.end - b.end : a.start - b.start));
}

function targetFor(segment: PlanSegment, mappings: Mapping[]): FontRef | null {
  const target =
    segment.to ?? mappings.find((mapping) => mapping.fromKey === makeFontKey(segment.font))?.to ?? null;
  return target === null ? null : targetFont(target);
}

export function SegmentReview({
  entries,
  fonts,
  mappings,
  overrides,
  busy,
  onChange,
}: SegmentReviewProps): JSX.Element | null {
  const reviewable = entries.filter((entry) => entry.segments && entry.segments.length > 0);
  if (reviewable.length === 0) return null;

  return (
    <section className="segments" aria-label="Mixed-font segment review">
      <h4 className="segments__title">Review mixed-font segments</h4>
      <p className="segments__hint">
        Every range is previewed before apply. Uncheck a range to leave it untouched, or choose a different
        target for just that range.
      </p>

      {reviewable.map((entry) => {
        const segments = entry.segments ?? [];
        const total = segments.length > 0 ? segments[segments.length - 1]!.end : 0;
        const replaced = segments
          .filter((segment) => segment.action === 'replace')
          .reduce((sum, segment) => sum + (segment.end - segment.start), 0);
        const excluded = segments
          .filter((segment) => segment.reason === 'excluded')
          .reduce((sum, segment) => sum + (segment.end - segment.start), 0);

        return (
          <details key={entry.nodeId} className="segment" open>
            <summary className="segment__summary">
              <span className="segment__node">{entry.nodeName}</span>
              <span className="segment__meta">
                {replaced}/{total} chars replace · {excluded} excluded
              </span>
            </summary>
            <ul className="segment__list">
              {segments.map((segment) => {
                const value = targetFor(segment, mappings);
                const key = `${segment.start}-${segment.end}`;
                return (
                  <li key={key} className="segment__row">
                    <label className="segment__toggle">
                      <input
                        type="checkbox"
                        checked={!segment.excluded}
                        disabled={busy}
                        onChange={(event) => {
                          const next = event.target.checked ? (value ?? segment.font) : null;
                          onChange(
                            entry.nodeId,
                            upsert(overrides[entry.nodeId] ?? [], {
                              start: segment.start,
                              end: segment.end,
                              to: next,
                            }),
                          );
                        }}
                        aria-label={`Include ${entry.nodeName} ${segment.start}-${segment.end}`}
                      />
                      <span className="segment__font">{fontLabel(segment.font)}</span>
                    </label>
                    <span className="segment__range">
                      {segment.start}–{segment.end}
                    </span>
                    <span className="segment__text">“{segment.text}”</span>
                    <div className="segment__target">
                      <FontPicker
                        id={`segment-${entry.nodeId}-${key}`}
                        fonts={fonts}
                        value={value}
                        disabled={busy || segment.excluded}
                        onChange={(font) =>
                          onChange(
                            entry.nodeId,
                            upsert(overrides[entry.nodeId] ?? [], {
                              start: segment.start,
                              end: segment.end,
                              to: font,
                            }),
                          )
                        }
                        label="Target"
                        inputAriaLabel={`Target font for ${entry.nodeName} ${segment.start}-${segment.end}`}
                        placeholder="Keep source"
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
