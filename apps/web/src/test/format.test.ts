import { describe, expect, it } from 'vitest';
import { excerpt, utcToZonedInput, zonedToUtc } from '@/lib/format';
import { canMove } from '@/lib/pipeline';

describe('timezone handling', () => {
  it('converts an organization wall-clock time to UTC and back', () => {
    // Asia/Karachi is UTC+5 all year.
    expect(zonedToUtc('2026-12-04T11:00', 'Asia/Karachi')).toBe('2026-12-04T06:00:00.000Z');
    expect(utcToZonedInput('2026-12-04T06:00:00.000Z', 'Asia/Karachi')).toBe('2026-12-04T11:00');
  });
  it('handles daylight saving zones', () => {
    expect(zonedToUtc('2026-07-01T09:30', 'Europe/London')).toBe('2026-07-01T08:30:00.000Z');
    expect(zonedToUtc('2026-01-15T09:30', 'Europe/London')).toBe('2026-01-15T09:30:00.000Z');
  });
});

describe('excerpt', () => {
  it('keeps short text whole and cuts long text at a word boundary', () => {
    expect(excerpt('Short line.', 40)).toBe('Short line.');
    const out = excerpt('Design, build and operate the REST APIs behind our products every day', 30);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(31);
    expect(out).not.toMatch(/\s…$/);
  });
});

describe('pipeline guidance mirrors the server rules', () => {
  it('lets recruiters move forward one step and blocks skipping', () => {
    expect(canMove('RECRUITER', 'APPLIED', 'UNDER_REVIEW')).toBe(true);
    expect(canMove('RECRUITER', 'APPLIED', 'HIRED')).toBe(false);
    expect(canMove('RECRUITER', 'HIRED', 'REJECTED')).toBe(false);
  });
  it('never lets staff withdraw for a candidate, and limits hiring managers', () => {
    expect(canMove('HR_ADMIN', 'APPLIED', 'WITHDRAWN')).toBe(false);
    expect(canMove('HIRING_MANAGER', 'UNDER_REVIEW', 'APPLIED')).toBe(false);
    expect(canMove('HIRING_MANAGER', 'UNDER_REVIEW', 'SHORTLISTED')).toBe(true);
    expect(canMove('CANDIDATE', 'APPLIED', 'UNDER_REVIEW')).toBe(false);
  });
});
