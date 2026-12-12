# HireFlow ATS

**HireFlow ATS is a recruitment and selection management system for HR teams and the candidates
they hire.** It replaces inboxes and spreadsheets with one structured hiring process: vacancies with
explicit requirements, applications screened on skills before names, interviews scored against one
rubric with written evidence, and final decisions that are always made, justified and recorded by a
person.

It ships as three parts built from this monorepo:

- a **React web app** for HR admins, recruiters, hiring managers and candidates;
- a **native Android app** (Kotlin and Jetpack Compose) with an in-app updater for signed releases;
- one **Node.js/Express API** over one **MongoDB** database, shared by both clients, so a change made on
  one appears on the other within seconds.

GitHub Actions tests, builds and releases all three. Built as a Human Resource Management project;
every person, organization and record in the demo is fictional.

## Live demo

| | Link |
| --- | --- |
| Website | https://hireflow-web-hazel.vercel.app |
| Backend API | https://hireflow-api.vercel.app/api/v1 (health check: [/api/v1/health](https://hireflow-api.vercel.app/api/v1/health)) |
| API documentation | https://hireflow-api.vercel.app/api/v1/docs |
| Android app | Latest signed APK: https://github.com/ammarqaisar11a55/hireflow-ats/releases/latest |

Sign in with any demo account, for example `recruiter@hireflow.demo` or `candidate@hireflow.demo`;
the password for every demo account is `HireFlow@Demo1`. All accounts, with what each one can do, are
in [docs/DEMO-ACCOUNTS.md](docs/DEMO-ACCOUNTS.md). The website, the API and the Android app share
one database (MongoDB Atlas), so a change made in one appears in the others. The website and the API
are hosted on Vercel and redeploy from `main` on every push.

![The HireFlow pipeline board: applications in each stage, blind-screened cards showing a reference instead of a name](docs/screenshots/web-pipeline.jpg)

HireFlow is decision support, not a decision maker. A match score orders the reading and never
rejects anyone; moving an application to Offered, Hired or Rejected needs a written justification
from an authorised person, and lands in the history and the audit log.

## What it does

![Who can do what in HireFlow: a platform admin creates organizations; inside one, HR admins, recruiters and hiring managers work on vacancies and applications; candidates sign up and apply to published vacancies](docs/diagrams/user-roles.svg)

| For | Web | Android |
| --- | --- | --- |
| Platform admins | Organizations console: create an organization with its first HR admin, invite, resend and revoke HR admin invitations, deactivate and reactivate HR admins, with counts only (never recruitment data) | The same console: organizations with search, create an organization with its first HR admin, invite, resend and revoke, deactivate and reactivate |
| HR admins | Dashboard, vacancies, pipeline board, analytics, team invitations, audit log, organization settings (timezone, blind screening) | Overview, everything recruiters do, and under **More**: team (invite, change roles, deactivate), organization settings, analytics and the audit log |
| Recruiters | Create and publish vacancies, screen applications with an explainable match, move cards on the Kanban board, schedule interviews, record decisions | Create, edit, publish and archive vacancies with search and filters, applicants ranked by match, full candidate profiles with resumes and cover letters, identity reveal with a recorded reason, stage changes, interviews (schedule, reschedule, cancel), decisions, analytics |
| Hiring managers | Their assigned vacancies, shortlisted candidates, structured evaluations | Assigned vacancies and their applicants, interview schedules with the meeting link, evaluation forms, analytics for their vacancies |
| Candidates | Profile, resume upload with parsed details to review, job search, applications, interviews, notifications, withdrawal, account deletion | The same, natively (a resume upload offers its skills; roles and education are typed in), plus background notifications and in-app updates |

Two things stay on the website: the drag-and-drop board (the app moves a candidate with **Move stage**) and
the pages that email links open (accepting an invitation, resetting a password, confirming an email).

Highlights:

- **Explainable, deterministic matching.** Skills 60%, experience 25%, education 15%; every input,
  matched and missing skill, and partial score is shown. No status ever changes because of a score.
- **Blind screening.** Names, contact details and resume files are hidden in initial review. Revealing
  needs a written reason and lands in the audit log.
