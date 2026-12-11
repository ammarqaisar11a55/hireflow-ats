# Demo guide

Everything in the demo is **fictional demo data**: the organizations, people, email addresses, phone
numbers, employers and resumes were invented for this project. The demo password below works only
against a database you seeded yourself; it is not a production credential and must never be used for
one.

## 1. Start the system

```bash
cp .env.example .env
pnpm install
pnpm --filter api seed -- --reset   # loads the demo data (and wipes any previous data in that database)
pnpm dev                            # API on http://localhost:4000, web on http://localhost:5173
```

Emails (verification, password reset, invitations, status updates) are not sent anywhere in
development unless SMTP is configured. Read them at http://localhost:4000/api/v1/dev/mailbox. To have
them delivered for real, set `SMTP_SERVICE=gmail`, `SMTP_USER`, `SMTP_PASSWORD` (a Google app password)
and `MAIL_FROM` in `.env`; the API checks the connection at startup and prints the result.

For Android, start an emulator (API 26 or newer) and run:

```bash
cd apps/android
./gradlew installDebug
```

The debug app talks to `http://10.0.2.2:4000/api/v1/`, which is the emulator's address for your
computer, so it uses the same API and the same database as the web app.

## 2. Demo accounts

The same accounts, with the live website and app links, are on one page in
[DEMO-ACCOUNTS.md](DEMO-ACCOUNTS.md).

Password for every account: `HireFlow@Demo1`

| Role | Email | Who |
| --- | --- | --- |
| Platform admin | `platform@hireflow.demo` | Imran Sheikh: creates organizations and manages their HR admins, sees no recruitment data |
| HR admin | `admin@hireflow.demo` | Ayesha Raza, Head of People, Northwind Talent (Demo) |
| Recruiter | `recruiter@hireflow.demo` | Bilal Ahmed, Senior Talent Partner |
| Hiring manager | `manager@hireflow.demo` | Fatima Khan, Engineering Manager (Backend and Android vacancies) |
| Hiring manager | `manager2@hireflow.demo` | Omar Siddiqui, Operations Manager (HR Generalist and Data Analyst) |
| Candidate | `candidate@hireflow.demo` | Zara Hussain, backend engineer |
| HR admin, second organization | `admin@bluewater.demo` | Grace Okafor, Bluewater Logistics (Demo): shows that organizations cannot see each other's data |

Nine more candidates (`hamza@`, `mariam@`, `daniyal@`, `sana@`, `usman@`, `ayan@`, `hira@`, `kamran@`,
`noor@hireflow.demo`, same password) have profiles, resumes and applications.

## 3. Sample data

Northwind Talent (Demo) runs **blind screening** and the `Asia/Karachi` timezone.

