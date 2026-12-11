# HireFlow ATS demo accounts

Every person, organization, email address, phone number, employer and resume in the demo is
**fictional**. The `@hireflow.demo` and `@bluewater.demo` addresses do not exist, so emails sent to
them bounce. Use your own email address to show a real email arriving (see "Showing email" below).

## Where to sign in

| | Address |
| --- | --- |
| Website | https://hireflow-web-hazel.vercel.app |
| Android app | Download the APK from https://github.com/ammarqaisar11a55/hireflow-ats/releases/latest and install it. It connects to the live server by itself. |
| API documentation | https://hireflow-api.vercel.app/api/v1/docs |

**Password for every account: `HireFlow@Demo1`** (also in each table below; it is case-sensitive)

The website and the Android app share one server and one database: a change made in one appears in
the other.

On the Android app you can stay signed in to several of these accounts at once, as on Instagram. Tap
your initials in the top bar, choose **Add account**, sign in, then tap any account in that list to
switch without a password. A good demo: a recruiter moves a candidate forward, then switch to that
candidate and see the update.

## Staff accounts

Northwind Talent (Demo) is the main organization. It uses blind screening (candidate names are hidden
until someone reveals them, with a reason) and the `Asia/Karachi` timezone.

| Role | Email | Password | Name and job title | What to show |
| --- | --- | --- | --- | --- |
| Platform admin | `platform@hireflow.demo` | `HireFlow@Demo1` | Imran Sheikh, Platform administrator | Creates organizations, invites their HR admins, resends or revokes invitations, deactivates or reactivates HR admins. Sees no recruitment data. Works on the website and in the app. |
| HR admin | `admin@hireflow.demo` | `HireFlow@Demo1` | Ayesha Raza, Head of People | Everything in Northwind: vacancies, the pipeline, team members and invitations, analytics, audit trail, organization settings. |
| Recruiter | `recruiter@hireflow.demo` | `HireFlow@Demo1` | Bilal Ahmed, Senior Talent Partner | Posts vacancies, screens and moves applications, schedules interviews, records hire and reject decisions with a written reason. |
| Hiring manager | `manager@hireflow.demo` | `HireFlow@Demo1` | Fatima Khan, Engineering Manager | Sees only her vacancies (Backend Engineer, Android Developer). Interviews and evaluates candidates. |
| Hiring manager | `manager2@hireflow.demo` | `HireFlow@Demo1` | Omar Siddiqui, Operations Manager | Sees only his vacancies (HR Generalist, Data Analyst). Has an evaluation waiting to be submitted. |
| HR admin, second organization | `admin@bluewater.demo` | `HireFlow@Demo1` | Grace Okafor, HR Director, Bluewater Logistics (Demo) | Shows that organizations are separated: she sees only Bluewater's Warehouse Supervisor vacancy, none of Northwind's data. |

There is also a pending invitation for Tom Reyes (`tom.reyes@bluewater.demo`) as an HR admin of
Bluewater, visible in the platform admin's console. It has no password until it is accepted.

## Candidate accounts

All candidates have a profile, skills, work history and a PDF resume.

| Email | Password | Name | Profile | Applications |
| --- | --- | --- | --- | --- |
| `candidate@hireflow.demo` | `HireFlow@Demo1` | Zara Hussain | Backend engineer, Node.js and MongoDB, Lahore | Backend Engineer: technical interview scheduled. Data Analyst: withdrawn by her. |
| `kamran@hireflow.demo` | `HireFlow@Demo1` | Kamran Aziz | Node.js engineer, remote | Backend Engineer: interview completed, both evaluations submitted. |
| `daniyal@hireflow.demo` | `HireFlow@Demo1` | Daniyal Shah | Full-stack developer, Lahore | Backend Engineer: under review. |
| `usman@hireflow.demo` | `HireFlow@Demo1` | Usman Ghani | Backend developer, Java and Spring, Rawalpindi | Backend Engineer: rejected, with the written reason. |
| `ayan@hireflow.demo` | `HireFlow@Demo1` | Ayan Malik | Mobile engineer, Lahore | Backend Engineer: applied. Android Developer: under review. |
| `hamza@hireflow.demo` | `HireFlow@Demo1` | Hamza Tariq | Android developer, Kotlin and Compose, Islamabad | Android Developer: shortlisted. |
| `mariam@hireflow.demo` | `HireFlow@Demo1` | Mariam Nadeem | HR generalist, Karachi | HR Generalist: hired. |
| `hira@hireflow.demo` | `HireFlow@Demo1` | Hira Javed | People operations specialist, Karachi | HR Generalist: interview completed, Omar's evaluation still pending. |
| `sana@hireflow.demo` | `HireFlow@Demo1` | Sana Iqbal | Data analyst, SQL and Power BI, remote | Data Analyst: shortlisted. |
| `noor@hireflow.demo` | `HireFlow@Demo1` | Noor Fatima | Junior data analyst, Lahore | Data Analyst: applied. |

`candidate@hireflow.demo` (Zara) is the one to sign in with: she has an upcoming interview, a status
history, notifications and a withdrawn application.

## Vacancies

| Vacancy | State | Hiring manager |
| --- | --- | --- |
| Backend Engineer (Node.js), Lahore, hybrid | Published | Fatima Khan |
| Android Developer (Kotlin), Islamabad, hybrid | Published | Fatima Khan |
| HR Generalist, Karachi, on site | Published | Omar Siddiqui |
| Data Analyst, remote, contract | Published | Omar Siddiqui |
| Product Designer | Draft | none |
| Customer Success Lead | Unpublished | none |
| Warehouse Supervisor, Manchester (Bluewater) | Published | none |

## A five-minute walkthrough

1. **Candidate, on the phone.** Sign in as `candidate@hireflow.demo`. Show the upcoming interview, the
   application timeline and notifications. Browse vacancies and open one.
2. **Recruiter, on the website.** Sign in as `recruiter@hireflow.demo`. Open the pipeline for Backend
   Engineer, open Daniyal's application, look at the skills match, and move it to Shortlisted with a
   reason. The candidate's app shows the change after a refresh.
3. **Hiring manager.** Sign in as `manager2@hireflow.demo` and submit the pending evaluation for Hira's
   competency interview.
4. **Fair decisions.** Show that the score never rejects anyone by itself: a person decides, writes the
   reason, and the audit trail records it (HR admin, `admin@hireflow.demo`, Audit log).
5. **Separate organizations.** Sign in as `admin@bluewater.demo`: none of Northwind's data is visible.

## Showing email

Sign up on the website or in the app as a new candidate with **your own** email address. The
confirmation email arrives in your inbox within a minute (check Spam the first time). Password reset
and interview emails work the same way for any account with a real address.

## Resetting the demo

The walkthrough changes the data. To put everything back exactly as above, run this on the laptop
(it uses the database in `.env`, which is the live Atlas database, and **erases** everything in it):

```bash
pnpm --filter api seed -- --reset
```

Dates are relative to the day the data was loaded: Zara's interview is two days after that day.
