# Architecture

HireFlow ATS is one product with two clients and one backend. The React web app and the native
Android app call the same versioned REST API, which is the only component that talks to MongoDB and
to resume storage. There is no second backend, no client-side database of record and no per-client
business logic: every rule that matters (who may see what, which stage may follow which, what a
decision must carry) is enforced on the server.

```text
   Web (React + TypeScript)            Android (Kotlin + Jetpack Compose)
   TanStack Query cache                ViewModels + StateFlow, repositories
   SSE change feed (fetch stream)      SSE change feed (foreground), WorkManager (background)
              \                                   /
               \        HTTPS, JSON, /api/v1     /
                +--------------+----------------+
                               |
                 Express API (Node.js 22, TypeScript)
       routes -> middleware (auth, RBAC, validation, rate limit) -> controllers -> services
                               |                       |
                            MongoDB             Private file storage
                    (users, jobs, applications,  (directory, MongoDB or S3,
                     interviews, evaluations,     reached only through
                     notifications, audit logs)   short-lived signed links)
```

## Repository

| Path | Contents |
| --- | --- |
| `services/api` | The Express API: `config` (validated environment, logger, database), `domain` (constants and the pipeline state machine), `models` (Mongoose schemas), `validators` (Zod), `middleware`, `services` (all business rules), `controllers` (HTTP only), `routes`, `jobs` (retention), `scripts/seed.ts`, `tests` |
| `apps/web` | The React app: `components/ui` (the design-system primitives), `layouts`, `features/*` (one folder per area), `services` (API client, change feed), `stores` (session), `styles` (tokens and components) |
| `apps/android` | The Android app: `data` (local, remote, repositories), `di` (Hilt modules), `domain`, `ui` (theme, components, screens by role), `notifications`, `updater` |
| `packages/contracts` | `openapi.yaml`, the OpenAPI 3.1 contract both clients are written against, and its validator |
| `infrastructure` | Dockerfiles, the nginx template that serves the web build and proxies `/api`, Compose files |
| `.github/workflows` | CI, builds, container publishing, deployment and the Android release |

## Backend

### Layers

- **Routes** declare the path, the roles allowed (`requireRoles`), the Zod schema for the body or
  query (`validate`) and the controller. Nothing else.
- **Controllers** read the authenticated context and the validated input, call one service and shape
  the response (`{ data }` or `{ data, meta }`).
- **Services** hold every rule: organization scoping, assignment checks for hiring managers, blind
  screening, the state machine, optimistic locking, notifications, audit entries and change events.
  Services are the only code that touches models.
- **Errors** are thrown as `AppError(status, code, message, details)` and turned into
  `{ error: { code, message, details } }` by one error handler, so both clients can branch on stable
  codes (`STALE_VERSION`, `INVALID_TRANSITION`, `REASON_REQUIRED`, ...).

### Data model

| Collection | Purpose |
| --- | --- |
| `organizations` | Name, IANA timezone, settings (blind screening) |
| `users` | One account per person: role (`PLATFORM_ADMIN`, `HR_ADMIN`, `RECRUITER`, `HIRING_MANAGER`, `CANDIDATE`), organization for staff (none for platform and candidate accounts), verification state |
| `refreshsessions` | Hashed refresh tokens with a family id for rotation and reuse detection |
| `actiontokens` | Hashed, expiring, single-use tokens for staff invitations, email verification and password resets |
| `candidateprofiles` | Headline, skills, experience, education, contact details, default resume, reference id used in blind review |
| `resumes` | Metadata, SHA-256, extracted text and parsed fields; the file itself lives in private storage |
| `jobs` | Vacancies with required and preferred skills, experience and education requirements, assigned hiring managers, lifecycle state |
| `applications` | The pipeline record: status, `version`, status history with actor and reason, decision, profile snapshot, explainable screening data |
| `interviews` | Rounds with interviewers, schedule, format and the rubric copied from the template |
| `evaluations` | One per interviewer per interview: criterion scores with evidence, recommendation, lock on submit |
| `notifications` | In-app notifications (also emailed when relevant) |
| `auditlogs` | Who did what to which record, with previous and new values and request metadata |

Every staff-owned record carries `organizationId`, and every query a staff member makes is filtered
by it. Hiring managers are further limited to vacancies they are assigned to.

### The pipeline

```text
APPLIED -> UNDER_REVIEW -> SHORTLISTED -> INTERVIEW_SCHEDULED -> INTERVIEW_COMPLETED -> OFFERED -> HIRED
   any open stage -> REJECTED (staff)        any open stage -> WITHDRAWN (candidate only)
```

`domain/pipeline.ts` lists the allowed transitions (including the few steps back, such as
Shortlisted to Under review) and which roles may move into which stage. `changeStatus` checks, in
order: role and assignment, `expectedVersion` against the stored `version`, the transition itself, a
written justification for Offered, Hired and Rejected, and that an interview exists for the interview
stages. It then applies the change with a compare-and-set on `version`, so two people moving the same
card at once cannot both succeed. Scheduling an interview moves the application to Interview
scheduled; completing it moves to Interview completed. Those are the only automatic moves, and they
are marked as such in the history. Nothing is ever moved because of a match score.

### Matching

