import { X } from 'lucide-react';
import { useState } from 'react';
import { Field } from '@/components/ui/Field';

/** Editable list of short values (skills, requirements). Enter or comma adds; Backspace on empty removes the last. */
export function TagInput({ label, value, onChange, help, multiline = false }: { label: string; value: string[]; onChange: (v: string[]) => void; help?: string; multiline?: boolean }) {
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const parts = (multiline ? [raw] : raw.split(',')).map((s) => s.trim()).filter(Boolean);
    const next = [...value];
    for (const p of parts) if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setDraft('');
  };
  return (
    <Field label={label} help={help}>
      {({ id, describedBy }) => (
        <div className="grid gap-2">
          {value.length > 0 && (
            <ul className={multiline ? 'grid gap-1' : 'flex flex-wrap gap-1.5'}>
              {value.map((v) => (
                <li key={v} className={multiline ? 'flex items-start justify-between gap-2 text-sm rule-b pb-1' : 'chip !pr-1'}>
                  <span>{v}</span>
                  <button type="button" className="inline-grid place-items-center w-6 h-6 rounded-full hover:bg-paper-2" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))}>
                    <X className="w-3.5 h-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <input
            id={id}
            className="input"
            aria-describedby={describedBy}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => draft.trim() && add(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || (!multiline && e.key === ',')) {
                e.preventDefault();
                if (draft.trim()) add(draft);
              } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
            }}
          />
        </div>
      )}
    </Field>
  );
}
