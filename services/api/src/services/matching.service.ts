import { EDUCATION_RANK, type EducationLevel } from '../domain/constants.js';
import { normalizeSkill, normalizeSkills } from './skills.js';

/**
 * Explainable, deterministic skill matching.
 *
 * The score is decision support for HR staff. It is never used to change an
 * application's status, filter candidates out, or rank anyone out of view.
 * Every input and every partial score is returned so reviewers can inspect it.
 * Protected characteristics (age, gender, nationality, religion, photos, names)
 * are not inputs.
 */
export const MATCHING_VERSION = 2;

export interface MatchCandidate {
  skills: string[];
  experience: { title?: string | null; company?: string | null; startDate?: Date | string | null; endDate?: Date | string | null; current?: boolean | null; description?: string | null }[];
  education: { level?: string | null; fieldOfStudy?: string | null; degree?: string | null }[];
}

export interface MatchJob {
  title: string;
  requiredSkills: string[];
  niceToHaveSkills?: string[];
  experienceRequirements?: { minYears?: number | null } | null;
  educationRequirements?: { minLevel?: string | null; fieldsOfStudy?: string[] | null } | null;
}

export interface MatchResult {
  version: number;
  score: number;
  breakdown: {
    skills: { weight: number; score: number; matched: string[]; missing: string[]; niceToHaveMatched: string[]; required: string[] };
    experience: { weight: number; score: number; candidateYears: number; requiredYears: number; relevantRoles: string[] };
    education: { weight: number; score: number; candidateLevel: EducationLevel; requiredLevel: EducationLevel; fieldMatch: boolean | null };
  };
  explanation: string[];
  inputs: { candidateSkills: string[]; requiredSkills: string[]; niceToHaveSkills: string[] };
  disclaimer: string;
  computedAt: string;
}

const DISCLAIMER =
  'Decision support only. This score is calculated from listed skills, experience and education. It never rejects or advances a candidate; a person makes every decision.';

const MS_PER_YEAR = 365.25 * 24 * 3600 * 1000;

export function totalExperienceYears(experience: MatchCandidate['experience'], now = new Date()): number {
  const intervals = experience
    .map((e) => {
      const start = e.startDate ? new Date(e.startDate).getTime() : NaN;
      const end = e.current || !e.endDate ? now.getTime() : new Date(e.endDate).getTime();
      return [start, Math.min(end, now.getTime())] as [number, number];
    })
    .filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e > s)
    .sort((a, b) => a[0] - b[0]);
  // Merge overlapping roles so concurrent jobs are not double counted.
  let total = 0;
  let cur: [number, number] | null = null;
  for (const iv of intervals) {
    if (!cur || iv[0] > cur[1]) {
      if (cur) total += cur[1] - cur[0];
      cur = [iv[0], iv[1]];
    } else {
      cur[1] = Math.max(cur[1], iv[1]);
    }
  }
  if (cur) total += cur[1] - cur[0];
  return Math.round((total / MS_PER_YEAR) * 10) / 10;
}

function highestLevel(education: MatchCandidate['education']): EducationLevel {
  let best: EducationLevel = 'NONE';
  for (const e of education) {
    const lvl = (e.level ?? 'NONE') as EducationLevel;
    if (EDUCATION_RANK[lvl] !== undefined && EDUCATION_RANK[lvl] > EDUCATION_RANK[best]) best = lvl;
  }
  return best;
}

function tokens(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9+#]+/).filter((t) => t.length > 2);
}

const pct = (n: number) => Math.round(n * 100);

