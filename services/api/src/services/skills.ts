/**
 * Skill vocabulary and normalisation shared by resume parsing and matching.
 * Deterministic and inspectable: no learned weights, no hidden features.
 */
const SYNONYMS: Record<string, string> = {
  js: 'javascript',
  ecmascript: 'javascript',
  ts: 'typescript',
  node: 'node.js',
  nodejs: 'node.js',
  'node js': 'node.js',
  reactjs: 'react',
  'react.js': 'react',
  'react js': 'react',
  vuejs: 'vue',
  'vue.js': 'vue',
  angularjs: 'angular',
  'next.js': 'nextjs',
  'next js': 'nextjs',
  'express.js': 'express',
  expressjs: 'express',
  postgres: 'postgresql',
  psql: 'postgresql',
  mongo: 'mongodb',
  k8s: 'kubernetes',
  'amazon web services': 'aws',
  gcp: 'google cloud',
  'google cloud platform': 'google cloud',
  ml: 'machine learning',
  ai: 'artificial intelligence',
  'c sharp': 'c#',
  csharp: 'c#',
  golang: 'go',
  py: 'python',
  'ms excel': 'excel',
  'microsoft excel': 'excel',
  hrm: 'human resource management',
  hris: 'hr information systems',
  'ci cd': 'ci/cd',
  cicd: 'ci/cd',
  'rest api': 'rest',
  'restful apis': 'rest',
  'restful api': 'rest',
  'rest apis': 'rest',
  tailwindcss: 'tailwind css',
  tailwind: 'tailwind css',
  'jetpack compose': 'jetpack compose',
  compose: 'jetpack compose',
  ux: 'user experience',
  ui: 'user interface',
};

/** Known skills used to spot skills inside free-text resumes. */
export const SKILL_DICTIONARY = [
  'javascript', 'typescript', 'python', 'java', 'kotlin', 'swift', 'go', 'rust', 'c', 'c++', 'c#', 'php', 'ruby', 'scala', 'r', 'sql',
  'html', 'css', 'react', 'vue', 'angular', 'svelte', 'nextjs', 'node.js', 'express', 'nestjs', 'django', 'flask', 'fastapi', 'spring boot',
  'laravel', 'rails', '.net', 'graphql', 'rest', 'grpc', 'mongodb', 'postgresql', 'mysql', 'redis', 'elasticsearch', 'dynamodb', 'firebase',
  'aws', 'azure', 'google cloud', 'docker', 'kubernetes', 'terraform', 'ansible', 'linux', 'git', 'github actions', 'jenkins', 'ci/cd',
  'android', 'ios', 'jetpack compose', 'flutter', 'react native', 'tailwind css', 'figma', 'user experience', 'user interface',
  'machine learning', 'deep learning', 'data analysis', 'data visualization', 'pandas', 'numpy', 'tensorflow', 'pytorch', 'power bi', 'tableau', 'excel',
  'statistics', 'nlp', 'computer vision', 'microservices', 'system design', 'testing', 'jest', 'vitest', 'cypress', 'playwright', 'selenium',
  'agile', 'scrum', 'kanban', 'jira', 'project management', 'product management', 'stakeholder management', 'communication', 'leadership',
  'recruitment', 'talent acquisition', 'onboarding', 'payroll', 'employee relations', 'performance management', 'compensation and benefits',
  'human resource management', 'hr information systems', 'labour law', 'training and development', 'interviewing', 'sourcing',
  'accounting', 'financial analysis', 'budgeting', 'sales', 'marketing', 'seo', 'content writing', 'customer service', 'negotiation',
  'security', 'penetration testing', 'networking', 'devops', 'sre', 'observability', 'prometheus', 'grafana', 'kafka', 'rabbitmq',
];

export function normalizeSkill(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^a-z0-9+#./\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-.\s]+|[-.\s]+$/g, '');
  return SYNONYMS[cleaned] ?? cleaned;
}

export function normalizeSkills(list: string[]): string[] {
  return [...new Set(list.map(normalizeSkill).filter((s) => s.length > 0))];
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Finds dictionary skills (and synonyms) mentioned in free text. */
export function findSkillsInText(text: string): string[] {
  const lower = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `;
  const found = new Set<string>();
  const candidates = [...SKILL_DICTIONARY, ...Object.keys(SYNONYMS)];
  for (const term of candidates) {
    if (term.length <= 1) continue; // single letters (c, r) are too ambiguous in prose
    const re = new RegExp(`(^|[^a-z0-9+#])${escapeRe(term)}(?=$|[^a-z0-9+#])`, 'i');
    if (re.test(lower)) found.add(SYNONYMS[term] ?? term);
  }
  return [...found];
}
