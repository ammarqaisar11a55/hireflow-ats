/* eslint-disable no-console */
import mongoose, { type Types } from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { env, isProduction } from '../config/env.js';
import { DEFAULT_RUBRIC, type ApplicationStatus } from '../domain/constants.js';
import {
  ActionToken, Application, AuditLog, CandidateProfile, Evaluation, Interview, Job, Notification, Organization, Resume, User,
} from '../models/index.js';
import type { CandidateProfileDoc } from '../models/CandidateProfile.js';
import { hashPassword } from '../services/auth.service.js';
import { computeMatch } from '../services/matching.service.js';
import { parseResumeText } from '../services/resumeParser.service.js';
import { newStorageKey, storage } from '../services/storage.service.js';
import { candidateReference, randomToken, sha256 } from '../utils/crypto.js';
import { makePdf } from '../utils/pdf.js';

/**
 * Demo data seed. Everything here is fictional and clearly labelled as demo data.
 * Usage: pnpm --filter api seed [--reset]
 */
export const DEMO_PASSWORD = 'HireFlow@Demo1';
const DAY = 86400_000;
const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * 3600_000);
const ahead = (days: number, hour = 10) => {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hour - 5, 0, 0, 0); // org timezone is Asia/Karachi (UTC+5)
  return d;
};

