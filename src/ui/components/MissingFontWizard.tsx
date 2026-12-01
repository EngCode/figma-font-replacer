import type { FontKey, FontRef, FontUsageGroup } from '../../shared/contracts';
import { fontLabel, makeFontKey } from '../../shared/fontKey';
import { rankSubstitutes } from '../../shared/substitute';
import { FontPicker } from './FontPicker';

export interface MissingFontWizardProps {
  groups: FontUsageGroup[];
  fonts: FontRef[];
  targets: Record<FontKey, FontKey>;
  busy: boolean;
  onChoose: (fromKey: FontKey, target: FontRef) => void;
}

export function MissingFontWizard({
  groups,
  fonts,
  targets,
  busy,
  onChoose,
}: MissingFontWizardProps): JSX.Element | null {
  if (groups.length === 0) return null;

  const fontByKey = new Map(fonts.map((font) => [makeFontKey(font), font]));
  const unresolved = groups.filter((group) => !targets[group.key]).length;

  return (
    <section className="missingFonts" aria-label="Missing font resolution">
      <h4 className="missingFonts__title">Missing fonts</h4>
      <p className={`missingFonts__hint${unresolved > 0 ? ' missingFonts__hint--warn' : ''}`}>
        {unresolved === 0
          ? 'Every missing font has a substitute. Preview the plan to confirm the cuts.'
          : `${unresolved} missing font${unresolved === 1 ? '' : 's'} still ${unresolved === 1 ? 'needs' : 'need'} a substitute. Apply stays blocked until the plan has no missing-source entries.`}
      </p>

      <ul className="missingFonts__list">
        {groups.map((group) => {
          const target = targets[group.key];
          const suggestions = rankSubstitutes(group.font, fonts, { limit: 3 });
          const value = target ? (fontByKey.get(target) ?? null) : null;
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
                  fonts={fonts}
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
    </section>
  );
}
