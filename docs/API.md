# API

The HireFlow API is a JSON REST API under `/api/v1`. The web app and the Android app use exactly the
same endpoints. The authoritative contract is
[packages/contracts/openapi.yaml](../packages/contracts/openapi.yaml) (OpenAPI 3.1, 74 operations);
a running API serves it with Swagger UI at `/api/v1/docs` and as JSON at `/api/v1/openapi.json`.
This page explains the conventions and lists the endpoints by area.

## Conventions

**Authentication.** Send `Authorization: Bearer <accessToken>`. Access tokens are JWTs that expire
after 15 minutes. Sign in with `POST /auth/login`; renew with `POST /auth/refresh`.

- Web: the refresh token is set as the `hf_refresh` cookie (HttpOnly, Secure in production,
  SameSite=Strict, path `/api/v1/auth`) and never appears in JSON.
- Android: send `X-Client-Type: android` on auth calls; the refresh token is returned in the body as
  `refreshToken` and sent back in the body of `/auth/refresh` and `/auth/logout`.

Refresh tokens rotate on every use. Presenting an already-used refresh token revokes the whole session
family (it means the token was copied), and the user must sign in again.

**Responses.** Success is `{ "data": ... }`; lists add `"meta": { "page", "pageSize", "total",
"totalPages" }`. Lists accept `page` (from 1) and `pageSize` (default 20, at most 100), plus filters
and `sort` documented per endpoint.

**Errors.** Every error is

```json
{ "error": { "code": "STALE_VERSION", "message": "A sentence a person can act on.", "details": {} } }
```