- **Structured interviews.** Five criteria scored 1 to 5, each with written evidence. Interviewers
  cannot see colleagues' ratings until they submit their own; submitted evaluations are locked.
- **Server-enforced pipeline.** Applied, Under review, Shortlisted, Interview scheduled, Interview
  completed, Offered, Hired, Rejected, Withdrawn. Invalid transitions, stale updates and role overreach
  are refused by the API.
- **One backend, live on both clients.** A change on either client reaches the other immediately
  through a Server-Sent Events change feed (web, and Android in the foreground) plus TanStack Query /
  repository refetch; Android also polls notifications every 15 minutes in the background.
- **Organizations onboarded by a platform admin.** A platform admin creates each organization and its
  first HR admin, and can add or deactivate HR admins later; an organization always keeps one active
  HR admin. Platform tokens are refused on every recruitment endpoint, so the platform sees counts,
  never candidates or decisions.
- **Justified human decisions.** Offered, Hired and Rejected are refused by the API without a written
  justification, which is stored with the decision-maker's name and never shown to the candidate.
- **Signed Android updates from GitHub Releases.** Draft-first release workflow, SHA-256 and signing
  certificate verification on the device, installation through Android's PackageInstaller with the
  user's confirmation.
- **Several accounts on one phone (Android).** As on Instagram, up to five accounts stay signed in at
  once and the avatar in the top bar switches between them without a password. Each account keeps its
  own refresh token, encrypted with the Android Keystore. Signing out of one switches to the next.
  The website keeps one account per browser.

## Screenshots

All data shown is fictional demo data from the seed script.

### Web

| | |
| --- | --- |
| ![Public landing page](docs/screenshots/web-landing.jpg) | ![Sign-in page with the product panel](docs/screenshots/web-sign-in.jpg) |
| **Landing page** for signed-out visitors | **Sign in**: one account for web and Android |
| ![Recruitment overview dashboard](docs/screenshots/web-dashboard.jpg) | ![Blind-screened application with the explainable match](docs/screenshots/web-blind-screening.jpg) |
| **Dashboard**: figures counted live from the records | **Blind screening**: reference instead of name, every part of the match shown |
| ![Structured evaluation form](docs/screenshots/web-evaluation.jpg) | ![Recruitment analytics](docs/screenshots/web-analytics.jpg) |
| **Structured evaluation**: five criteria, evidence for every score | **Analytics** computed from real records |

![Candidate portal home](docs/screenshots/web-candidate-portal.jpg)

**Candidate portal**: applications, interviews in the candidate's timezone, and notifications.

### Android (native Kotlin and Jetpack Compose)

<table>
  <tr>
    <td><img src="docs/screenshots/android-sign-in.jpg" width="240" alt="Android sign-in screen"></td>
    <td><img src="docs/screenshots/android-candidate-home.jpg" width="240" alt="Candidate home with active applications and the next interview"></td>
    <td><img src="docs/screenshots/android-application.jpg" width="240" alt="Application progress through each stage, with interview and history"></td>
  </tr>
  <tr>
    <td>Sign in</td>
    <td>Candidate home</td>
    <td>Application progress and interview</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/android-recruiter-home.jpg" width="240" alt="Recruiter overview with live counts and the pipeline"></td>
    <td><img src="docs/screenshots/android-screening.jpg" width="240" alt="Blind-screened application with stage actions"></td>
    <td><img src="docs/screenshots/android-decision.jpg" width="240" alt="Decline dialog refusing a decision without a written justification"></td>
  </tr>
  <tr>
    <td>Recruiter overview (same figures as the web)</td>
    <td>Blind screening</td>
    <td>A decision needs a written justification</td>
  </tr>
</table>

## Architecture

```text
                HIREFLOW ATS
                      |
          +-----------+-----------+
          |                       |
      WEB APP                 ANDROID APP
  React + TypeScript      Kotlin + Jetpack Compose
  TanStack Query, SSE     MVVM, Hilt, Retrofit, SSE
          |                       |
          +-----------+-----------+
                      |
            REST API  /api/v1  (OpenAPI 3.1)
           Node.js + Express + TypeScript
                      |
                   MongoDB
                      |
       Private resume storage (local, MongoDB or S3)
```

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), API: [docs/API.md](docs/API.md) and
[packages/contracts/openapi.yaml](packages/contracts/openapi.yaml), security:
[docs/SECURITY.md](docs/SECURITY.md).

