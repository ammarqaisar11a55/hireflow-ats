import { useLayoutEffect, useRef, useState } from 'react';

interface Props<T extends string> {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}

/** Tab strip with a sliding indicator (transform only) and arrow-key navigation. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: Props<T>) {
  const ref = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-value="${value}"]`);
    if (el) setIndicator({ x: el.offsetLeft, w: el.offsetWidth });
  }, [value, tabs]);
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={ref}>
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          className="tab"
          data-value={t.value}
          aria-selected={t.value === value}
          tabIndex={t.value === value ? 0 : -1}
          onClick={() => onChange(t.value)}
          onKeyDown={(e) => {
            const i = tabs.findIndex((x) => x.value === value);
            const keys: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 };
            if (!(e.key in keys)) return;
            e.preventDefault();
            const next = tabs[(keys[e.key] + tabs.length) % tabs.length];
            onChange(next.value);
            // Roving tabindex: focus follows the selection so the keyboard user is never stranded.
            requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus());
          }}
        >
          {t.label}
          {t.count !== undefined && <span className="fig muted ml-1.5">{t.count}</span>}
        </button>
      ))}
      <span className="tabs__indicator" style={{ transform: `translateX(${indicator.x}px) scaleX(${indicator.w})` }} aria-hidden />
    </div>
  );
}
