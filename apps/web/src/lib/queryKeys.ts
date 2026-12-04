export const qk = {
  me: ['me'] as const,
  org: ['organization'] as const,
  users: (params?: object) => ['users', params ?? {}] as const,
  jobs: (params?: object) => ['jobs', params ?? {}] as const,
  job: (id: string) => ['job', id] as const,
  applications: (params?: object) => ['applications', params ?? {}] as const,
  application: (id: string) => ['application', id] as const,
  candidates: (params?: object) => ['candidates', params ?? {}] as const,
  candidate: (id: string) => ['candidate', id] as const,
  myProfile: ['my-profile'] as const,
  myResumes: ['my-resumes'] as const,
  interviews: (params?: object) => ['interviews', params ?? {}] as const,
  interview: (id: string) => ['interview', id] as const,
  evaluations: (params?: object) => ['evaluations', params ?? {}] as const,
  notifications: (params?: object) => ['notifications', params ?? {}] as const,
  analytics: (name: string, params?: object) => ['analytics', name, params ?? {}] as const,
  audit: (params?: object) => ['audit', params ?? {}] as const,
  platformOrgs: (params?: object) => ['platform', 'organizations', params ?? {}] as const,
  platformOrg: (id: string) => ['platform', 'organization', id] as const,
};

/** Which cached queries a server change event makes stale. */
export function keysForEvent(resource: string): string[][] {
  switch (resource) {
    case 'application':
      return [['applications'], ['application'], ['candidates'], ['candidate'], ['analytics'], ['jobs'], ['job'], ['interviews']];
    case 'interview':
      return [['interviews'], ['interview'], ['application'], ['applications'], ['analytics'], ['candidate']];
    case 'evaluation':
      return [['evaluations'], ['interview'], ['interviews'], ['application']];
    case 'job':
      return [['jobs'], ['job'], ['analytics']];
    case 'candidate':
      return [['candidates'], ['candidate'], ['application'], ['applications'], ['my-profile'], ['my-resumes']];
    case 'notification':
      return [['notifications']];
    case 'organization':
      return [['organization'], ['me']];
    case 'user':
      return [['users'], ['me']];
    default:
      return [];
  }
}
