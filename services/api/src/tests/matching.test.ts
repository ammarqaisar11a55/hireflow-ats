import { describe, expect, it } from 'vitest';
import { canTransition, roleMayMoveTo, TRANSITIONS } from '../domain/pipeline.js';
import { computeMatch, totalExperienceYears } from '../services/matching.service.js';
import { normalizeSkill } from '../services/skills.js';

const job = {
  title: 'Backend Engineer',
  requiredSkills: ['TypeScript', 'Node.js', 'MongoDB', 'Docker'],
  niceToHaveSkills: ['Kubernetes'],
  experienceRequirements: { minYears: 4 },
  educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: ['Computer Science'] },
};

describe('skill normalisation', () => {
  it('maps common synonyms to one canonical skill', () => {
    expect(normalizeSkill('NodeJS')).toBe('node.js');
    expect(normalizeSkill(' React.js ')).toBe('react');
    expect(normalizeSkill('Postgres')).toBe('postgresql');
    expect(normalizeSkill('k8s')).toBe('kubernetes');
  });
});

describe('computeMatch', () => {
  const now = new Date('2026-12-01T00:00:00Z');

  it('is deterministic and explains every component', () => {
    const candidate = {
      skills: ['typescript', 'nodejs', 'Mongo', 'k8s'],
      experience: [{ title: 'Backend Developer', company: 'X', startDate: '2022-12-01', current: true }],
      education: [{ level: 'BACHELOR', fieldOfStudy: 'Computer Science' }],
    };
    const a = computeMatch(candidate, job, now);
    const b = computeMatch(candidate, job, now);
    expect(a).toEqual(b);
    expect(a.breakdown.skills.matched).toEqual(['typescript', 'node.js', 'mongodb']);
    expect(a.breakdown.skills.missing).toEqual(['docker']);
    expect(a.breakdown.skills.niceToHaveMatched).toEqual(['kubernetes']);
    expect(a.breakdown.experience.candidateYears).toBe(4);
    expect(a.breakdown.experience.score).toBe(100);
    expect(a.breakdown.education.score).toBe(100);
    // 0.6 * (0.75 + 0.1) + 0.25 * 1 + 0.15 * 1 = 0.91
    expect(a.score).toBe(91);
    expect(a.explanation.join(' ')).toContain('3 of 4 required skills');
    expect(a.disclaimer).toMatch(/never rejects/i);
  });

  it('merges overlapping roles so experience is not double counted', () => {
    const years = totalExperienceYears(
      [
        { startDate: '2020-01-01', endDate: '2022-01-01' },
        { startDate: '2021-01-01', endDate: '2023-01-01' },
      ],
      now,
    );
    expect(years).toBe(3);
  });

  it('does not use name, email or other identity fields', () => {
    const base = { skills: ['typescript'], experience: [], education: [] };
    const withIdentity = { ...base, name: 'Any Name', email: 'x@example.com', gender: 'any', age: 50 } as typeof base;
    expect(computeMatch(base, job, now).score).toBe(computeMatch(withIdentity, job, now).score);
  });

  it('handles jobs without requirements', () => {
    const r = computeMatch({ skills: [], experience: [], education: [] }, { title: 'Volunteer', requiredSkills: [] }, now);
    expect(r.score).toBe(100);
  });
});

describe('pipeline transitions', () => {
  it('allows the documented forward path', () => {
    const path = ['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'OFFERED', 'HIRED'] as const;
    for (let i = 0; i < path.length - 1; i++) expect(canTransition(path[i], path[i + 1])).toBe(true);
  });
  it('blocks skipping stages and leaving terminal states', () => {
    expect(canTransition('APPLIED', 'HIRED')).toBe(false);
    expect(canTransition('APPLIED', 'OFFERED')).toBe(false);
    expect(canTransition('HIRED', 'REJECTED')).toBe(false);
    expect(canTransition('REJECTED', 'APPLIED')).toBe(false);
    expect(TRANSITIONS.WITHDRAWN).toEqual([]);
  });
  it('never lets staff move an application to withdrawn', () => {
    expect(roleMayMoveTo('HR_ADMIN', 'WITHDRAWN')).toBe(false);
    expect(roleMayMoveTo('CANDIDATE', 'REJECTED')).toBe(false);
    expect(roleMayMoveTo('HIRING_MANAGER', 'UNDER_REVIEW')).toBe(false);
  });
});
