import JSZip from 'jszip';
import request from 'supertest';
import type { Types } from 'mongoose';
import { createApp } from '../app.js';
import type { Role } from '../domain/constants.js';
import { CandidateProfile } from '../models/CandidateProfile.js';
import { Job } from '../models/Job.js';
import { Organization } from '../models/Organization.js';
import { User } from '../models/User.js';
import { hashPassword } from '../services/auth.service.js';
import { candidateReference } from '../utils/crypto.js';

export const app = createApp();
export const PASSWORD = 'Str0ngPassw0rd';

let seq = 0;

export async function createOrg(name = 'Acme Test', settings: { blindScreening?: boolean } = {}) {
  seq++;
  return Organization.create({ name, slug: `${name.toLowerCase().replace(/\W+/g, '-')}-${seq}`, timezone: 'Asia/Karachi', settings: { blindScreening: settings.blindScreening ?? true } });
}

export async function createUser(role: Role, orgId: Types.ObjectId | null, overrides: Partial<{ name: string; email: string; isVerified: boolean }> = {}) {
  seq++;
  const user = await User.create({
    name: overrides.name ?? `${role.toLowerCase()} ${seq}`,
    email: overrides.email ?? `${role.toLowerCase()}${seq}@test.local`,
    passwordHash: await hashPassword(PASSWORD),
    role,
    organizationId: role === 'CANDIDATE' ? null : orgId,
    isVerified: overrides.isVerified ?? true,
  });
  if (role === 'CANDIDATE') {
    await CandidateProfile.create({
      userId: user._id,
      referenceId: candidateReference(),
      headline: 'Backend developer',
      skills: ['TypeScript', 'Node.js', 'MongoDB'],
      experience: [{ company: 'Example Labs', title: 'Backend Developer', startDate: new Date('2020-01-01'), current: true }],
      education: [{ institution: 'Example University', degree: 'BSc Computer Science', level: 'BACHELOR', fieldOfStudy: 'Computer Science' }],
      contactInformation: { phone: '+92 300 0000000' },
    });
  }
  return user;
}

export async function tokenFor(email: string, client: 'web' | 'android' = 'android'): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').set('X-Client-Type', client).send({ email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.accessToken;
}

export async function staffSetup(orgName = 'Acme Test', settings: { blindScreening?: boolean } = {}) {
  const org = await createOrg(orgName, settings);
  const admin = await createUser('HR_ADMIN', org._id);
  const recruiter = await createUser('RECRUITER', org._id);
  const manager = await createUser('HIRING_MANAGER', org._id);
  const otherManager = await createUser('HIRING_MANAGER', org._id);
  return {
    org,
    admin,
    recruiter,
    manager,
    otherManager,
    tokens: {
      admin: await tokenFor(admin.email),
      recruiter: await tokenFor(recruiter.email),
      manager: await tokenFor(manager.email),
      otherManager: await tokenFor(otherManager.email),
    },
  };
}

export async function publishedJob(orgId: Types.ObjectId, createdBy: Types.ObjectId, managers: Types.ObjectId[] = [], overrides: Record<string, unknown> = {}) {
  return Job.create({
    organizationId: orgId,
    title: 'Backend Engineer',
    description: 'Build and operate the APIs that power our recruitment platform.',
    requiredSkills: ['TypeScript', 'Node.js', 'MongoDB', 'Docker'],
    niceToHaveSkills: ['Kubernetes'],
    experienceRequirements: { minYears: 3 },
    educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: ['Computer Science'] },
    location: 'Lahore',
    employmentType: 'FULL_TIME',
    status: 'PUBLISHED',
    publishedAt: new Date(),
    assignedHiringManagers: managers,
    createdBy,
    ...overrides,
  });
}

export const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });

/** Builds a small but valid single-page PDF with the given text lines. */
export function makePdf(lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const content = ['BT', '/F1 11 Tf', '14 TL', '50 780 Td', ...lines.map((l) => `(${esc(l)}) '`), 'ET'].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** Builds a minimal DOCX document with one paragraph per line. */
export async function makeDocx(lines: string[]): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${lines.map((l) => `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

export const SAMPLE_RESUME = [
  'Sara Malik',
  'sara.malik@example.com | +92 321 5550199 | linkedin.com/in/saramalik-demo',
  'Summary',
  'Backend engineer focused on APIs and data.',
  'Experience',
  'Senior Backend Engineer at Indus Cloud Systems',
  'Jan 2021 - Present',
  'Built Node.js and TypeScript services on MongoDB and Docker.',
  'Software Engineer | Ravi Analytics',
  'Jun 2018 - Dec 2020',
  'Education',
  'Bachelor of Science in Computer Science',
  'National University of Sciences and Technology, 2014 - 2018',
  'Skills',
  'TypeScript, Node.js, MongoDB, Docker, Kubernetes, REST APIs',
];