## Technology

- **Web:** React 18, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Zustand, React
  Hook Form, Zod, Recharts, Lucide, dnd-kit. Vitest and Testing Library.
- **Android:** Kotlin, Jetpack Compose (Material 3), MVVM, Navigation Compose, Hilt, Retrofit, OkHttp,
  kotlinx.serialization, Coroutines and Flow, DataStore, Android Keystore, WorkManager, PackageInstaller.
- **Backend:** Node.js 22, Express, TypeScript, MongoDB with Mongoose, Zod, JWT access tokens with
  rotating refresh sessions, bcrypt, Multer, unpdf and Mammoth for resume text, Nodemailer, Swagger UI,
  Pino, Helmet, rate limiting. Vitest, Supertest and mongodb-memory-server.
- **Infrastructure:** GitHub Actions, Docker, Docker Compose, GitHub Container Registry, GitHub Releases.
- **Design:** the [Hallmark](https://github.com/nutlope/hallmark) skill (Coral theme, locked in
  [design.md](design.md)) and [ux-ui-agent-skills](https://github.com/plugin87/ux-ui-agent-skills)
  (doctrine and measured gates). See [Design and quality gates](#design-and-quality-gates).

## Repository layout

```text
hireflow-ats/
├── apps/
│   ├── web/                 React app (staff workspace, candidate portal, public landing page)
│   └── android/             Native Kotlin + Compose app with the in-app updater
├── services/api/            Express API: config, models, services, controllers, routes, tests, seed
├── packages/contracts/      OpenAPI 3.1 contract and its validator
├── infrastructure/          Dockerfiles, nginx template, compose (local) and compose.prod (GHCR images)
├── tools/design-gates/      Runs the ux-ui-agent-skills gates against the real app
├── docs/                    Architecture, API, security, demo guide, HRM documents
├── .github/workflows/       CI, builds, container publish, deploy, Android release
├── design.md                The locked design system
└── .env.example             Every environment variable, documented
```

## Development setup

Requirements: Node.js 22, pnpm 9 (`corepack enable`), MongoDB 7 (or Docker), and for Android: JDK 17
and the Android SDK (platform 35).

```bash
cp .env.example .env          # then set JWT_ACCESS_SECRET and FILE_URL_SECRET
pnpm install
pnpm --filter api seed -- --reset   # fictional demo organizations, staff, candidates and jobs
pnpm dev                      # API on :4000, web on :5173
```

- Web: http://localhost:5173 (the Vite proxy forwards `/api` to the API)
- API docs: http://localhost:4000/api/v1/docs
- Development mailbox (verification and reset emails without SMTP): http://localhost:4000/api/v1/dev/mailbox

When the API starts it prints its addresses, including the Network one a phone on the same Wi-Fi uses,
and whether email is going out through SMTP. Vite prints the web app's Local and Network addresses.

Demo accounts and a walkthrough: [docs/DEMO-GUIDE.md](docs/DEMO-GUIDE.md). Every account, with the live
website and app links, on one page: [docs/DEMO-ACCOUNTS.md](docs/DEMO-ACCOUNTS.md).

### Environment variables

All of them, with defaults and explanations, are in [.env.example](.env.example). Production refuses
to start with the development secrets. The important ones:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | The one database both clients use |
| `JWT_ACCESS_SECRET`, `FILE_URL_SECRET` | Sign access tokens and short-lived file links (32+ random characters each) |
| `CORS_ORIGINS`, `WEB_APP_URL`, `PUBLIC_API_URL` | Allowed browser origins and the URLs put in emails and signed links |
| `STORAGE_DRIVER` | `local` (private directory), `mongodb` (inside the database, up to `STORAGE_DB_MAX_MB`, default 350) or `s3` (S3 or MinIO) for resumes |
| `SMTP_SERVICE` or `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Transactional email through nodemailer (`SMTP_SERVICE=gmail` with a Google app password works); unset uses the development mailbox |
| `REQUIRE_VERIFIED_EMAIL_TO_APPLY` | Candidates confirm their email before applying |
| `RETENTION_DAYS` | Resumes of fully closed applications are purged after this many days |

### Backend

```bash
pnpm --filter api dev         # watch mode
pnpm --filter api test        # 50 integration and unit tests (in-memory MongoDB, or MONGODB_TEST_URI)
pnpm --filter api lint && pnpm --filter api typecheck && pnpm --filter api build
```

### Web

```bash
pnpm --filter web dev
pnpm --filter web test
pnpm --filter web lint && pnpm --filter web typecheck && pnpm --filter web build
```

### Android

```bash
cd apps/android
./gradlew testDebugUnitTest lintDebug assembleDebug
```

The debug app talks to `http://10.0.2.2:4000/api/v1/` (the emulator's address for your machine). Point
it elsewhere with `hireflow.apiBaseUrl=https://your-host/api/v1/` in `apps/android/local.properties`,
or `HIREFLOW_API_BASE_URL` in CI. Cleartext HTTP is allowed only when the base URL is a local
development host; a build for an `https://` backend gets an HTTPS-only network security config.

The server can also be changed in the app: **Server** on the sign-in screen takes an address such as
`192.168.1.20:4000` (your computer on the same Wi-Fi), tests it and remembers it. Plain `http` is
accepted only for private network addresses; anything on the internet must use `https`. The app follows
Material 3 with one light theme in the website's exact Coral colours (it does not switch to dark with
the phone), and an optional fingerprint or screen lock.

## Docker

```bash
# local stack from source: MongoDB, Mailpit, API, web (http://localhost:8080)
JWT_ACCESS_SECRET=... FILE_URL_SECRET=... docker compose -f infrastructure/compose.yaml up --build
docker compose -f infrastructure/compose.yaml run --rm api node dist/scripts/seed.js --reset

# production, from the images Actions publishes
OWNER=<github-owner> TAG=1.0.0 docker compose -f infrastructure/compose.prod.yaml --env-file .env up -d
```

## Vercel (the API as serverless functions)

The API runs on Vercel from `services/api` (`api/index.js` plus `vercel.json`): every request goes to
one function that opens the MongoDB connection on first use and reuses it. Set the project's Root
Directory to `services/api`, and add the production settings from `.env.example`: `NODE_ENV=production`,
an Atlas `MONGODB_URI`, the two secrets, `PUBLIC_API_URL`, `WEB_APP_URL`, `CORS_ORIGINS`,
`COOKIE_SECURE=true`, `TRUST_PROXY=1`, `ENABLE_SCHEDULER=false`, the `SMTP_*` and `MAIL_FROM` lines, and
`STORAGE_DRIVER=mongodb`. Vercel functions have no lasting disk, so resumes are kept in the same Atlas
database (the API switches to this by itself on Vercel if the setting says `local`); use `s3` with a bucket
for large volumes. Both Vercel projects (`hireflow-api`, `hireflow-web`) are connected to this repository: a push to `main` deploys whichever of them changed (a project skips the build when nothing under its folder changed). `vercel deploy --prod` from the repository root still works for a manual deploy. If a network cannot resolve
`mongodb+srv://` addresses, use the standard `mongodb://host1,host2,host3/...` form Atlas also shows.

The website deploys the same way from `apps/web` (`apps/web/vercel.json`): it is a static Vite build
whose `/api/*` requests are proxied to the API project, so the sign-in cookie stays on the website's own
domain. Set the API's `WEB_APP_URL` and `CORS_ORIGINS` to the website's address.

## GitHub Actions

| Workflow | When | What |
| --- | --- | --- |
| `ci.yml` | Pull requests and pushes to main | Changed components only: contract validation; backend lint, typecheck, tests against a MongoDB service, build; web lint, typecheck, tests, build; design gates; Android unit tests, lint, debug build. Test reports uploaded. |
| `web-build.yml` | main | Production web bundle as an artifact |
| `backend-build.yml` | main | Compiled API artifact and a container build check |
| `container-publish.yml` | main and version tags | `ghcr.io/<owner>/hireflow-ats-api` and `-web`, multi-arch |
| `android-build.yml` | main | Debug APK artifact |
| `android-release.yml` | Tags `vX.Y.Z` | The signed release, draft first (below) |
| `deploy.yml` | Manual | Optional SSH deploy of a tag to your host, once deployment secrets exist |

Every third-party action is pinned to a commit SHA, and every workflow has least-privilege permissions.

## Releasing the Android app

1. Run `tools/release/setup-android-signing.sh` once. It asks for a password, creates the key in
   `~/.hireflow/`, and sets the four secrets and `ANDROID_SIGNING_CERT_SHA256` below with `gh`.
   Back up the keystore and its password: every future update must be signed with the same key.
   Or do it by hand: create the signing key once (keep it safe; it can never change for in-place upgrades):
   `keytool -genkeypair -v -keystore hireflow-release.jks -alias hireflow -keyalg RSA -keysize 4096 -validity 10000`
2. Add repository secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 hireflow-release.jks`),
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Optionally set the repository
   variable `ANDROID_SIGNING_CERT_SHA256` so CI refuses an APK signed by any other key,
   `HIREFLOW_API_BASE_URL` for the production backend (for example `https://hireflow-api.vercel.app/api/v1/`),
   and `HIREFLOW_ALLOW_LAN_HTTP=true` if that build should still reach a laptop server on the same Wi-Fi.
3. Tag and push: `git tag -a v1.1.0 -m "What changed" && git push origin v1.1.0`.

The workflow builds, signs, verifies the certificate, computes the SHA-256, writes
`release-manifest.json`, creates a **draft** release, uploads the APK, manifest and checksum, downloads
them again to verify every byte, and only then publishes. Any failure leaves at most a draft. Tags with
a suffix (`v1.2.0-beta.1`) publish as prereleases, which the app ignores. `versionCode` is
`MAJOR*10000 + MINOR*100 + PATCH`. Raise `apps/android/min-supported-version-code.txt` to force
older installs to update.

## The in-app updater

On startup, on return to the foreground (at most every six hours) and from **Settings, Check for
updates**, the app reads `GET https://api.github.com/repos/<owner>/<repo>/releases/latest` (stable
only; drafts and prereleases are ignored), fetches `release-manifest.json`, and compares version codes.
If newer, a bottom sheet shows the installed and available versions, release notes and size, with
**Update now** and **Remind me later**. The APK downloads through WorkManager with progress, resume and
retries, then is accepted only if its SHA-256 matches the manifest, its package is HireFlow, its
version matches, and it is signed by the same certificate as the installed app. Installation goes
through PackageInstaller; if Android requires the "install unknown apps" permission, the app explains
why, opens the right settings page and continues when you return. Android always asks you to confirm.
Owner and repository come from build configuration (`hireflow.update.owner`, `hireflow.update.repo`).

## Design and quality gates

The UI follows two skills, used together:

- **Hallmark** (nutlope/hallmark v2.0.0, commit `04977e15f3dfd6ee4b74c887dac3eb52665d6c92`, pinned in
  `skills-lock.json`). It dealt the Coral theme, locked in [design.md](design.md), built the public
  landing page, and its `sloplint` checks the floor (tokens, focus, motion, copy) in CI.
- **ux-ui-agent-skills** (plugin87/ux-ui-agent-skills, `ux-ui-agent-skills@3.1.1`). Its doctrine
  (token by intent, one theme, eight states, mobile-first, no native select, no emoji or dashes) applies
  to every web screen and the Compose theme, and its gates run against the real app through
  [tools/design-gates](tools/design-gates/README.md): states, axe, responsive at 1.25x text, target
  size, reduced motion, overflow, spacing, mobile-first, keyboard, slop tells and taste.

## Documentation

- [docs/HRM-PROBLEM-STATEMENT.md](docs/HRM-PROBLEM-STATEMENT.md): the HR problems and how the platform addresses them
- [docs/HRM-Comparison.docx](docs/HRM-Comparison.docx): traditional recruitment versus HireFlow
- [docs/Ethics-and-Privacy.docx](docs/Ethics-and-Privacy.docx): privacy, bias, matching limits and human decisions
- [docs/DEMO-ACCOUNTS.md](docs/DEMO-ACCOUNTS.md): every demo account, the live links and a five-minute walkthrough
- [docs/DEMO-GUIDE.md](docs/DEMO-GUIDE.md): demo accounts and a cross-platform walkthrough

All people, organizations and data in the demo are fictional.
