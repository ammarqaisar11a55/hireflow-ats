import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, TextAreaField } from '@/components/ui/Field';
import { ErrorState } from '@/components/ui/States';
import { RECOMMENDATION_LABEL } from '@/lib/format';
import { ApiError, patch, post } from '@/services/api';
import type { Criterion, Evaluation, Recommendation } from '@/types/api';

const ANCHORS: Record<number, string> = { 1: 'No evidence', 2: 'Limited evidence', 3: 'Meets with gaps', 4: 'Clearly meets', 5: 'Exceeds, strong evidence' };

/** Structured rubric: the same criteria for every candidate, a 1–5 anchored score, and the evidence for it. */
export function EvaluationForm({ interviewId, criteria, existing, canSubmit }: { interviewId: string; criteria: Criterion[]; existing: Evaluation | null; canSubmit: boolean }) {
  const qc = useQueryClient();
  const [scores, setScores] = useState<Record<string, { score?: number; comment: string }>>({});
  const [comments, setComments] = useState('');
  const [recommendation, setRecommendation] = useState<Recommendation | ''>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!existing) return;
    setScores(Object.fromEntries(existing.scores.map((s) => [s.criterionKey, { score: s.score, comment: s.comment ?? '' }])));
    setComments(existing.comments ?? '');
    setRecommendation(existing.recommendation ?? '');
  }, [existing]);
  const body = (submit: boolean) => ({
    scores: Object.entries(scores).filter(([, v]) => v.score).map(([criterionKey, v]) => ({ criterionKey, score: v.score, comment: v.comment.trim() || undefined })),
    comments: comments.trim() || undefined,
    recommendation: recommendation || null,
    submit,
  });
  const m = useMutation({
    mutationFn: (submit: boolean) => (existing ? patch<Evaluation>(`/evaluations/${existing.id}`, body(submit)) : post<Evaluation>('/evaluations', { interviewId, ...body(submit) })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['interview', interviewId] });
      qc.invalidateQueries({ queryKey: ['evaluations'] });
      qc.invalidateQueries({ queryKey: ['interviews'] });
    },
  });
  const submit = () => {
    const e: Record<string, string> = {};
    for (const c of criteria) {
      if (!scores[c.key]?.score) e[c.key] = 'Choose a score';
      else if ((scores[c.key]?.comment.trim().length ?? 0) < 10) e[c.key] = 'Describe what the candidate said or did (10+ characters)';
    }
    if (comments.trim().length < 20) e.comments = 'Summarise the evidence in at least 20 characters';
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(`crit-${Object.keys(e)[0]}`)?.focus();
      return;
    }
    m.mutate(true);
  };

  if (existing?.status === 'SUBMITTED') {
    return (
      <p className="banner" role="status"><CheckCircle2 aria-hidden className="text-[var(--color-success)]" /> Your evaluation was submitted and is now locked. Overall <span className="fig">{existing.overallScore}</span> / 5.</p>
    );
  }
  return (
    <form className="grid gap-5" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {criteria.map((c) => (
        <fieldset key={c.key} className="grid gap-2 rule-b pb-4" aria-describedby={`desc-${c.key}`}>
          <legend className="font-medium">{c.label}</legend>
          {c.description && <p id={`desc-${c.key}`} className="text-sm muted prose-measure">{c.description}</p>}
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`${c.label} score`}>
            {[1, 2, 3, 4, 5].map((n) => {
              const on = scores[c.key]?.score === n;
              return (
                <button
                  key={n}
                  id={n === 1 ? `crit-${c.key}` : undefined}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={`btn btn--sm ${on ? 'btn--primary' : 'btn--secondary'} !min-w-[44px]`}
                  title={ANCHORS[n]}
                  onClick={() => setScores({ ...scores, [c.key]: { comment: scores[c.key]?.comment ?? '', score: n } })}
                >
                  <span className="fig">{n}</span>
                </button>
              );
            })}
            <span className="text-xs muted self-center pl-1">{scores[c.key]?.score ? ANCHORS[scores[c.key]!.score!] : '1 no evidence, 5 strong evidence'}</span>
          </div>
          <TextAreaField
            label="Observed evidence"
            rows={2}
            placeholder="What did they say or do?"
            error={errors[c.key]}
            value={scores[c.key]?.comment ?? ''}
            onChange={(e) => setScores({ ...scores, [c.key]: { score: scores[c.key]?.score, comment: e.target.value } })}
          />
        </fieldset>
      ))}
      <TextAreaField label="Evidence summary" required rows={4} help="Facts from the interview that support your scores. Avoid impressions such as 'good fit' without evidence." error={errors.comments} value={comments} onChange={(e) => setComments(e.target.value)} />
      <Field label="Recommendation (optional)">
        {({ id }) => (
          <select id={id} className="select max-w-sm" value={recommendation} onChange={(e) => setRecommendation(e.target.value as Recommendation)}>
            <option value="">No recommendation</option>
            {Object.entries(RECOMMENDATION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        )}
      </Field>
      {m.isError && <ErrorState error={m.error} title={m.error instanceof ApiError && m.error.status === 422 ? 'Some answers need more evidence' : 'The evaluation was not saved'} />}
      {m.isSuccess && !m.variables && <p className="text-sm text-[var(--color-success)]" role="status">Draft saved.</p>}
      <div className="flex flex-wrap gap-2 justify-end">
        <Button loading={m.isPending && m.variables === false} onClick={() => m.mutate(false)}>Save draft</Button>
        <Button type="submit" variant="primary" disabled={!canSubmit} loading={m.isPending && m.variables === true}>Submit evaluation</Button>
      </div>
      {!canSubmit && <p className="text-xs muted text-right">You can submit once the interview has started.</p>}
    </form>
  );
}