export function computeMatch(candidate: MatchCandidate, job: MatchJob, now = new Date()): MatchResult {
  const candidateSkills = normalizeSkills(candidate.skills ?? []);
  const required = normalizeSkills(job.requiredSkills ?? []);
  const nice = normalizeSkills(job.niceToHaveSkills ?? []);
  const have = new Set(candidateSkills);

  const matched = required.filter((s) => have.has(s));
  const missing = required.filter((s) => !have.has(s));
  const niceMatched = nice.filter((s) => have.has(s));

  // Skills: share of required skills present, with a small bonus for nice-to-haves (capped at 1).
  let skillScore: number;
  if (required.length === 0) skillScore = nice.length ? niceMatched.length / nice.length : 1;
  else skillScore = Math.min(1, matched.length / required.length + (nice.length ? (0.1 * niceMatched.length) / nice.length : 0));

  // Experience: years against the stated minimum, saturating at the minimum.
  const requiredYears = Math.max(0, job.experienceRequirements?.minYears ?? 0);
  const candidateYears = totalExperienceYears(candidate.experience ?? [], now);
  const expScore = requiredYears === 0 ? 1 : Math.min(1, candidateYears / requiredYears);
  const titleTokens = new Set(tokens(job.title));
  const relevantRoles = (candidate.experience ?? [])
    .filter((e) => {
      const words = tokens(`${e.title ?? ''} ${e.description ?? ''}`);
      return words.some((w) => titleTokens.has(w)) || words.some((w) => required.includes(normalizeSkill(w)));
    })
    .map((e) => [e.title, e.company].filter(Boolean).join(' at '))
    .filter(Boolean);

  // Education: meets the minimum level; field of study is reported, never penalised to zero.
  const requiredLevel = (job.educationRequirements?.minLevel ?? 'NONE') as EducationLevel;
  const candidateLevel = highestLevel(candidate.education ?? []);
  const fields = (job.educationRequirements?.fieldsOfStudy ?? []).map((f) => f.toLowerCase());
  const fieldMatch = fields.length
    ? (candidate.education ?? []).some((e) => {
        const text = `${e.fieldOfStudy ?? ''} ${e.degree ?? ''}`.toLowerCase();
        return fields.some((f) => text.includes(f) || tokens(f).some((t) => text.includes(t)));
      })
    : null;
  let eduScore: number;
  if (EDUCATION_RANK[requiredLevel] === 0) eduScore = 1;
  else if (EDUCATION_RANK[candidateLevel] >= EDUCATION_RANK[requiredLevel]) eduScore = fieldMatch === false ? 0.85 : 1;
  else eduScore = EDUCATION_RANK[candidateLevel] / EDUCATION_RANK[requiredLevel] * 0.6;

  const weights = { skills: 0.6, experience: 0.25, education: 0.15 };
  const score = Math.round(100 * (weights.skills * skillScore + weights.experience * expScore + weights.education * eduScore));

  const explanation: string[] = [];
  explanation.push(
    required.length
      ? `Has ${matched.length} of ${required.length} required skills (${pct(skillScore)}% skills score, weight 60%).`
      : 'The job lists no required skills, so the skills component is not limiting (weight 60%).',
  );
  if (missing.length) explanation.push(`Not listed on the profile: ${missing.join(', ')}. These may still be present; check the resume and interview.`);
  if (niceMatched.length) explanation.push(`Also lists nice-to-have skills: ${niceMatched.join(', ')}.`);
  explanation.push(
    requiredYears
      ? `About ${candidateYears} years of listed experience against ${requiredYears} required (${pct(expScore)}%, weight 25%).`
      : `About ${candidateYears} years of listed experience; the job sets no minimum (weight 25%).`,
  );
  if (relevantRoles.length) explanation.push(`Roles related to this job: ${relevantRoles.slice(0, 4).join('; ')}.`);
  explanation.push(
    EDUCATION_RANK[requiredLevel] === 0
      ? 'The job sets no minimum education level (weight 15%).'
      : `Highest listed education is ${label(candidateLevel)} against a minimum of ${label(requiredLevel)} (${pct(eduScore)}%, weight 15%).`,
  );
  if (fieldMatch === false) explanation.push('Field of study differs from the preferred fields; equivalent experience may apply.');

  return {
    version: MATCHING_VERSION,
    score,
    breakdown: {
      skills: { weight: weights.skills, score: pct(skillScore), matched, missing, niceToHaveMatched: niceMatched, required },
      experience: { weight: weights.experience, score: pct(expScore), candidateYears, requiredYears, relevantRoles },
      education: { weight: weights.education, score: pct(eduScore), candidateLevel, requiredLevel, fieldMatch },
    },
    explanation,
    inputs: { candidateSkills, requiredSkills: required, niceToHaveSkills: nice },
    disclaimer: DISCLAIMER,
    computedAt: now.toISOString(),
  };
}

function label(level: EducationLevel): string {
  return level.replace('_', ' ').toLowerCase();
}
