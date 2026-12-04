import type { Role } from '../domain/constants.js';

/** Where each role lands after sign-in; both clients use this for role-based redirection. */
export function getCandidateRedirect(role: Role): string {
  switch (role) {
    case 'CANDIDATE':
      return '/my';
    case 'PLATFORM_ADMIN':
      return '/platform';
    case 'HIRING_MANAGER':
      return '/dashboard';
    default:
      return '/dashboard';
  }
}
