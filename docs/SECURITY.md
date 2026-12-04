# Security

HireFlow holds personal data about job seekers (contact details, work history, resumes) and records
decisions that affect their lives. This page describes how that data is protected and how to report a
problem. The ethical side (bias, matching limits, human decisions) is covered in
[Ethics-and-Privacy.docx](Ethics-and-Privacy.docx).

## Reporting a vulnerability

Please report security issues privately through GitHub's **Report a vulnerability** (Security
advisories) on this repository rather than in a public issue. Include the steps to reproduce and the
impact you observed. Do not test against data that is not yours; the seeded demo data is fictional
and is the right target.

## Authentication and sessions

- Passwords are hashed with bcrypt (cost 12) and must be at least 10 characters with upper and lower
  case letters and a number. Login takes the same time and returns the same message whether the
  email exists or not.
- Access tokens are JWTs signed with `JWT_ACCESS_SECRET` and expire after 15 minutes.
- Refresh tokens are random 256-bit values. Only their SHA-256 hash is stored. They rotate on every
  use; presenting an already-rotated token revokes every session in its family (the token was
  copied), so a stolen refresh token stops working as soon as either party uses it.
- The web refresh token is an HttpOnly, Secure (in production), SameSite=Strict cookie scoped to
  `/api/v1/auth`; JavaScript can never read it. The access token lives only in memory.
- On Android, tokens are encrypted with an AES-GCM key generated inside the Android Keystore and the
  app's data is excluded from cloud backup and device transfer.
- Email verification, password reset and staff invitation links are random single-use tokens, stored
  hashed, that expire (48 hours, 1 hour and 7 days). Resetting or changing a password signs out every
  other session. "Forgot password" answers the same way for every address.
- Credential endpoints are rate-limited (30 requests per 15 minutes per client by default), the rest
  of the API at 600.

## Authorization

- A platform admin belongs to no organization. It creates organizations and manages their HR admins
  and nothing else: its token is refused on every recruitment endpoint by a default-deny check in the
  authentication middleware, so it sees counts, never candidates, applications or evaluations. Its
  actions are written to the audit log of the organization they affect, where that organization's HR
  admins can read them. Platform accounts are never created through the API.
- Roles: HR admin, recruiter, hiring manager, candidate. Every route declares the roles it accepts,
  and every service applies the finer rules: staff only see records of their own organization, hiring
  managers only vacancies they are assigned to, candidates only their own records.
- Records outside the caller's scope return 404, not 403, so their existence is not disclosed.
- Staff accounts cannot be created by public registration; they come from invitations by an HR admin
  (or from the demo seed).
- Clients hide actions a role cannot take, but that is presentation only. The API is the control, and
  the integration tests exercise it directly (for example a hiring manager moving an application on a
  vacancy they are not assigned to, a candidate changing a stage, cross-organization reads).

## Candidate data

- **Resumes** are accepted only if their bytes are a real PDF or DOCX, up to 5 MB, and are stored in a
  private directory or a private S3 bucket under random keys. They are never served from a public
  path. A download is authorised per request and returns a link signed with HMAC-SHA256
  (`FILE_URL_SECRET`) or an S3 presigned URL, valid for five minutes.
- **Blind screening** (an organization setting, on by default in the demo): during Applied and Under
  review, staff see a reference id instead of the name, and no email, phone, links or resume file.
  Search does not match on hidden names. Revealing identity early requires an HR admin or recruiter to
  give a reason, and is audited.
- **Candidates see** their status, history and interviews, but never internal notes, match scores,
  evaluation ratings or decision justifications.
- **Retention**: when every application that used a resume has been closed (hired, rejected or
  withdrawn) for `RETENTION_DAYS` (365 by default), the file and its extracted text are deleted. The
  decision history stays for accountability.
- **Erasure**: a candidate can delete their account from their settings. Resume files and extracted
  text are deleted, open applications are withdrawn and their interviews cancelled, the profile and
  application snapshots are emptied, and the account is anonymised. The minimal decision history that
  remains is no longer linked to a name or email.

## Auditing and logging

- Sensitive actions are written to the audit log with actor, role, previous and new values, IP address
  and user agent: sign-ins and failures, invitations, role changes, vacancy lifecycle, every stage
  change and decision, identity reveals, resume uploads, downloads and deletions, evaluations,
  organization settings, retention purges and account deletion. HR admins can read it; nobody can
  edit it through the API.
- Logs are structured (Pino). Passwords, password hashes, tokens, cookies and authorization headers
  are redacted before anything is written.

## Transport and headers

- Production expects HTTPS in front of the API (the provided nginx image or your own proxy, with
  `TRUST_PROXY` set). Helmet sets the security headers; CORS allows only `CORS_ORIGINS`.
- An Android build for a deployed backend (`HIREFLOW_API_BASE_URL` set to an `https://` URL) allows
  cleartext HTTP to no host. Only a build whose API base URL is a local development host (the default,
  `http://10.0.2.2:4000`, used by debug builds and the emulator demo) gets a network security config
  that permits HTTP, and then only to `10.0.2.2`, `localhost` and `127.0.0.1`.
- The API refuses to start in production with the development secrets or with secrets shorter than
  32 characters.

## Secrets and the supply chain

- No secret is committed. `.env` is ignored; `.env.example` documents every variable with safe
  development defaults. Keystores (`*.jks`, `*.keystore`) are ignored.
- The Android signing key lives only in GitHub Actions secrets (`ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). The release workflow
  decodes it to the runner's temporary directory and deletes it at the end.
- Every third-party GitHub Action is pinned to a full commit SHA, and every workflow declares
  least-privilege `permissions`. Only the release job can write releases; only the container job can
  write packages.

## Android updates

The updater installs nothing silently. It only considers the latest **stable** GitHub release (never
drafts or prereleases), and it accepts a downloaded APK only if:

1. its SHA-256 equals the value in the release's `release-manifest.json`;
2. its package name is the app's own and its version code is the one announced, and higher than the
   installed one;
3. it is signed by the same certificate as the installed app.

Installation then goes through Android's PackageInstaller, which always asks the user to confirm.
Android itself refuses an update signed by a different key, so a compromised download location cannot
replace the app. The release workflow publishes a release only after every asset has been uploaded
to a draft and downloaded again for byte-for-byte verification, so a half-published release is never
visible to the updater.
