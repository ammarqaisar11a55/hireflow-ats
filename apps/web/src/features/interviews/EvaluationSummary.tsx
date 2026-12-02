import { Lock } from 'lucide-react';
import { RECOMMENDATION_LABEL } from '@/lib/format';
import type { EvaluationGroup } from '@/types/api';

export function EvaluationSummary({ groups }: { groups: EvaluationGroup[] }) {
  return (
    <div className="grid gap-5 pt-2">
      {groups.map((g) => (
        <div key={g.interviewId} className="grid gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h3>Round {g.round} evaluations</h3>
            {g.summary?.overall !== null && g.summary && <span className="text-sm">Panel average <span className="fig">{g.summary.overall}</span> / 5</span>}
          </div>
          {!g.canViewOthers && g.hiddenCount > 0 && (
            <p className="banner !py-2.5 text-sm"><Lock aria-hidden /> {g.hiddenCount} colleague{g.hiddenCount > 1 ? 's have' : ' has'} submitted. Their ratings stay hidden until you submit yours, so every evaluation stays independent.</p>
          )}
          {g.summary && g.summary.submitted > 0 && (
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Criterion</th>
                    {[...(g.mine?.status === 'SUBMITTED' ? [g.mine] : []), ...g.evaluations].map((e) => <th key={e.id} className="num">{e.interviewer.name}</th>)}
                    <th className="num">Average</th>
                  </tr>
                </thead>
                <tbody>
                  {g.criteria.map((c) => (
                    <tr key={c.key}>
                      <td>{c.label}</td>
                      {[...(g.mine?.status === 'SUBMITTED' ? [g.mine] : []), ...g.evaluations].map((e) => {
                        const s = e.scores.find((x) => x.criterionKey === c.key);
                        return <td key={e.id} className="num fig" title={s?.comment}>{s?.score ?? 'n/a'}</td>;
                      })}
                      <td className="num fig font-medium">{g.summary?.averages[c.key] ?? 'n/a'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="grid gap-3 pt-3">
                {[...(g.mine?.status === 'SUBMITTED' ? [g.mine] : []), ...g.evaluations].map((e) => (
                  <li key={e.id} className="text-sm grid gap-1">
                    <span className="font-medium">{e.interviewer.name}{e.recommendation ? `: ${RECOMMENDATION_LABEL[e.recommendation].toLowerCase()}` : ''}</span>
                    {e.comments && <span className="muted">{e.comments}</span>}
                    <details>
                      <summary className="cursor-pointer text-xs link w-fit">Evidence per criterion</summary>
                      <ul className="grid gap-1 pt-1.5 text-xs">
                        {e.scores.map((s) => <li key={s.criterionKey}><span className="fig">{s.score}</span> {e.criteria.find((c) => c.key === s.criterionKey)?.label}: <span className="muted">{s.comment}</span></li>)}
                      </ul>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
