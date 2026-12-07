import type { FontKey, FontRef, FontUsageGroup, ReplacementTarget } from '../../shared/contracts';
import { fontLabel, makeFontKey } from '../../shared/fontKey';
import { rankSubstitutes } from '../../shared/substitute';
import { targetFont } from '../../shared/target';
import { FontPicker } from './FontPicker';

export interface MissingFontWizardProps {
  groups: FontUsageGroup[];
  fonts: FontRef[];
  targets: Record<FontKey, ReplacementTarget>;
  busy: boolean;
  ignoredFontKeys: FontKey[];
  onChoose: (fromKey: FontKey, target: ReplacementTarget) => void;
  onToggleIgnored: (key: FontKey, ignored: boolean) => void;
}

export function MissingFontWizard({
  groups,
  fonts,
  targets,
  busy,
  ignoredFontKeys,
  onChoose,
  onToggleIgnored,
}: MissingFontWizardProps): JSX.Element | null {
  if (groups.length === 0) return null;

  const ignored = new Set(ignoredFontKeys);
  const available = fonts.filter((font) => !ignored.has(makeFontKey(font)));
  const active = groups.filter((group) => !ignored.has(group.key));
  const ignoredGroups = groups.filter((group) => ignored.has(group.key));
  const unresolved = active.filter((group) => !targets[group.key]).length;

  return (
    <section className="missingFonts" aria-label="Missing font resolution">
      <h4 className="missingFonts__title">Missing fonts</h4>
      <p className={`missingFonts__hint${unresolved > 0 ? ' missingFonts__hint--warn' : ''}`}>
        {active.length === 0
          ? 'Every missing font is ignored. Ignored fonts are excluded from missing counts and suggestions.'
          : unresolved === 0
            ? 'Every missing font has a replacement. Missing rows never block Apply.'
            : `${unresolved} missing font${unresolved === 1 ? '' : 's'} still ${
                unresolved === 1 ? 'needs' : 'need'
              } a replacement. Unmapped missing fonts are skipped, so Apply stays available.`}
      </p>

      {active.length > 0 ? (
        <ul className="missingFonts__list">
          {active.map((group) => {
            const target = targets[group.key];
            const suggestions = rankSubstitutes(group.font, available, { limit: 3 });
            const value = target ? (targetFont(target) ?? null) : null;
            return (
              <li key={group.key} className="missingFont">
                <div className="missingFont__head">
                  <span className="missingFont__name">{fontLabel(group.font)}</span>
                  <span className="missingFont__meta">
                    {group.count} node{group.count === 1 ? '' : 's'}
                  </span>
                  <span className={`chip ${target ? 'chip--ok' : 'chip--warn'}`}>
                    {target ? 'resolved' : 'unresolved'}
                  </span>
                  <button
                    type="button"
                    className="linkButton"
                    aria-label={`Ignore ${fontLabel(group.font)}`}
                    onClick={() => onToggleIgnored(group.key, true)}
                    disabled={busy}
                  >
                    Ignore
                  </button>
                </div>

                <div className="missingFont__suggestions">
                  <span className="missingFont__label">Suggestions</span>
                  {suggestions.length === 0 ? (
                    <span className="missingFont__none">No close substitute — pick one manually.</span>
                  ) : (
                    suggestions.map((suggestion) => (
                      <button
                        key={makeFontKey(suggestion.font)}
                        type="button"
                        className="chip chip--button"
                        title={`Score ${suggestion.total}/100`}
                        onClick={() => onChoose(group.key, suggestion.font)}
                        disabled={busy}
                      >
                        {fontLabel(suggestion.font)} · {suggestion.total}
                      </button>
                    ))
                  )}
                </div>

                <div className="missingFont__picker">
                  <FontPicker
                    id={`missing-${group.key}`}
                    fonts={available}
                    value={value}
                    disabled={busy}
                    onChange={(font) => {
                      if (font) onChoose(group.key, font);
                    }}
                    label="Substitute"
                    inputAriaLabel={`Substitute for ${fontLabel(group.font)}`}
                    placeholder="Choose a substitute…"
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {ignoredGroups.length > 0 ? (
        <div className="missingFonts__ignored">
          <span className="missingFont__label">Ignored</span>
          <ul className="missingFonts__ignoredList">
            {ignoredGroups.map((group) => (
              <li key={group.key} className="missingFont__ignoredRow">
                <span className="missingFont__name">{fontLabel(group.font)}</span>
                <span className="missingFont__meta">
                  {group.count} node{group.count === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  className="linkButton"
                  aria-label={`Unignore ${fontLabel(group.font)}`}
                  onClick={() => onToggleIgnored(group.key, false)}
                  disabled={busy}
                >
                  Unignore
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
