import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FontRef } from '../../shared/contracts';
import { fontLabel, makeFontKey } from '../../shared/fontKey';

export interface FontPickerProps {
  fonts: FontRef[];
  value: FontRef | null;
  onChange: (font: FontRef | null) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  inputAriaLabel?: string;
  /** In-table variant: no visible label or value row, with an inline clear button. */
  compact?: boolean;
  className?: string;
}

const MAX_RESULTS = 60;

function byFamilyThenStyle(a: FontRef, b: FontRef): number {
  return a.family.localeCompare(b.family) || a.style.localeCompare(b.style);
}

export function FontPicker({
  fonts,
  value,
  onChange,
  label,
  placeholder = 'Search fonts…',
  disabled = false,
  id,
  inputAriaLabel,
  compact = false,
  className,
}: FontPickerProps): JSX.Element {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const generatedId = useId();
  const listId = `${id ?? generatedId}-listbox`;
  const optionId = (index: number): string => `${listId}-option-${index}`;

  const cancelClose = (): void => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => cancelClose, []);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = needle
      ? fonts.filter((font) => `${font.family} ${font.style}`.toLowerCase().includes(needle))
      : fonts;
    return [...filtered].sort(byFamilyThenStyle).slice(0, MAX_RESULTS);
  }, [fonts, query]);

  useEffect(() => {
    if (!open) return;
    const item = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const choose = (font: FontRef | null): void => {
    onChange(font);
    setQuery('');
    setActiveIndex(0);
    setOpen(false);
  };

  const commitActive = (): void => {
    const font = results[activeIndex];
    if (font) choose(font);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) => Math.min(current + 1, Math.max(results.length - 1, 0)));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === 'Enter' && open) {
      event.preventDefault();
      commitActive();
      return;
    }
    if (event.key === 'Escape') {
      setQuery('');
      setOpen(false);
      return;
    }
  };

  const valueKey = value ? makeFontKey(value) : null;
  const selectedLabel = value ? fontLabel(value) : '';
  const inputValue = open ? query : selectedLabel;
  const accessibleLabel = inputAriaLabel ?? label;

  const input = (
    <input
      id={id}
      className="field__input"
      type="text"
      role="combobox"
      aria-label={accessibleLabel}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={listId}
      aria-autocomplete="list"
      aria-activedescendant={open && results.length > 0 ? optionId(activeIndex) : undefined}
      autoComplete="off"
      placeholder={open || !value ? placeholder : undefined}
      value={inputValue}
      disabled={disabled}
      onFocus={() => {
        cancelClose();
        setOpen(true);
        if (value) {
          const index = results.findIndex((font) => makeFontKey(font) === valueKey);
          setActiveIndex(index >= 0 ? index : 0);
        }
      }}
      onClick={() => {
        cancelClose();
        if (!open) {
          setQuery('');
          setOpen(true);
        }
      }}
      onChange={(event) => {
        setQuery(event.target.value);
        setActiveIndex(0);
        setOpen(true);
      }}
      onKeyDown={onKeyDown}
      onBlur={() => {
        cancelClose();
        closeTimerRef.current = window.setTimeout(() => setOpen(false), 120);
      }}
    />
  );

  return (
    <div
      className={['fontPicker', compact ? 'fontPicker--compact' : '', className].filter(Boolean).join(' ')}
    >
      {compact ? (
        input
      ) : (
        <label className="field">
          <span className="field__label">{label}</span>
          {input}
        </label>
      )}

      {!compact && value ? (
        <div className="fontPicker__value">
          <span className="fontPicker__name">{fontLabel(value)}</span>
          <button type="button" className="linkButton" onClick={() => onChange(null)} disabled={disabled}>
            Clear
          </button>
        </div>
      ) : null}

      {compact && value ? (
        <button
          type="button"
          className="fontPicker__clear"
          aria-label={`Clear ${accessibleLabel.toLowerCase()}`}
          title="Clear target"
          disabled={disabled}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => choose(null)}
        >
          ×
        </button>
      ) : null}

      {open ? (
        <ul
          className="fontPicker__list"
          role="listbox"
          id={listId}
          aria-label={accessibleLabel}
          ref={listRef}
        >
          {results.length === 0 ? (
            <li className="fontPicker__empty" role="presentation">
              No matching fonts
            </li>
          ) : null}
          {results.map((font, index) => {
            const key = makeFontKey(font);
            const isActive = index === activeIndex;
            const isSelected = key === valueKey;
            const showFamily = index === 0 || results[index - 1]?.family !== font.family;
            return (
              <Fragment key={key}>
                {showFamily ? (
                  <li className="fontPicker__group" role="presentation">
                    {font.family}
                  </li>
                ) : null}
                <li
                  id={optionId(index)}
                  data-index={index}
                  role="option"
                  aria-selected={isSelected}
                  aria-label={fontLabel(font)}
                  className={`fontPicker__option${isActive ? ' fontPicker__option--active' : ''}`}
                  title={fontLabel(font)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    choose(font);
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                >
                  <span className="fontPicker__optionStyle">{font.style}</span>
                </li>
              </Fragment>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
