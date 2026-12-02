export function SkillList({ skills, matched = [], max }: { skills: string[]; matched?: string[]; max?: number }) {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#.]/g, '');
  const m = new Set(matched.map(norm));
  const shown = max ? skills.slice(0, max) : skills;
  if (!skills.length) return <span className="muted text-sm">None listed</span>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
      {shown.map((s) => (
        <li key={s} className={`chip ${m.has(norm(s)) ? 'chip--match' : ''}`}>
          {s}
        </li>
      ))}
      {max && skills.length > max && <li className="chip chip--quiet">+{skills.length - max}</li>}
    </ul>
  );
}
