import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

export interface ListboxOption {
  value: string;
  label: string;
  description?: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: ListboxOption[];
  /** Accessible name when no visible label references the trigger. */
  ariaLabel?: string;
  id?: string;
  labelledBy?: string;
  describedBy?: string;
  invalid?: boolean;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  name?: string;
  onBlur?: () => void;
}

/**
 * Select-only combobox (WAI-ARIA listbox pattern) used instead of a native
 * <select>: a button trigger with an inset chevron, a popup listbox driven by
 * aria-activedescendant, and keyboard parity with the platform control
 * (arrows, Home/End, typeahead, Enter/Space to choose, Escape to close).
 */
export function Listbox({ value, onChange, options, ariaLabel, id, labelledBy, describedBy, invalid, required, disabled, placeholder = 'Choose', className, name, onBlur }: Props) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const listId = `${autoId}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useLayoutEffect(() => {
    if (open) listRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open]);

  const openList = () => {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };
  const choose = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) onChange(o.value);
    close();
  };
  const typeahead = (key: string) => {
    const now = Date.now();
    typed.current = { text: now - typed.current.at > 600 ? key : typed.current.text + key, at: now };
    const q = typed.current.text.toLowerCase();
    const start = open ? active + 1 : 0;
    const order = [...options.slice(start), ...options.slice(0, start)];
    const hit = order.find((o) => o.label.toLowerCase().startsWith(q));
    return hit ? options.indexOf(hit) : -1;
  };

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openList();
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      const i = typeahead(e.key);
      if (i >= 0) onChange(options[i].value);
    }
  };
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActive((a) => Math.min(options.length - 1, a + 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActive((a) => Math.max(0, a - 1));
        break;
      case 'Home':
        e.preventDefault();
        setActive(0);
        break;
      case 'End':
        e.preventDefault();
        setActive(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        choose(active);
        break;
      case 'Escape':
        e.preventDefault();
        close();
        break;
      case 'Tab':
        choose(active);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const i = typeahead(e.key);
          if (i >= 0) setActive(i);
        }
    }
  };

  return (
    <div ref={wrapRef} className={clsx('select-wrap', className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        name={name}
        className="select-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={labelledBy ? undefined : ariaLabel}
        aria-labelledby={labelledBy ? `${labelledBy} ${triggerId}` : undefined}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
        onBlur={() => !open && onBlur?.()}
      >
        <span className={clsx('select-trigger__value', !selected && 'muted')}>{selected?.label ?? placeholder}</span>
        <ChevronDown aria-hidden className="select-trigger__chevron" />
      </button>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          className="select-list"
          aria-labelledby={labelledBy}
          aria-label={labelledBy ? undefined : ariaLabel}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKey}
          onBlur={(e) => {
            if (!wrapRef.current?.contains(e.relatedTarget as Node)) {
              setOpen(false);
              onBlur?.();
            }
          }}
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              data-index={i}
              role="option"
              aria-selected={o.value === value}
              data-active={i === active || undefined}
              className="select-option"
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
            >
              <span className="grid">
                <span>{o.label}</span>
                {o.description && <span className="text-xs muted">{o.description}</span>}
              </span>
              {o.value === value && <Check aria-hidden className="select-option__check" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
