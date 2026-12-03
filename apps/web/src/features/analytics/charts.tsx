import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { HiringStats, PipelineStats } from '@/types/api';

const AXIS = { stroke: 'var(--color-rule)', tickLine: false } as const;

/** Stage distribution as horizontal bars: one accent series, zero baseline, values in ink beside each bar. */
export function PipelineBars({ data, compact = false }: { data: PipelineStats; compact?: boolean }) {
  const reduced = useReducedMotion();
  const rows = data.stages.filter((s) => !compact || s.count > 0 || ['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED'].includes(s.status));
  return (
    <div className="chart-frame" style={{ height: rows.length * 34 + 16 }} role="img" aria-label={`Applications by stage: ${rows.map((r) => `${r.label} ${r.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap={8}>
          <CartesianGrid horizontal={false} stroke="var(--color-rule)" />
          <XAxis type="number" allowDecimals={false} hide domain={[0, 'dataMax']} />
          <YAxis type="category" dataKey="label" className="chart-category-axis" width={150} {...AXIS} axisLine={false} tick={{ fill: 'var(--color-ink-2)', fontSize: 13 }} />
          <Tooltip cursor={{ fill: 'var(--color-paper-2)' }} formatter={(v: number, _n, p) => [`${v} (${p.payload.share}%)`, 'Applications']} />
          <Bar dataKey="count" fill="var(--color-accent-2)" barSize={18} radius={[0, 2, 2, 0]} isAnimationActive={!reduced} animationDuration={420} label={{ position: 'right', fill: 'var(--color-ink)', fontSize: 12, fontFamily: 'var(--font-outlier)' }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WeeklyApplications({ data }: { data: HiringStats['applicationsPerWeek'] }) {
  const reduced = useReducedMotion();
  return (
    <div className="chart-frame h-56" role="img" aria-label={`Applications per week: ${data.map((d) => `${d.week} ${d.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--color-rule)" />
          <XAxis dataKey="week" {...AXIS} tickFormatter={(w: string) => w.split('-')[1]} />
          <YAxis allowDecimals={false} {...AXIS} axisLine={false} />
          <Tooltip />
          <Line type="monotone" dataKey="count" name="Applications" stroke="var(--color-accent-2)" strokeWidth={2} dot={false} isAnimationActive={!reduced} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StageDurations({ data }: { data: HiringStats['stageDurations'] }) {
  const reduced = useReducedMotion();
  const rows = data.map((d) => ({ ...d, value: d.averageDays ?? 0 }));
  return (
    <div className="chart-frame" style={{ height: rows.length * 36 + 16 }} role="img" aria-label={`Average days between stages: ${rows.map((r) => `${r.label} ${r.averageDays ?? 'no data'}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }}>
          <CartesianGrid horizontal={false} stroke="var(--color-rule)" />
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" className="chart-category-axis" width={230} {...AXIS} axisLine={false} tick={{ fill: 'var(--color-ink-2)', fontSize: 13 }} />
          <Tooltip formatter={(v: number, _n, p) => [p.payload.averageDays === null ? 'No data yet' : `${v} days (median ${p.payload.medianDays}, n=${p.payload.sample})`, 'Average']} />
          <Bar dataKey="value" fill="var(--color-accent-2)" barSize={16} radius={[0, 2, 2, 0]} isAnimationActive={!reduced} label={{ position: 'right', fill: 'var(--color-ink)', fontSize: 12, fontFamily: 'var(--font-outlier)', formatter: (v: number) => (v ? `${v}d` : 'no data') }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
