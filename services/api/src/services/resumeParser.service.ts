import mammoth from 'mammoth';
import { extractText as extractPdfText, getDocumentProxy } from 'unpdf';
import type { EducationLevel } from '../domain/constants.js';
import { findSkillsInText, normalizeSkills } from './skills.js';

export const PDF_MIME = 'application/pdf';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Detects the real file type from its bytes rather than trusting the extension or header. */
export function sniffResumeType(buf: Buffer): 'pdf' | 'docx' | null {
  if (buf.length > 4 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    // A DOCX is a ZIP whose entries include word/document.xml.
    if (buf.includes(Buffer.from('word/'))) return 'docx';
  }
  return null;
}

export async function extractText(buf: Buffer, type: 'pdf' | 'docx'): Promise<string> {
  if (type === 'pdf') {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    try {
      const { text } = await extractPdfText(pdf, { mergePages: false });
      return (text as string[]).join('\n');
    } finally {
      await pdf.cleanup();
    }
  }
  const out = await mammoth.extractRawText({ buffer: buf });
  return out.value ?? '';
}

export interface ParsedResume {
  name: string | null;
  email: string | null;
  phone: string | null;
  links: string[];
  skills: string[];
  education: { institution: string | null; degree: string | null; fieldOfStudy: string | null; level: EducationLevel | null; startYear: number | null; endYear: number | null; source: string }[];
  experience: { title: string | null; company: string | null; startDate: string | null; endDate: string | null; current: boolean; source: string }[];
  organizations: string[];
  sectionsFound: string[];
  warnings: string[];
}

const SECTION_ALIASES: Record<string, string[]> = {
  education: ['education', 'academic background', 'academics', 'qualifications', 'academic qualifications', 'education and training'],
  experience: ['experience', 'work experience', 'professional experience', 'employment history', 'work history', 'career history', 'employment'],
  skills: ['skills', 'technical skills', 'core skills', 'key skills', 'competencies', 'core competencies', 'skills and tools', 'technologies'],
  summary: ['summary', 'profile', 'professional summary', 'about me', 'objective', 'career objective'],
  projects: ['projects', 'selected projects', 'personal projects'],
  certifications: ['certifications', 'certificates', 'licenses', 'licenses and certifications'],
  other: ['languages', 'interests', 'hobbies', 'references', 'awards', 'achievements', 'publications', 'volunteering', 'activities'],
};

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };

function sectionOf(line: string): string | null {
  const clean = line.toLowerCase().replace(/[:\-_|•*#]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 40) return null;
  for (const [section, aliases] of Object.entries(SECTION_ALIASES)) {
    if (aliases.includes(clean)) return section;
  }
  return null;
}

function parseDateToken(token: string): { iso: string | null; current: boolean } {
  const t = token.trim().toLowerCase();
  if (/^(present|current|now|ongoing|to date|today)$/.test(t)) return { iso: null, current: true };
  let m = t.match(/^([a-z]{3,9})\.?\s+(\d{4})$/);
  if (m && MONTHS[m[1].slice(0, 3)] !== undefined) {
    return { iso: new Date(Date.UTC(Number(m[2]), MONTHS[m[1].slice(0, 3)], 1)).toISOString(), current: false };
  }
  m = t.match(/^(\d{1,2})[/.-](\d{4})$/);
  if (m) return { iso: new Date(Date.UTC(Number(m[2]), Math.min(11, Number(m[1]) - 1), 1)).toISOString(), current: false };
  m = t.match(/^(\d{4})$/);
  if (m) return { iso: new Date(Date.UTC(Number(m[1]), 0, 1)).toISOString(), current: false };
  return { iso: null, current: false };
}

const DATE_PART = '(?:[A-Za-z]{3,9}\\.?\\s+\\d{4}|\\d{1,2}[/.-]\\d{4}|\\d{4})';
const RANGE_RE = new RegExp(`(${DATE_PART})\\s*(?:-|\u2013|\u2014|to|until)\\s*(${DATE_PART}|present|current|now|ongoing|to date|today)`, 'i');

function levelFromText(text: string): EducationLevel | null {
  const t = text.toLowerCase();
  if (/\b(ph\.?\s?d|doctorate|doctor of)\b/.test(t)) return 'DOCTORATE';
  if (/\b(master|m\.?\s?sc|m\.?\s?s\b|mba|m\.?\s?a\b|m\.?\s?eng|mphil|ms\b)/.test(t)) return 'MASTER';
  if (/\b(bachelor|b\.?\s?sc|b\.?\s?s\b|b\.?\s?e\b|b\.?\s?a\b|bba|bs\b|be\b|b\.?\s?tech|bcs|bscs)/.test(t)) return 'BACHELOR';
  if (/\b(diploma|associate|dae)\b/.test(t)) return 'DIPLOMA';
  if (/\b(high school|secondary school|intermediate|a[- ]levels?|o[- ]levels?|hssc|ssc|matric|fsc)\b/.test(t)) return 'HIGH_SCHOOL';
  return null;
}

const INSTITUTION_RE = /\b(university|college|institute|school|academy|polytechnic)\b/i;

function looksLikeName(line: string): boolean {
  if (line.length < 4 || line.length > 50) return false;
  if (/[@\d|/:]/.test(line)) return false;
  if (sectionOf(line)) return false;
  const words = line.trim().split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  return words.every((w) => /^[A-Z][a-zA-Z'’.-]*$/.test(w) || /^[A-Z]+$/.test(w));
}

/**
 * Heuristic, rule-based resume parser. It only reports what it finds in the
 * document and never fills gaps with guesses: anything not found is null or
 * empty, and the candidate reviews and corrects the result before it is used.
 */
export function parseResumeText(raw: string): ParsedResume {
  const text = raw.replace(/\r/g, '').replace(/\u00a0/g, ' ');
  const lines = text.split('\n').map((l) => l.replace(/[\t ]+/g, ' ').trim()).filter((l) => l.length > 0);
  const warnings: string[] = [];

  const email = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)?.[0]?.toLowerCase() ?? null;
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}/);
  const phone = phoneMatch && phoneMatch[0].replace(/\D/g, '').length >= 9 ? phoneMatch[0].trim() : null;
  const links = [...new Set((text.match(/https?:\/\/[^\s)]+|(?:www\.)?(?:linkedin|github)\.com\/[^\s)]+/gi) ?? []).map((l) => l.replace(/[.,;]$/, '')))];

  const name = lines.slice(0, 6).find(looksLikeName) ?? null;
  if (!name) warnings.push('No name could be identified with confidence.');

  // Split into sections by headings.
  const sections: Record<string, string[]> = {};
  let current = 'header';
  for (const line of lines) {
    const s = sectionOf(line);
    if (s) {
      current = s;
      sections[current] ??= [];
      continue;
    }
    (sections[current] ??= []).push(line);
  }
  const sectionsFound = Object.keys(sections).filter((s) => s !== 'header');

  // Skills: explicit skills section items plus dictionary terms found anywhere.
  const explicit = (sections.skills ?? [])
    .flatMap((l) => l.replace(/^[•*\-\u2013]\s*/, '').split(/[,;|•·]/))
    .map((s) => s.replace(/^[A-Za-z ]{2,30}:\s*/, '').trim())
    .filter((s) => s.length > 1 && s.length <= 40 && s.split(' ').length <= 4);
  const skills = normalizeSkills([...explicit, ...findSkillsInText(text)]).slice(0, 60);

  // Education entries.
  const education: ParsedResume['education'] = [];
  const eduLines = sections.education ?? lines.filter((l) => levelFromText(l) || INSTITUTION_RE.test(l));
  for (let i = 0; i < eduLines.length; i++) {
    const line = eduLines[i];
    const level = levelFromText(line);
    const isInstitution = INSTITUTION_RE.test(line);
    if (!level && !isInstitution) continue;
    const window = [line, eduLines[i + 1] ?? ''].join(' ');
    const years = (window.match(/\b(19|20)\d{2}\b/g) ?? []).map(Number);
    const institutionLine = isInstitution ? line : INSTITUTION_RE.test(eduLines[i + 1] ?? '') ? eduLines[i + 1] : null;
    const degreeLine = level ? line : levelFromText(eduLines[i + 1] ?? '') ? eduLines[i + 1] : null;
    const field = degreeLine?.match(/\b(?:in|of)\s+([A-Z][A-Za-z &]+?)(?:[,(|\u2013-]|\s\d|$)/)?.[1]?.trim() ?? null;
    const entry = {
      institution: institutionLine ? institutionLine.replace(RANGE_RE, '').replace(/[,|\u2013-]\s*$/, '').trim() : null,
      degree: degreeLine ? degreeLine.replace(RANGE_RE, '').replace(/\b(19|20)\d{2}\b/g, '').replace(/[,|\u2013-]\s*$/, '').trim() : null,
      fieldOfStudy: field,
      level: level ?? levelFromText(eduLines[i + 1] ?? ''),
      startYear: years.length > 1 ? Math.min(...years) : null,
      endYear: years.length ? Math.max(...years) : null,
      source: window.slice(0, 300),
    };
    if (!education.some((e) => e.institution === entry.institution && e.degree === entry.degree)) education.push(entry);
    if (institutionLine === eduLines[i + 1] || degreeLine === eduLines[i + 1]) i++;
  }

  // Experience entries: lines carrying a date range, with title/company from that line or its neighbours.
  const experience: ParsedResume['experience'] = [];
  const expLines = sections.experience ?? [];
  if (!sections.experience) warnings.push('No experience section heading was found.');
  for (let i = 0; i < expLines.length; i++) {
    const line = expLines[i];
    const range = line.match(RANGE_RE);
    if (!range) continue;
    const start = parseDateToken(range[1]);
    const end = parseDateToken(range[2]);
    const rest = line.replace(RANGE_RE, '').replace(/[()|,\u2013\u2014-]+\s*$/, '').replace(/^\s*[()|,\u2013\u2014-]+/, '').trim();
    const context = rest.length > 2 ? rest : (expLines[i - 1] ?? '');
    let title: string | null = null;
    let company: string | null = null;
    const at = context.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
    const sep = context.split(/\s+[|\u2013\u2014-]\s+|,\s+/);
    if (at) {
      title = at[1].trim();
      company = at[2].trim();
    } else if (sep.length >= 2) {
      title = sep[0].trim();
      company = sep[1].trim();
    } else if (context) {
      title = context.trim();
      const next = expLines[i + 1];
      if (next && !RANGE_RE.test(next) && next.length < 80 && !/^[•*-]/.test(next)) company = next.trim();
    }
    experience.push({
      title: title || null,
      company: company || null,
      startDate: start.iso,
      endDate: end.current ? null : end.iso,
      current: end.current,
      source: [expLines[i - 1], line].filter(Boolean).join(' / ').slice(0, 300),
    });
  }
  if (!experience.length && sections.experience) warnings.push('Experience entries had no recognisable date ranges; add them manually.');

  const organizations = [...new Set(experience.map((e) => e.company).filter((c): c is string => Boolean(c)))];

  return { name, email, phone, links, skills, education, experience, organizations, sectionsFound, warnings };
}