`services/matching.service.ts` is deterministic and explainable. For a profile and a vacancy it
returns the inputs, the matched and missing required skills, the matched preferred skills, and three
partial scores: skills (60%), experience (25%) and education (15%). Skill names are normalised through
an alias table (`services/skills.ts`), so "JS" and "JavaScript" match. The result is stored on the
application as `screeningData` and shown in full to screening staff. It is a sorting and reading aid;
the API has no code path in which a score changes a status.

### Resumes

Uploads are held in memory, size-checked (5 MB), and accepted only when the file's bytes are a real
PDF or DOCX (the extension and the declared MIME type are not trusted). Text is extracted with unpdf or
Mammoth and parsed by a rule-based parser into skills, experience, education and contact details, which
the candidate reviews and edits before they are saved to the profile. The file is written to private
storage under a random key; it is never served from a public path. Downloads go through
`GET /resumes/{id}/download`, which checks the caller's right to see it and returns a link signed with
HMAC-SHA256 that expires after five minutes (or an S3 presigned URL). On Vercel the private storage is
the database itself (GridFS, `storage.files` and `storage.chunks`), because functions have no lasting disk.

### Live updates

Every write that another person might be looking at publishes a change event (`application.updated`,
`job.status_changed`, `evaluation.submitted`, `notification.created`, ...) on an in-process event bus. `GET /events/stream`
is a Server-Sent Events endpoint; each connection receives only the events its user may see
(their own, their organization's for their role, or public vacancy changes for candidates). Clients
treat events as hints to refetch, never as data, so access rules are applied once, on the read.
A multi-instance deployment would replace the in-process bus with Redis or MongoDB change streams;
the endpoint and the clients would not change.

### Scheduled work

`jobs/retention.ts` runs daily (when `ENABLE_SCHEDULER` is true) and purges resume files and their
extracted text once every application that used them has been closed for `RETENTION_DAYS`. Decisions
and history are kept for audit. Each purge is audited.

## Web

- **Routing** (`app/App.tsx`): a public landing page and auth pages; a platform console
  (`/platform/organizations`, `/platform/account`) for platform admins; a staff shell
  (`/dashboard`, `/jobs`, `/pipeline`, `/applications`, `/interviews`, `/candidates`, `/analytics`,
  `/team`, `/audit`, `/settings`) and a candidate portal (`/my/*`, `/jobs/*`), each guarded by role.
  Guards only decide what to render; the API decides what is allowed.
- **Server state** lives in TanStack Query with keys from `lib/queryKeys.ts`. The change feed
  (`services/events.ts`) invalidates the affected keys, which is how a change made on Android appears
  on an open web page within a moment.
- **Session**: the access token is kept in memory (Zustand). The refresh token is an HttpOnly,
  SameSite=Strict cookie scoped to `/api/v1/auth`; the API client refreshes once on a 401 and retries.
- **Forms** use React Hook Form with Zod schemas that mirror the API's rules; the API's
  `VALIDATION_ERROR` details are mapped back onto fields.
- **Design system**: tokens in `styles/tokens.css` (from `design.md`), component classes in
  `styles/app.css`, and primitives in `components/ui` (Button, Field, Listbox, Dialog, Menu, Tabs,
  States, Pagination, PasswordField). See the README section on design and quality gates.

## Android

- **MVVM**: Compose screens observe `StateFlow` from Hilt ViewModels; ViewModels call repositories;
  repositories call Retrofit and map failures to `AppError` (offline, unauthorised, validation,
  conflict, server) so every screen has the same loading, empty and error states.
- **Networking**: OkHttp with `AuthInterceptor` (adds the access token and `X-Client-Type: android`)
  and `TokenAuthenticator` (refreshes once on 401, signs out if the refresh is rejected). Android
  receives the refresh token in the response body, because it has no cookie jar to protect it.
- **Secrets on the device**: tokens are encrypted with an AES-GCM key held in the Android Keystore
  (`SecureTokenStore`). Preferences live in DataStore. Backups exclude both.
- **Live updates**: in the foreground the app holds the same SSE stream and refreshes the visible
  screen; in the background `NotificationSyncWorker` polls notifications every 15 minutes and posts
  system notifications.
- **Updater** (`updater/*`): `UpdateChecker` reads the latest stable GitHub release and its
  `release-manifest.json`, `VersionPolicy` compares version codes and the minimum supported version,
  `UpdateDownloadWorker` downloads the APK with progress and retries, `ApkVerifier` checks the
  SHA-256, the package name, the version and the signing certificate against the installed app, and
  `PackageInstallerHelper` installs it through a PackageInstaller session that Android asks the user
  to confirm. See the README for the full flow.

## Cross-platform consistency

Both clients read and write the same records through the same endpoints, so there is nothing to
synchronise. A recruiter moving a card on the web board publishes `application.updated`; the candidate's
Android app, if open, refetches the application and shows the new stage, and the candidate also gets a
notification (in the app, by email, and as a system notification from the background worker).
Conflicting edits are caught by `version`: the second writer gets `STALE_VERSION` and a refreshed view
on either client.

## Deployment

The API and the web build ship as two images (`ghcr.io/<owner>/hireflow-ats-api` and `-web`). The web
image is nginx serving the static build and proxying `/api` to the API, so browsers see one origin.
`infrastructure/compose.prod.yaml` runs both with MongoDB; any host with Docker works. Android builds
point at the production API through `HIREFLOW_API_BASE_URL` at build time.