async function main() {
  if (isProduction && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to seed demo data in production. Set ALLOW_DEMO_SEED=true to override.');
  }
  await connectDatabase();
  const reset = process.argv.includes('--reset') || process.env.SEED_RESET === 'true';
  const exists = await Organization.exists({ slug: 'northwind-talent-demo' });
  if (exists && !reset) {
    console.log('Demo data already present. Run with --reset to recreate it.');
    await mongoose.disconnect();
    return;
  }
  if (reset) {
    for (const name of ['applications', 'auditlogs', 'candidateprofiles', 'evaluations', 'interviews', 'jobs', 'notifications', 'organizations', 'resumes', 'storage.files', 'storage.chunks', 'users']) {
      await mongoose.connection.db!.collection(name).deleteMany({});
    }
    await mongoose.connection.db!.collection('refreshsessions').deleteMany({});
    await mongoose.connection.db!.collection('actiontokens').deleteMany({});
  }
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const org = await Organization.create({ name: 'Northwind Talent (Demo)', slug: 'northwind-talent-demo', timezone: 'Asia/Karachi', settings: { blindScreening: true } });
  const otherOrg = await Organization.create({ name: 'Bluewater Logistics (Demo)', slug: 'bluewater-logistics-demo', timezone: 'Europe/London', settings: { blindScreening: false } });

  const staff = async (name: string, email: string, role: 'HR_ADMIN' | 'RECRUITER' | 'HIRING_MANAGER', title: string, orgId = org._id) =>
    User.create({ name, email, passwordHash, role, title, organizationId: orgId, isVerified: true, createdAt: ago(120) });
  const admin = await staff('Ayesha Raza', 'admin@hireflow.demo', 'HR_ADMIN', 'Head of People');
  const recruiter = await staff('Bilal Ahmed', 'recruiter@hireflow.demo', 'RECRUITER', 'Senior Talent Partner');
  const manager = await staff('Fatima Khan', 'manager@hireflow.demo', 'HIRING_MANAGER', 'Engineering Manager');
  const manager2 = await staff('Omar Siddiqui', 'manager2@hireflow.demo', 'HIRING_MANAGER', 'Operations Manager');
  await staff('Grace Okafor', 'admin@bluewater.demo', 'HR_ADMIN', 'HR Director', otherOrg._id);
  // Platform administration sits above every organization: it onboards organizations and their HR admins.
  const platformAdmin = await User.create({ name: 'Imran Sheikh', email: 'platform@hireflow.demo', passwordHash, role: 'PLATFORM_ADMIN', title: 'Platform administrator', organizationId: null, isVerified: true, createdAt: ago(150) });
  // A second HR admin invited to Bluewater and not yet accepted, so the platform console shows an open
  // invitation. Its link was never sent; "Resend" in the console emails a working one.
  await ActionToken.create({ purpose: 'INVITATION', hashedToken: sha256(randomToken(32)), email: 'tom.reyes@bluewater.demo', name: 'Tom Reyes', role: 'HR_ADMIN', organizationId: otherOrg._id, invitedBy: platformAdmin._id, expiresAt: ahead(5), createdAt: ago(2) });

  type Cand = {
    name: string; email: string; headline: string; skills: string[]; phone: string; location: string;
    experience: { company: string; title: string; start: string; end?: string; description: string }[];
    education: { institution: string; degree: string; fieldOfStudy: string; level: 'BACHELOR' | 'MASTER' | 'DIPLOMA'; startYear: number; endYear: number }[];
  };
  const people: Cand[] = [
    { name: 'Zara Hussain', email: 'candidate@hireflow.demo', headline: 'Backend engineer, Node.js and MongoDB', skills: ['TypeScript', 'Node.js', 'MongoDB', 'Express', 'Docker', 'REST'], phone: '+92 300 1110001', location: 'Lahore',
      experience: [{ company: 'Indus Cloud Systems (fictional)', title: 'Backend Engineer', start: '2021-03-01', description: 'Built TypeScript and Node.js services on MongoDB; containerised with Docker.' }, { company: 'Ravi Analytics (fictional)', title: 'Junior Developer', start: '2019-07-01', end: '2021-02-01', description: 'REST APIs and reporting jobs.' }],
      education: [{ institution: 'Lahore Institute of Technology (fictional)', degree: 'BSc Computer Science', fieldOfStudy: 'Computer Science', level: 'BACHELOR', startYear: 2015, endYear: 2019 }] },
    { name: 'Hamza Tariq', email: 'hamza@hireflow.demo', headline: 'Android developer, Kotlin and Compose', skills: ['Kotlin', 'Android', 'Jetpack Compose', 'Git', 'REST'], phone: '+92 300 1110002', location: 'Islamabad',
      experience: [{ company: 'Margalla Apps (fictional)', title: 'Android Developer', start: '2020-01-01', description: 'Kotlin, Jetpack Compose, Hilt and Retrofit apps with 100k installs.' }],
      education: [{ institution: 'Capital University (fictional)', degree: 'BS Software Engineering', fieldOfStudy: 'Software Engineering', level: 'BACHELOR', startYear: 2015, endYear: 2019 }] },
    { name: 'Mariam Nadeem', email: 'mariam@hireflow.demo', headline: 'HR generalist with recruitment focus', skills: ['Recruitment', 'Onboarding', 'Employee Relations', 'HRIS', 'Excel', 'Communication'], phone: '+92 300 1110003', location: 'Karachi',
      experience: [{ company: 'Clifton Retail Group (fictional)', title: 'HR Officer', start: '2019-05-01', description: 'Ran recruitment and onboarding for 300 store staff.' }],
      education: [{ institution: 'Karachi School of Business (fictional)', degree: 'MBA Human Resource Management', fieldOfStudy: 'Human Resource Management', level: 'MASTER', startYear: 2017, endYear: 2019 }] },
    { name: 'Daniyal Shah', email: 'daniyal@hireflow.demo', headline: 'Full-stack developer', skills: ['JavaScript', 'React', 'Node.js', 'PostgreSQL', 'Docker'], phone: '+92 300 1110004', location: 'Lahore',
      experience: [{ company: 'Gulberg Digital (fictional)', title: 'Full-stack Developer', start: '2022-02-01', description: 'React front ends and Node.js APIs.' }],
      education: [{ institution: 'Punjab College of IT (fictional)', degree: 'BS Information Technology', fieldOfStudy: 'Information Technology', level: 'BACHELOR', startYear: 2017, endYear: 2021 }] },
    { name: 'Sana Iqbal', email: 'sana@hireflow.demo', headline: 'Data analyst, SQL and Power BI', skills: ['SQL', 'Power BI', 'Excel', 'Python', 'Statistics', 'Data Visualization'], phone: '+92 300 1110005', location: 'Remote',
      experience: [{ company: 'Indus Telecom (fictional)', title: 'Data Analyst', start: '2020-09-01', description: 'Dashboards and churn analysis in SQL, Python and Power BI.' }],
      education: [{ institution: 'University of Faisalabad (fictional)', degree: 'BSc Statistics', fieldOfStudy: 'Statistics', level: 'BACHELOR', startYear: 2016, endYear: 2020 }] },
    { name: 'Usman Ghani', email: 'usman@hireflow.demo', headline: 'Backend developer, Java and Spring', skills: ['Java', 'Spring Boot', 'MySQL', 'Docker', 'Kubernetes'], phone: '+92 300 1110006', location: 'Rawalpindi',
      experience: [{ company: 'Potohar Fintech (fictional)', title: 'Software Engineer', start: '2018-06-01', description: 'Payments services in Java and Spring Boot.' }],
      education: [{ institution: 'Rawalpindi Engineering College (fictional)', degree: 'BE Computer Engineering', fieldOfStudy: 'Computer Engineering', level: 'BACHELOR', startYear: 2014, endYear: 2018 }] },
    { name: 'Ayan Malik', email: 'ayan@hireflow.demo', headline: 'Mobile engineer', skills: ['Kotlin', 'Android', 'Java', 'Firebase'], phone: '+92 300 1110007', location: 'Lahore',
      experience: [{ company: 'Mall Road Studios (fictional)', title: 'Mobile Developer', start: '2021-08-01', description: 'Android apps in Kotlin and Java with Firebase.' }],
      education: [{ institution: 'Lahore Institute of Technology (fictional)', degree: 'BSc Computer Science', fieldOfStudy: 'Computer Science', level: 'BACHELOR', startYear: 2017, endYear: 2021 }] },
    { name: 'Hira Javed', email: 'hira@hireflow.demo', headline: 'People operations specialist', skills: ['Recruitment', 'Payroll', 'Performance Management', 'Labour Law', 'Excel'], phone: '+92 300 1110008', location: 'Karachi',
      experience: [{ company: 'Seaview Hospitality (fictional)', title: 'People Operations Associate', start: '2021-01-01', description: 'Payroll, performance reviews and recruitment.' }],
      education: [{ institution: 'Karachi School of Business (fictional)', degree: 'BBA Human Resources', fieldOfStudy: 'Human Resources', level: 'BACHELOR', startYear: 2016, endYear: 2020 }] },
    { name: 'Kamran Aziz', email: 'kamran@hireflow.demo', headline: 'Node.js engineer', skills: ['Node.js', 'TypeScript', 'MongoDB', 'Redis', 'AWS'], phone: '+92 300 1110009', location: 'Remote',
      experience: [{ company: 'Clove Commerce (fictional)', title: 'Senior Software Engineer', start: '2017-04-01', description: 'Node.js, TypeScript and MongoDB at scale on AWS.' }],
      education: [{ institution: 'Multan Institute of Science (fictional)', degree: 'MS Computer Science', fieldOfStudy: 'Computer Science', level: 'MASTER', startYear: 2015, endYear: 2017 }] },
    { name: 'Noor Fatima', email: 'noor@hireflow.demo', headline: 'Junior data analyst', skills: ['Excel', 'SQL', 'Tableau'], phone: '+92 300 1110010', location: 'Lahore',
      experience: [{ company: 'Lahore Insights (fictional)', title: 'Analyst Intern', start: '2024-01-01', end: '2024-12-01', description: 'Excel and SQL reporting.' }],
      education: [{ institution: 'Lahore College of Commerce (fictional)', degree: 'BS Economics', fieldOfStudy: 'Economics', level: 'BACHELOR', startYear: 2020, endYear: 2024 }] },
  ];

  const candidates: { user: Types.ObjectId; profile: CandidateProfileDoc; resumeId: Types.ObjectId; p: Cand }[] = [];
  for (const p of people) {
    const user = await User.create({ name: p.name, email: p.email, passwordHash, role: 'CANDIDATE', organizationId: null, isVerified: true, createdAt: ago(60) });
    const lines = [
      p.name, `${p.email} | ${p.phone} | ${p.location}`, 'Summary', p.headline, 'Experience',
      ...p.experience.flatMap((e) => [`${e.title} at ${e.company}`, `${fmt(e.start)} - ${e.end ? fmt(e.end) : 'Present'}`, e.description]),
      'Education', ...p.education.flatMap((e) => [e.degree, `${e.institution}, ${e.startYear} - ${e.endYear}`]),
      'Skills', p.skills.join(', '), 'Demo resume generated for HireFlow ATS. Fictional person.',
    ];
    const pdf = makePdf(lines);
    const key = newStorageKey('resumes', '.pdf');
    await storage.put(key, pdf, 'application/pdf');
    const text = lines.join('\n');
    const resume = await Resume.create({ candidateId: user._id, storageKey: key, originalFilename: `${p.name.replace(/\s+/g, '-')}-Resume.pdf`, mimeType: 'application/pdf', fileSize: pdf.length, sha256: sha256(pdf), extractedText: text, parsedData: parseResumeText(text), uploadedAt: ago(45) });
    const profile = await CandidateProfile.create({
      userId: user._id,
      referenceId: candidateReference(),
      headline: p.headline,
      summary: `${p.headline}. Based in ${p.location}.`,
      skills: p.skills,
      experience: p.experience.map((e) => ({ company: e.company, title: e.title, startDate: new Date(e.start), endDate: e.end ? new Date(e.end) : null, current: !e.end, description: e.description })),
      education: p.education,
      resumeId: resume._id,
      contactInformation: { phone: p.phone, location: p.location },
    });
    candidates.push({ user: user._id, profile, resumeId: resume._id, p });
  }

  const jobBase = { organizationId: org._id, createdBy: recruiter._id, workplaceType: 'HYBRID' as const };
  const backend = await Job.create({ ...jobBase, title: 'Backend Engineer (Node.js)', department: 'Engineering', location: 'Lahore', employmentType: 'FULL_TIME', status: 'PUBLISHED', publishedAt: ago(30), createdAt: ago(32), openings: 2,
    description: 'Design, build and operate the REST APIs behind our products. You will own services end to end: data modelling in MongoDB, testing, containerised deployment and on-call for what you ship.',
    requirements: ['Three or more years building production APIs', 'Comfort with automated testing', 'Clear written communication'],
    requiredSkills: ['TypeScript', 'Node.js', 'MongoDB', 'Docker'], niceToHaveSkills: ['Kubernetes', 'Redis', 'AWS'],
    experienceRequirements: { minYears: 3, description: 'Backend development in a product team' }, educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: ['Computer Science', 'Software Engineering'] },
    deadline: ahead(21), assignedHiringManagers: [manager._id], salaryRange: { min: 350000, max: 550000, currency: 'PKR' } });
  const android = await Job.create({ ...jobBase, title: 'Android Developer (Kotlin)', department: 'Engineering', location: 'Islamabad', employmentType: 'FULL_TIME', status: 'PUBLISHED', publishedAt: ago(20), createdAt: ago(21),
    description: 'Build our native Android app with Kotlin and Jetpack Compose. You will work with designers and backend engineers to ship accessible, fast features.',
    requirements: ['Two or more years of Android development', 'Experience with Jetpack Compose'],
    requiredSkills: ['Kotlin', 'Android', 'Jetpack Compose'], niceToHaveSkills: ['Firebase', 'REST'],
    experienceRequirements: { minYears: 2 }, educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: ['Computer Science', 'Software Engineering'] },
    deadline: ahead(30), assignedHiringManagers: [manager._id] });
  const hr = await Job.create({ ...jobBase, title: 'HR Generalist', department: 'People', location: 'Karachi', employmentType: 'FULL_TIME', workplaceType: 'ONSITE', status: 'PUBLISHED', publishedAt: ago(40), createdAt: ago(41),
    description: 'Support the full employee lifecycle: recruitment, onboarding, employee relations and HR records for a growing team.',
    requirements: ['Two years in an HR role', 'Working knowledge of Pakistani labour law'],
    requiredSkills: ['Recruitment', 'Onboarding', 'Employee Relations', 'Excel'], niceToHaveSkills: ['Payroll', 'HRIS'],
    experienceRequirements: { minYears: 2 }, educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: ['Human Resource', 'Business'] },
    deadline: ahead(10), assignedHiringManagers: [manager2._id] });
  const analyst = await Job.create({ ...jobBase, title: 'Data Analyst', department: 'Operations', location: 'Remote', employmentType: 'CONTRACT', workplaceType: 'REMOTE', status: 'PUBLISHED', publishedAt: ago(12), createdAt: ago(13),
    description: 'Turn operational data into clear dashboards and recommendations for the operations leadership team.',
    requirements: ['Strong SQL', 'A portfolio of dashboards'],
    requiredSkills: ['SQL', 'Excel', 'Power BI'], niceToHaveSkills: ['Python', 'Statistics'],
    experienceRequirements: { minYears: 1 }, educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: ['Statistics', 'Economics', 'Computer Science'] },
    deadline: ahead(14), assignedHiringManagers: [manager2._id] });
  await Job.create({ ...jobBase, title: 'Product Designer', department: 'Design', location: 'Lahore', employmentType: 'FULL_TIME', status: 'DRAFT', createdAt: ago(2),
    description: 'Shape the end-to-end experience of our recruitment products, from research to shipped interface.',
    requiredSkills: ['Figma', 'User Experience', 'User Interface'], experienceRequirements: { minYears: 3 }, educationRequirements: { minLevel: 'NONE', fieldsOfStudy: [] } });
  await Job.create({ ...jobBase, title: 'Customer Success Lead', department: 'Operations', location: 'Karachi', employmentType: 'FULL_TIME', status: 'UNPUBLISHED', publishedAt: ago(50), createdAt: ago(55),
    description: 'Lead a small team that helps customers adopt and get value from our products.', requiredSkills: ['Customer Service', 'Communication', 'Leadership'],
    experienceRequirements: { minYears: 4 }, educationRequirements: { minLevel: 'BACHELOR', fieldsOfStudy: [] } });
  await Job.create({ organizationId: otherOrg._id, createdBy: admin._id, title: 'Warehouse Supervisor', location: 'Manchester', employmentType: 'FULL_TIME', status: 'PUBLISHED', publishedAt: ago(5),
    description: 'Supervise a warehouse shift of twelve people and keep inbound and outbound flows on time. Demo vacancy of another organization.', requiredSkills: ['Leadership', 'Communication'], experienceRequirements: { minYears: 2 }, educationRequirements: { minLevel: 'NONE', fieldsOfStudy: [] } });

  const actorFor: Record<string, Types.ObjectId> = { recruiter: recruiter._id, manager: manager._id, manager2: manager2._id };
  const byEmail = (email: string) => candidates.find((c) => c.p.email === email)!;
  async function application(email: string, job: typeof backend, path: [ApplicationStatus, number, keyof typeof actorFor | 'candidate', string?][]) {
    const c = byEmail(email);
    const prof = c.profile.toObject();
    const history = path.map(([to, daysAgo, who, reason], i) => ({
      from: i === 0 ? null : path[i - 1][0], to, at: ago(daysAgo), reason,
      changedBy: who === 'candidate' ? c.user : actorFor[who], changedByRole: who === 'candidate' ? 'CANDIDATE' : who === 'recruiter' ? 'RECRUITER' : 'HIRING_MANAGER',
      automatic: to === 'INTERVIEW_SCHEDULED' || to === 'INTERVIEW_COMPLETED',
    }));
    const last = path[path.length - 1];
    const status = last[0];
    const decision = ['OFFERED', 'HIRED', 'REJECTED'].includes(status) ? { outcome: status, decidedBy: history[history.length - 1].changedBy, decidedAt: ago(last[1]), justification: last[3] } : undefined;
    return Application.create({
      organizationId: org._id, candidateId: c.user, jobId: job._id, resumeId: c.resumeId, status, statusHistory: history, decision,
      profileSnapshot: { headline: prof.headline, skills: prof.skills, education: prof.education, experience: prof.experience },
      screeningData: computeMatch({ skills: prof.skills, experience: prof.experience, education: prof.education }, job),
      coverLetter: 'I would like to be considered for this role. (Demo application.)',
      appliedAt: ago(path[0][1]), createdAt: ago(path[0][1]), updatedAt: ago(last[1]), version: path.length - 1,
    });
  }

  const zaraBackend = await application('candidate@hireflow.demo', backend, [['APPLIED', 18, 'candidate'], ['UNDER_REVIEW', 16, 'recruiter'], ['SHORTLISTED', 14, 'recruiter', 'Skills and experience match the core requirements'], ['INTERVIEW_SCHEDULED', 13, 'recruiter', 'Interview round 1 scheduled']]);
  const kamranBackend = await application('kamran@hireflow.demo', backend, [['APPLIED', 25, 'candidate'], ['UNDER_REVIEW', 23, 'recruiter'], ['SHORTLISTED', 21, 'recruiter'], ['INTERVIEW_SCHEDULED', 20, 'recruiter', 'Interview round 1 scheduled'], ['INTERVIEW_COMPLETED', 15, 'manager', 'Interview round 1 completed'], ['OFFERED', 8, 'manager', 'Panel scores averaged 4.4; strongest system design evidence of all candidates']]);
  await application('daniyal@hireflow.demo', backend, [['APPLIED', 9, 'candidate'], ['UNDER_REVIEW', 7, 'recruiter']]);
  await application('usman@hireflow.demo', backend, [['APPLIED', 11, 'candidate'], ['UNDER_REVIEW', 10, 'recruiter'], ['REJECTED', 6, 'recruiter', 'Core stack experience is in Java/Spring rather than Node.js; encouraged to apply for future Java roles']]);
  await application('ayan@hireflow.demo', backend, [['APPLIED', 3, 'candidate']]);
  const hamzaAndroid = await application('hamza@hireflow.demo', android, [['APPLIED', 15, 'candidate'], ['UNDER_REVIEW', 14, 'recruiter'], ['SHORTLISTED', 12, 'manager', 'Shipped Compose apps in production']]);
  await application('ayan@hireflow.demo', android, [['APPLIED', 6, 'candidate'], ['UNDER_REVIEW', 4, 'recruiter']]);
  await application('mariam@hireflow.demo', hr, [['APPLIED', 35, 'candidate'], ['UNDER_REVIEW', 33, 'recruiter'], ['SHORTLISTED', 30, 'recruiter'], ['INTERVIEW_SCHEDULED', 28, 'recruiter'], ['INTERVIEW_COMPLETED', 24, 'manager2'], ['OFFERED', 20, 'manager2', 'Clear evidence of running end-to-end recruitment'], ['HIRED', 17, 'manager2', 'Offer accepted']]);
  const hiraHr = await application('hira@hireflow.demo', hr, [['APPLIED', 20, 'candidate'], ['UNDER_REVIEW', 18, 'recruiter'], ['SHORTLISTED', 16, 'recruiter'], ['INTERVIEW_SCHEDULED', 15, 'recruiter'], ['INTERVIEW_COMPLETED', 9, 'manager2', 'Interview round 1 completed']]);
  await application('sana@hireflow.demo', analyst, [['APPLIED', 8, 'candidate'], ['UNDER_REVIEW', 6, 'recruiter'], ['SHORTLISTED', 4, 'manager2', 'Power BI portfolio covers the role']]);
  await application('noor@hireflow.demo', analyst, [['APPLIED', 5, 'candidate']]);
  await application('candidate@hireflow.demo', analyst, [['APPLIED', 2, 'candidate'], ['WITHDRAWN', 1, 'candidate', 'Focusing on engineering roles']]);

  const iv = async (app: typeof zaraBackend, job: typeof backend, when: Date, status: 'SCHEDULED' | 'COMPLETED', interviewers: Types.ObjectId[], type: 'VIDEO' | 'TECHNICAL' | 'ONSITE' | 'HR', title: string) =>
    Interview.create({ organizationId: org._id, applicationId: app._id, jobId: job._id, candidateId: app.candidateId, round: 1, title, interviewers, scheduledAt: when, duration: 60, interviewType: type,
      meetingUrl: type === 'VIDEO' || type === 'TECHNICAL' ? 'https://meet.example.com/hireflow-demo' : undefined, location: type === 'ONSITE' || type === 'HR' ? 'Northwind office, meeting room 2' : undefined,
      status, completedAt: status === 'COMPLETED' ? when : undefined, scheduledBy: recruiter._id, criteria: DEFAULT_RUBRIC.map((c) => ({ ...c })),
      questions: ['Tell us about a system you designed end to end. What trade-offs did you make?', 'How do you test code that depends on a database?', 'Describe a time you disagreed with a teammate and how it was resolved.'] });
  await iv(zaraBackend, backend, ahead(2, 11), 'SCHEDULED', [manager._id, recruiter._id], 'TECHNICAL', 'Technical interview');
  const kamranIv = await iv(kamranBackend, backend, ago(15), 'COMPLETED', [manager._id, recruiter._id], 'TECHNICAL', 'Technical interview');
  const hiraIv = await iv(hiraHr, hr, ago(9), 'COMPLETED', [manager2._id, recruiter._id], 'HR', 'Competency interview');
  void hamzaAndroid;

  const scores = (vals: number[], notes: string[]) => DEFAULT_RUBRIC.map((c, i) => ({ criterionKey: c.key, score: vals[i], comment: notes[i] }));
  await Evaluation.create({ organizationId: org._id, interviewId: kamranIv._id, applicationId: kamranBackend._id, interviewerId: manager._id, criteria: DEFAULT_RUBRIC.map(({ key, label }) => ({ key, label })),
    scores: scores([5, 4, 5, 4, 4], ['Designed a rate limiter with clear reasoning about storage and failure modes.', 'Structured answers; checked understanding before diving in.', 'Broke the caching problem into steps and tested edge cases aloud.', 'Six years on Node.js services similar to ours.', 'Strong MongoDB indexing knowledge shown in the exercise.']),
    comments: 'Clear evidence across all criteria; the design exercise was the strongest of the panel so far.', recommendation: 'ADVANCE', status: 'SUBMITTED', overallScore: 4.4, submittedAt: ago(15) });
  await Evaluation.create({ organizationId: org._id, interviewId: kamranIv._id, applicationId: kamranBackend._id, interviewerId: recruiter._id, criteria: DEFAULT_RUBRIC.map(({ key, label }) => ({ key, label })),
    scores: scores([4, 5, 4, 5, 4], ['Explained past architecture accurately when probed.', 'Concise, listened well, asked good questions about the team.', 'Reasonable approach; needed one prompt on pagination.', 'Experience maps closely to the role responsibilities.', 'Comfortable with the deployment questions.']),
    comments: 'Consistent, well-supported answers; motivated by the product and the on-call model.', recommendation: 'ADVANCE', status: 'SUBMITTED', overallScore: 4.4, submittedAt: ago(14) });
  await Evaluation.create({ organizationId: org._id, interviewId: hiraIv._id, applicationId: hiraHr._id, interviewerId: recruiter._id, criteria: DEFAULT_RUBRIC.map(({ key, label }) => ({ key, label })),
    scores: scores([3, 4, 3, 4, 4], ['Knows payroll basics; less depth on HRIS configuration.', 'Clear and warm communication with structure.', 'Handled the grievance scenario sensibly with one prompt.', 'Two years of directly relevant HR operations work.', 'Good grasp of onboarding and labour law basics.']),
    comments: 'Solid generalist; would benefit from support on HR systems.', recommendation: 'HOLD', status: 'SUBMITTED', overallScore: 3.6, submittedAt: ago(8) });
  // Omar has not submitted his evaluation for Hira's interview: demonstrates the independence rule.

  const apps = await Application.find({ organizationId: org._id }).lean();
  const logs = apps.flatMap((a) =>
    a.statusHistory.map((h, i) => ({
      organizationId: org._id, actorId: h.changedBy, actorRole: h.changedByRole,
      action: i === 0 ? 'application.created' : ['OFFERED', 'HIRED', 'REJECTED'].includes(h.to) ? 'application.decision_recorded' : h.to === 'WITHDRAWN' ? 'application.withdrawn' : 'application.status_changed',
      resourceType: 'Application', resourceId: a._id, previousValues: h.from ? { status: h.from } : null, newValues: { status: h.to, reason: h.reason ?? null },
      metadata: { seeded: true, humanDecision: !h.automatic }, timestamp: h.at,
    })),
  );
  await AuditLog.insertMany(logs);
  await AuditLog.insertMany([
    { organizationId: org._id, actorId: recruiter._id, actorRole: 'RECRUITER', action: 'job.published', resourceType: 'Job', resourceId: analyst._id, newValues: { status: 'PUBLISHED' }, metadata: { seeded: true }, timestamp: ago(12) },
    { organizationId: org._id, actorId: recruiter._id, actorRole: 'RECRUITER', action: 'interview.scheduled', resourceType: 'Interview', resourceId: zaraBackend._id, metadata: { seeded: true }, timestamp: ago(13) },
    { organizationId: org._id, actorId: manager._id, actorRole: 'HIRING_MANAGER', action: 'evaluation.submitted', resourceType: 'Evaluation', metadata: { seeded: true }, timestamp: ago(15) },
  ]);
  await Notification.insertMany([
    { userId: byEmail('candidate@hireflow.demo').user, title: 'Interview scheduled', message: 'Your technical interview for Backend Engineer (Node.js) is booked. Details are in My applications.', type: 'INTERVIEW_SCHEDULED', link: `/my/applications/${zaraBackend._id}`, createdAt: ago(13) },
    { userId: byEmail('candidate@hireflow.demo').user, title: 'Application update: Shortlisted', message: 'Good news: you have been shortlisted for Backend Engineer (Node.js).', type: 'APPLICATION_STATUS_CHANGED', link: `/my/applications/${zaraBackend._id}`, createdAt: ago(14), isRead: true },
    { userId: recruiter._id, title: 'New application', message: 'A new application arrived for Backend Engineer (Node.js).', type: 'APPLICATION_SUBMITTED', link: '/applications', createdAt: ago(3) },
    { userId: manager2._id, title: 'Evaluation pending', message: 'Submit your evaluation for the HR Generalist competency interview.', type: 'SYSTEM', link: `/interviews/${hiraIv._id}`, createdAt: ago(9) },
  ]);

  console.log('Demo data created (all people and organizations are fictional).');
  console.log(`Password for every demo account: ${DEMO_PASSWORD}`);
  console.log('  Platform admin  platform@hireflow.demo  (organizations and their HR admins)');
  console.log('  HR admin        admin@hireflow.demo');
  console.log('  Recruiter       recruiter@hireflow.demo');
  console.log('  Hiring manager  manager@hireflow.demo  (Engineering)');
  console.log('  Hiring manager  manager2@hireflow.demo (People and Operations)');
  console.log('  Candidate       candidate@hireflow.demo');
  console.log(`Database: ${env.MONGODB_URI.replace(/\/\/[^@]*@/, '//***@')}`);
  await mongoose.disconnect();
}

function fmt(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