| Status | Codes |
| --- | --- |
| 400 | `BAD_REQUEST`, `FILE_REQUIRED`, `UPLOAD_ERROR`, `INVALID_TOKEN` (expired or used invitation, reset or verification link) |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED` (refresh and retry), `SESSION_EXPIRED`, `SESSION_REUSED` (sign in again) |
| 403 | `FORBIDDEN`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_DISABLED`, `BLIND_SCREENING` (identity or resume hidden in initial review) |
| 404 | `NOT_FOUND` (also returned for records outside the caller's organization or scope) |
| 409 | `LAST_HR_ADMIN`, `CONFLICT`, `DUPLICATE`, `EMAIL_TAKEN`, `DUPLICATE_APPLICATION`, `DEADLINE_PASSED`, `INVALID_TRANSITION`, `INVALID_JOB_TRANSITION`, `INVALID_STAGE`, `STALE_VERSION`, `INTERVIEW_REQUIRED`, `SCHEDULE_CONFLICT`, `EVALUATION_LOCKED`, `RESUME_LIMIT`, `RESUME_IN_USE` |
| 413 / 415 | `PAYLOAD_TOO_LARGE` (over 5 MB), `UNSUPPORTED_MEDIA_TYPE` (not a real PDF or DOCX) |
| 422 | `VALIDATION_ERROR` (with field details), `REASON_REQUIRED`, `EVIDENCE_REQUIRED`, `INCOMPLETE_EVALUATION` |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` (no internals are exposed) |

**Concurrency.** Applications carry a `version`. Send it as `expectedVersion` when changing a stage;
if someone else changed the application first you get `409 STALE_VERSION` with the current status and
version, and nothing is written.

**Rate limits.** 600 requests per 15 minutes per client for the API, 30 per 15 minutes for credential
endpoints (login, register, password reset, invitation acceptance). Both are configurable.

**Roles.** `HR_ADMIN`, `RECRUITER`, `HIRING_MANAGER` (staff, always inside one organization),
`CANDIDATE`, and `PLATFORM_ADMIN`, which belongs to no organization and manages organizations and their
HR admins. A platform admin's token is accepted only on `/platform/*`, `/auth/*`, `/users/me`,
`/notifications` and the event stream; every other endpoint answers 403 before any service runs.
Every rule below is checked on the server; hiding a button in a client is never the control.

## Endpoints

### Auth

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Candidates only; staff join by invitation |
| POST | `/auth/login` | Public | Same message for an unknown email and a wrong password |
| POST | `/auth/refresh` | Public | Rotates the refresh session |
| POST | `/auth/logout` | Public | Revokes the current session |
| POST | `/auth/forgot-password` | Public | Always 202, whether or not the email exists |
| POST | `/auth/reset-password` | Public | Single-use token, one hour; signs out every session |
| POST | `/auth/verify-email` | Public | Single-use token |
| POST | `/auth/resend-verification` | Signed in | |
| POST | `/auth/accept-invitation` | Public | Sets name and password for an invited staff member |
| POST | `/auth/change-password` | Signed in | Signs out other sessions |

### Users and organization

| Method | Path | Who |
| --- | --- | --- |
| GET | `/users/me` | Anyone signed in |
| GET | `/users` | Staff (their organization) |
| POST | `/users/invitations` | HR admin |
| GET, PATCH | `/users/{id}` | Self-service name and title; HR admins may change role or deactivate |
| GET | `/organization` | Staff |
| PATCH | `/organization` | HR admin: name, IANA timezone, blind screening |

### Vacancies

| Method | Path | Who |
| --- | --- | --- |
| GET | `/jobs` | Staff see their organization's vacancies (hiring managers only assigned ones); candidates see published ones |
| GET | `/jobs/departments` | Anyone signed in |
| GET | `/jobs/{id}` | As above |
| POST | `/jobs` | HR admin, recruiter (creates a draft) |
| PATCH | `/jobs/{id}` | HR admin, recruiter |
| POST | `/jobs/{id}/publish`, `/unpublish`, `/archive` | HR admin, recruiter |
| DELETE | `/jobs/{id}` | Deletes an unused draft; anything with applications is archived instead |

### Candidates and resumes

| Method | Path | Who |
| --- | --- | --- |
| GET, PATCH | `/candidates/me` | Candidate |
| DELETE | `/candidates/me` | Candidate: erases resumes and profile, withdraws open applications, closes the account |
| GET | `/candidates` | Staff: candidates who applied to vacancies they can access |
| GET | `/candidates/{id}` | Staff within scope (blind fields removed where applicable) |
| GET | `/candidates/{id}/resume` | Staff within scope, identity visible |
| POST | `/resumes/upload` | Candidate: multipart `file`, PDF or DOCX up to 5 MB; returns the parsed fields for review |
| GET | `/resumes/mine` | Candidate |
| GET, DELETE | `/resumes/{id}` | Owner |
| GET | `/resumes/{id}/download` | Owner, or staff within scope; returns `{ url, expiresIn }` with a link valid for five minutes |
| GET | `/files/{token}` | Holder of a valid signed link |

### Applications

| Method | Path | Who |
| --- | --- | --- |
| GET | `/applications` | Staff (scoped, blind fields removed where applicable); candidates (their own) |
| POST | `/applications` | Candidate with a verified email (when required) |
| GET | `/applications/{id}` | Staff within scope; the candidate who owns it (without internal notes, scores or reasons) |
| PATCH | `/applications/{id}/status` | Staff by role (below) |
| POST | `/applications/{id}/withdraw` | The candidate |
| POST | `/applications/{id}/reveal-identity` | HR admin, recruiter: needs a reason, audited |
| POST | `/applications/{id}/screening/recompute` | Staff within scope |

Stage changes:

```json
PATCH /api/v1/applications/665f.../status
{ "status": "OFFERED", "reason": "Panel agreed after reviewing the work sample", "expectedVersion": 4 }
```

- HR admins and recruiters may move to any stage except Withdrawn. Hiring managers, on vacancies
  assigned to them, may move to Shortlisted, the interview stages, Offered, Hired and Rejected.
- Allowed transitions are in `services/api/src/domain/pipeline.ts`; anything else is
  `409 INVALID_TRANSITION` with the allowed targets in `details.allowed`.
- **Offered, Hired and Rejected are final decisions and need a `reason` of at least five characters**
  (`422 REASON_REQUIRED` otherwise). It is stored as the decision's justification, in the history and
  in the audit log, and is never shown to the candidate.
- Interview scheduled and Interview completed are reached by scheduling and completing an interview.

### Interviews and evaluations

| Method | Path | Who |
| --- | --- | --- |
| GET | `/interviews` | Staff (scoped; hiring managers see their own panels); candidates see theirs |
| POST | `/interviews` | HR admin, recruiter, assigned hiring manager: books a round, notifies the candidate and the panel |
| GET | `/interviews/{id}` | As above |
| PATCH | `/interviews/{id}` | Reschedule, change the panel, complete, mark no-show or cancel |
| DELETE | `/interviews/{id}` | Cancels (records are never hard-deleted) |
| GET | `/evaluations?interviewId=` | Panel members: colleagues' ratings stay hidden until you submit your own |
| POST | `/evaluations` | Panel member: draft or submit, one per interviewer per interview |
| GET, PATCH | `/evaluations/{id}` | The author, until submitted; submitted evaluations are locked |

An evaluation scores each rubric criterion from 1 to 5 and requires written evidence for every score.

### Platform administration

| Method | Path | Who |
| --- | --- | --- |
| GET | `/platform/organizations` | Platform admin: organizations with HR admin, staff, vacancy and application counts |
| POST | `/platform/organizations` | Platform admin: create an organization and invite its first HR admin (nothing is created if the email is taken) |
| GET | `/platform/organizations/{id}` | Platform admin: HR admins and open HR admin invitations |
| POST | `/platform/organizations/{id}/hr-admins` | Platform admin: invite an HR admin (link valid for 7 days) |
| POST | `/platform/invitations/{id}/resend` | Platform admin: send a fresh link; the earlier one stops working |
| DELETE | `/platform/invitations/{id}` | Platform admin: revoke; the link never works again |
| PATCH | `/platform/hr-admins/{id}` | Platform admin: deactivate (signs out every session) or reactivate; `409 LAST_HR_ADMIN` keeps one active HR admin |
| GET | `/auth/invitation?token=` | Holder of an invitation link: the invitee's email, name, role and organization, to prefill acceptance |

### Notifications, analytics, audit, system

| Method | Path | Who |
| --- | --- | --- |
| GET | `/notifications` | Anyone signed in (their own) |
| PATCH | `/notifications/{id}/read`, POST `/notifications/read-all` | Owner |
| GET | `/analytics/overview`, `/recruitment-pipeline`, `/jobs`, `/hiring`, `/activity` | HR admin, recruiter (organization), hiring manager (assigned vacancies). Every figure is computed from records at request time |
| GET | `/audit` | HR admin |
| GET | `/events/stream` | Anyone signed in: Server-Sent Events, filtered to what the caller may see |
| GET | `/health` | Public: liveness and database connectivity |
| GET | `/dev/mailbox` | Development only: emails that would have been sent |

## Example session

```bash
API=http://localhost:4000/api/v1
TOKEN=$(curl -s -X POST $API/auth/login -H 'content-type: application/json' -H 'x-client-type: android' \
  -d '{"email":"recruiter@hireflow.demo","password":"HireFlow@Demo1"}' | jq -r .data.accessToken)
curl -s "$API/applications?status=UNDER_REVIEW&pageSize=5" -H "authorization: Bearer $TOKEN" | jq '.data[].candidate'
```

The demo password works only against a database seeded with the fictional demo data.
