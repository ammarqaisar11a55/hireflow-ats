import { Info } from 'lucide-react';
import { EDUCATION_LABEL, formatDateTime } from '@/lib/format';
import type { MatchResult } from '@/types/api';

/** Every input and partial score behind the match, so reviewers can check it rather than trust it. */
export function ScreeningPanel({ m, onRecompute, recomputing }: { m: MatchResult; onRecompute?: () => void; recomputing?: boolean }) {
  const b = m.breakdown;
  const rows = [
    { label: 'Skills', weight: b.skills.weight, score: b.skills.score },
    { label: 'Experience', weight: b.experience.weight, score: b.experience.score },
    { label: 'Education', weight: b.education.weight, score: b.education.score },
  ];
  return (
    <section className="panel p-5 grid gap-4" aria-labelledby="screening-h">
      <div className="flex items-start justify-between gap-4">
        <div className="grid gap-1">
          <h2 id="screening-h">Screening support</h2>
          <p className="text-xs muted">Calculated {formatDateTime(m.computedAt, undefined, false)}, method v{m.version}</p>
        </div>
        <div className="text-right">
          <span className="fig text-[2rem] leading-none">{m.score}</span>
          <span className="block text-xs muted">of 100</span>
        </div>
      </div>
      <div className="grid gap-2.5">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[96px_1fr_auto] items-center gap-3 text-sm">
            <span>{r.label}</span>
            <div className="score-bar" role="img" aria-label={`${r.label} ${r.score} percent`}><span style={{ width: `${r.score}%` }} /></div>
            <span className="fig text-xs muted w-[84px] text-right">{r.score}% × {Math.round(r.weight * 100)}%</span>
          </div>
        ))}
      </div>
      <div className="grid gap-1.5">
        <span className="label">Required skills</span>
        <ul className="flex flex-wrap gap-1.5" aria-label="Required skills and whether the profile lists them">
          {b.skills.matched.map((s) => <li key={s} className="chip chip--match">{s}<span className="visually-hidden"> (listed)</span></li>)}
          {b.skills.missing.map((s) => <li key={s} className="chip chip--miss">{s}<span className="visually-hidden"> (not listed)</span></li>)}
          {!b.skills.required.length && <li className="text-sm muted">The vacancy lists none.</li>}
        </ul>
        {b.skills.niceToHaveMatched.length > 0 && <p className="text-xs muted">Also lists: {b.skills.niceToHaveMatched.join(', ')}</p>}
      </div>
      <dl className="dl">
        <dt>Experience</dt><dd><span className="fig">{b.experience.candidateYears}</span> years listed, <span className="fig">{b.experience.requiredYears}</span> required</dd>
        {b.experience.relevantRoles.length > 0 && <><dt>Related roles</dt><dd>{b.experience.relevantRoles.join('; ')}</dd></>}
        <dt>Education</dt><dd>{EDUCATION_LABEL[b.education.candidateLevel]} listed, {EDUCATION_LABEL[b.education.requiredLevel].toLowerCase()} required{b.education.fieldMatch === false ? '; different field' : ''}</dd>
      </dl>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">How this was worked out</summary>
        <ul className="list-disc pl-5 grid gap-1 pt-2 muted">{m.explanation.map((e) => <li key={e}>{e}</li>)}</ul>
        <p className="pt-2 muted">Inputs: candidate skills ({m.inputs.candidateSkills.join(', ') || 'none'}); required ({m.inputs.requiredSkills.join(', ') || 'none'}).</p>
      </details>
      <p className="banner !py-2.5 text-xs"><Info aria-hidden />{m.disclaimer}</p>
      {onRecompute && <button type="button" className="link text-sm justify-self-start" onClick={onRecompute} disabled={recomputing}>{recomputing ? 'Recalculating…' : 'Recalculate from the current profile'}</button>}
    </section>
  );
}