| Vacancy | State | Applications |
| --- | --- | --- |
| Backend Engineer (Node.js), Lahore | Published | Zara (interview scheduled), Kamran (interview completed, both evaluations submitted), Daniyal (under review), Usman (rejected, with reason), Ayan (applied) |
| Android Developer (Kotlin), Islamabad | Published | Hamza (shortlisted), Ayan (under review) |
| HR Generalist, Karachi | Published | Mariam (hired), Hira (interview completed, Omar's evaluation pending) |
| Data Analyst, remote contract | Published | Sana (shortlisted), Noor (applied), Zara (withdrawn) |
| Product Designer | Draft | none |
| Customer Success Lead | Unpublished | none |

## 4. Web walkthrough (about 15 minutes)

1. **Landing and sign-in.** Open http://localhost:5173. Sign in as the **recruiter**.
2. **Dashboard.** Applications awaiting review, interviews this week and recent activity, all counted
   from the records.
3. **Pipeline.** Open *Pipeline* and filter to *Backend Engineer (Node.js)*. Cards in *Applied* and
   *Under review* show a reference such as `CAND-7KQ2MX` and a headline instead of a name: that is blind
   screening.
4. **Screening.** Open Daniyal's application (under review). The match panel lists required skills
   matched and missing, preferred skills, and the three partial scores, with the weights. Note that
   nothing has happened to the application because of the score.
5. **Audited reveal.** Choose *Reveal identity*, give a reason, and see the name and resume appear.
   Sign in as the **HR admin** later and open *Audit log* to find the entry with your reason.
6. **Move a card.** Drag Daniyal to *Shortlisted* (or use the card's menu). Then try dragging Ayan from
   *Applied* straight to *Hired*: the board refuses, because the server only allows valid transitions.
7. **Schedule an interview.** From Daniyal's application, choose *Schedule interview*: a technical
   round with Fatima Khan on the panel, a time and a meeting link. The application moves to
   *Interview scheduled* and the candidate and panel are notified (see the dev mailbox).
8. **Structured evaluation.** Sign in as **Omar Siddiqui** (`manager2@`). Open *Interviews*, then
   Hira's completed competency interview. The recruiter has already submitted an evaluation, but you
   cannot see its ratings yet. Score the five criteria, write the evidence for each, choose a
   recommendation and submit. Your evaluation is now locked, and the recruiter's ratings appear.
9. **Human decision.** Sign in as **Fatima Khan** (`manager@`) and open Kamran's application (both
   panel evaluations are in, recommending to advance). Choose *Record offer*. The justification is required: try to confirm with it empty, then write one. The decision
   appears in the history with your name; the candidate sees only the new stage.
10. **Analytics.** Sign in as the **HR admin** and open *Analytics*: stage counts, conversion, time to
    hire and per-vacancy figures, all computed from the records you just changed.
11. **Team and settings.** *Team* invites staff (the invitation email lands in the dev mailbox).
    *Settings* changes the organization's timezone and blind screening.
12. **Candidate portal.** Sign in as **Zara** (`candidate@`). *My applications* shows the Backend
    Engineer application at *Interview scheduled*, with the interview time in her timezone, and the
    withdrawn Data Analyst application. *Profile* shows her parsed resume details.
13. **New candidate.** Sign out and choose *Create an account*. Register, confirm the email from the
    dev mailbox, upload a PDF or DOCX resume, review the extracted skills, and apply for the Android
    Developer vacancy. It appears on the recruiter's board immediately.

### Platform administration (about 5 minutes)

1. Sign in as the **platform admin** (`platform@hireflow.demo`). You land on *Organizations*: every
   organization with its HR admins, other staff, open vacancies and applications, as counts only.
   Try opening `/dashboard`: a platform admin is sent back, and the API refuses every recruitment
   endpoint for this account.
2. Open **Bluewater Logistics (Demo)**. Tom Reyes has an HR admin invitation waiting. Choose
   *Resend*: a fresh link goes to the dev mailbox and the earlier one stops working.
3. Choose **New organization**. Enter a fictional name, a timezone and the first HR admin's name and
   work email, then *Create and send invitation*. The organization page shows the invitation and a
   warning that nobody can administer the organization yet.
4. Open the link from the dev mailbox in a private window. The page names the organization and the
   role and has the name filled in; choose a password. The new HR admin lands on their own, empty
   organization's dashboard.
5. Back on the platform page the HR admin is active. *Deactivate* is disabled while they are the only
   active HR admin; add a second one to enable it. Deactivating signs that person out everywhere.
6. Sign in as that organization's HR admin and open *Audit log*: the platform's actions are recorded
   there with the role "Platform admin".

The Android app has the same console for this account: *Organizations* (search, *New organization*),
and on each organization *Add HR admin*, *Resend* and *Revoke* for invitations, and *Deactivate* or
*Reactivate* for HR admins. Settings is in the top bar.

## 5. Android walkthrough

1. **Candidate.** Sign in as **Zara**. *Applications* lists the same applications as the web portal.
   Open the Backend Engineer application to see the stage history and the interview.
2. **Live change across clients.** Keep the Android app open on that application. On the web, as the
   recruiter, open Zara's application and complete or reschedule the interview. The Android screen
   updates within a moment, and a notification arrives.
3. **Recruiter.** Sign out and sign in as the **recruiter**: recent applications, candidate profiles,
   screening with the explainable match, stage changes (with the same required justification for
   decisions) and interview scheduling.
4. **Hiring manager.** Sign in as **Fatima Khan**: her assigned vacancies, shortlisted candidates,
   interviews and the evaluation form. An evaluation submitted on the phone shows on the web at once.
5. **Background notifications.** Put the app in the background, change something for Zara on the web,
   and see the system notification (the background sync runs at most every 15 minutes; Android may
   delay it further).

### Testing on your own phone

1. Install the APK from the latest GitHub release (allow your browser or file manager to install apps
   when Android asks).
2. Run the API on your computer (`pnpm dev`) and connect the phone to the **same Wi-Fi**.
3. Find the computer's Wi-Fi address (`ip -4 addr` on Linux, `ipconfig` on Windows, for example
   `192.168.1.20`). If a firewall is on, allow incoming connections on port 4000.
4. On the sign-in screen tap **Server**, enter `192.168.1.20:4000` (your address), tap **Test**, then
   **Save**. Sign in with any demo account above.

The computer must stay on and awake while you test. Mobile data cannot reach a computer on your home
network; for that, deploy the API and enter its `https://` address instead.

## 6. Update demonstration

The in-app updater installs a newer **stable** GitHub release of the app, after verifying it. The
demonstration needs the release signing secrets configured in the repository (see the README, section
*Releasing the Android app*).

1. Tag the first release and let the workflow publish it:
   `git tag -a v1.0.0 -m "First release" && git push origin v1.0.0`.
   Watch *Actions*: build, sign, verify, upload to a **draft**, download and compare, then publish.
2. Download `hireflow-ats-1.0.0-universal.apk` from the release and install it on the emulator
   (`adb install hireflow-ats-1.0.0-universal.apk`). Sign in once.
3. Make any visible change (for example the release notes), then tag `v1.1.0` and push the tag.
4. When the release is published, open the app (or *Settings*, *Check for updates*). A sheet shows
   version 1.0.0 installed and 1.1.0 available, the release notes and the download size.
5. Choose *Update now*. The download shows progress; the app checks the SHA-256 against
   `release-manifest.json` and the signing certificate against the installed app. If Android asks for
   permission to install unknown apps, the app explains why and opens the setting; come back and it
   continues. Android asks you to confirm the update.
6. After the update, the app opens signed in, with the same data: an in-place upgrade keeps everything.

To show what the updater ignores, push a prerelease tag such as `v1.2.0-beta.1`: it is published as a
prerelease, and *Check for updates* still reports that you are up to date.

## 7. Resetting the demo

Run `pnpm --filter api seed -- --reset` again. It removes everything in the configured database and
recreates the demo data, so point it only at a development database.
