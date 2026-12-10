import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { FamilyOption } from '../../shared/family';

export interface FamilyPickerProps {
  families: FamilyOption[];
  value: string | null;
  onChange: (family: string | null) => void;
  label: string;
  inputAriaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  /** Adds a "Use variables…" row at the end of the list. */
  onUseVariables?: () => void;
}

const MAX_RESULTS = 80;

/**
 * Compact combobox over font families. A replacement targets a family, not a
 * single style: the plugin resolves each source weight to the closest style the
 * target family offers.
 */
export function FamilyPicker({
  families,
  value,
  onChange,
  label,
  inputAriaLabel,
  placeholder = 'Keep as is',
  disabled = false,
  id,
  onUseVariables,
}: FamilyPickerProps): JSX.Element {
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
      ? families.filter((option) => option.family.toLowerCase().includes(needle))
      : families;
    return filtered.slice(0, MAX_RESULTS);
  }, [families, query]);

  useEffect(() => {
    if (!open) return;
    const item = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const choose = (family: string | null): void => {
    onChange(family);
    setQuery('');
    setActiveIndex(0);
    setOpen(false);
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
      const family = results[activeIndex]?.family;
      if (family) choose(family);
      return;
    }
    if (event.key === 'Escape') {
      setQuery('');
      setOpen(false);
    }
  };

  const accessibleLabel = inputAriaLabel ?? label;
  const inputValue = open ? query : (value ?? '');

  return (
    <div className="familyPicker">
      <input
        id={id}
        className="field__input familyPicker__input"
        type="text"
        role="combobox"
        aria-label={accessibleLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && results.length > 0 ? optionId(activeIndex) : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={inputValue}
        disabled={disabled}
        onFocus={() => {
          cancelClose();
          setOpen(true);
          setActiveIndex(0);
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
      <span className="familyPicker__chevron" aria-hidden="true">
        ▾
      </span>
      {open ? (
        <ul
          className="fontPicker__list familyPicker__list"
          role="listbox"
          id={listId}
          aria-label={accessibleLabel}
          ref={listRef}
        >
          {query.trim().length === 0 ? (
            <li
              role="option"
              aria-selected={value === null}
              aria-label="Keep as is"
              className="fontPicker__option familyPicker__keep"
              onMouseDown={(event) => {
                event.preventDefault();
                choose(null);
              }}
            >
              <span>Keep as is</span>
            </li>
          ) : null}
          {results.length === 0 ? (
            <li className="fontPicker__empty" role="presentation">
              No matching families
            </li>
          ) : null}
          {results.map((option, index) => (
            <li
              key={option.family}
              id={optionId(index)}
              data-index={index}
              role="option"
              aria-selected={option.family === value}
              aria-label={option.family}
              className={`fontPicker__option${index === activeIndex ? ' fontPicker__option--active' : ''}`}
              title={option.family}
              onMouseDown={(event) => {
                event.preventDefault();
                choose(option.family);
              }}
              onMouseEnter={() => setActiveIndex(index)}
            >
              <span className="familyPicker__name">{option.family}</span>
              <span className="familyPicker__count" aria-hidden="true">
                {option.styleCount} {option.styleCount === 1 ? 'style' : 'styles'}
              </span>
            </li>
          ))}
          {onUseVariables && query.trim().length === 0 ? (
            <li
              role="option"
              aria-selected={false}
              aria-label="Use variables"
              className="fontPicker__option familyPicker__variablesAction"
              onMouseDown={(event) => {
                event.preventDefault();
                setQuery('');
                setOpen(false);
                onUseVariables();
              }}
            >
              <span>Use variables…</span>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}
