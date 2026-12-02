import { describe, expect, it } from 'vitest';
import { extractText, parseResumeText, sniffResumeType } from '../services/resumeParser.service.js';
import { makeDocx, makePdf, SAMPLE_RESUME } from './helpers.js';

describe('resume parsing', () => {
  it('detects file types from content, not names', async () => {
    expect(sniffResumeType(makePdf(['hello']))).toBe('pdf');
    expect(sniffResumeType(await makeDocx(['hello']))).toBe('docx');
    expect(sniffResumeType(Buffer.from('MZ\x90\x00 not a resume'))).toBeNull();
    expect(sniffResumeType(Buffer.from('%PDX-fake'))).toBeNull();
  });

  it('extracts text from PDF and DOCX', async () => {
    const pdfText = await extractText(makePdf(SAMPLE_RESUME), 'pdf');
    expect(pdfText).toContain('Sara Malik');
    const docxText = await extractText(await makeDocx(SAMPLE_RESUME), 'docx');
    expect(docxText).toContain('Indus Cloud Systems');
  });

  it('extracts contact details, skills, education and experience', () => {
    const parsed = parseResumeText(SAMPLE_RESUME.join('\n'));
    expect(parsed.name).toBe('Sara Malik');
    expect(parsed.email).toBe('sara.malik@example.com');
    expect(parsed.phone).toContain('321');
    expect(parsed.skills).toEqual(expect.arrayContaining(['typescript', 'node.js', 'mongodb', 'docker', 'kubernetes']));
    expect(parsed.education[0]).toMatchObject({ level: 'BACHELOR', endYear: 2018 });
    expect(parsed.education[0].institution).toContain('National University');
    expect(parsed.experience).toHaveLength(2);
    expect(parsed.experience[0]).toMatchObject({ title: 'Senior Backend Engineer', company: 'Indus Cloud Systems', current: true });
    expect(parsed.experience[1]).toMatchObject({ title: 'Software Engineer', company: 'Ravi Analytics', current: false });
    expect(parsed.organizations).toEqual(['Indus Cloud Systems', 'Ravi Analytics']);
  });

  it('never invents missing information', () => {
    const parsed = parseResumeText('some notes without structure\njust text here');
    expect(parsed.name).toBeNull();
    expect(parsed.email).toBeNull();
    expect(parsed.phone).toBeNull();
    expect(parsed.education).toEqual([]);
    expect(parsed.experience).toEqual([]);
    expect(parsed.warnings.length).toBeGreaterThan(0);
  });
});
