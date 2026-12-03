# HRM problem statement

## Context

Recruitment and selection is the part of human resource management that decides who joins an
organization. It is also where an organization is most exposed: a poor hire is expensive to undo, a
slow process loses the best applicants to faster competitors, and an unfair one harms people who never
learn why they were turned away. Small and mid-sized organizations usually run it with email inboxes,
shared spreadsheets, paper or free-form interview notes, and the memory of whoever is involved. That
works for a handful of vacancies and fails quietly as volume grows.

HireFlow ATS was built to address six concrete problems in that process.

## 1. Manual CV screening is slow and inconsistent

A single vacancy can attract dozens or hundreds of applications. Reading each CV in full takes several
minutes, and reviewers under time pressure skim: research on recruiter eye-tracking has repeatedly
found first-pass decisions made in seconds. The result is inconsistent. Two reviewers reading the same
CV against the same advertisement often reach different conclusions, and the same reviewer reaches
different conclusions at 9 a.m. and at 5 p.m. Requirements live in the advertisement, but nothing
connects them to the reading of each CV.

**What HireFlow does.** Candidates upload a PDF or DOCX once; the system extracts the text and proposes
skills, experience and education, which the candidate checks and corrects. Each vacancy states its
required and preferred skills, minimum experience and education. Every application then carries an
explainable match: which required skills are present and which are missing, which preferred skills
match, and three partial scores (skills 60%, experience 25%, education 15%). Reviewers sort and read
with the same yardstick for every applicant. The score orders the reading; it never decides anything.

## 2. Unstructured interviews invite the halo effect

The halo effect is the tendency to let one striking impression (a confident manner, a prestigious
former employer, a shared joke in the first minute) colour the judgement of everything else. In an
unstructured interview, where each interviewer asks what occurs to them and writes a general
impression, there is nothing to stop it. Meta-analytic research in selection psychology has long shown
that structured interviews (the same questions, job-related criteria and anchored rating scales)
predict job performance considerably better than unstructured ones.

**What HireFlow does.** Every interview uses a rubric with five defined criteria (technical skills,
communication, problem solving, relevant experience and the job-specific competency) and a 1 to 5
scale with a description of what each level means, from "no evidence shown" upwards. Interviewers must write evidence for every score, which forces the judgement back to
what the candidate actually said or did. Interview questions can be prepared and attached to the round
in advance, so every candidate for the same round is asked the same things.

## 3. Affinity bias and group influence

Affinity bias is the preference for people who resemble us: the same university, home town, hobbies,
accent or background. It rarely feels like bias to the person holding it; it feels like "good
chemistry" or "culture fit". It is amplified in panel discussions, where the most senior or most
confident voice anchors everyone else's rating.

**What HireFlow does.**

- **Blind screening.** During initial review the reviewer sees a reference number instead of a name,
  and no photo, email, phone, links or resume file: only skills, experience and education. Identity can
  be revealed early only by an HR administrator or recruiter who writes a reason, and that reveal is
  recorded in the audit log.
- **Independent evaluations.** An interviewer cannot see colleagues' ratings until they have submitted
  their own, and a submitted evaluation is locked. The panel's view is the sum of independent
  judgements, not the echo of the first one.
- **No protected characteristics.** The system does not ask for or infer age, gender, religion,
  ethnicity, marital status or photographs, and none of them can be part of the match.

## 4. No central pipeline

When applications arrive by email and progress is tracked in a spreadsheet, nobody knows at a glance
how many people are waiting for review, which candidates are waiting for an interview slot, or who
has gone weeks without hearing anything. Hand-offs between recruiter and hiring manager happen in
chat messages, and the history of a decision is scattered or lost.

**What HireFlow does.** Every application lives in one pipeline with defined stages (Applied, Under
review, Shortlisted, Interview scheduled, Interview completed, Offered, Hired, Rejected, Withdrawn).
Recruiters see it as a board and move cards between stages. The server only allows sensible
transitions (an application cannot jump from Applied to Hired), and records who moved what, when and
why. Two people changing the same application at once cannot overwrite each other. Interviews are
scheduled from the application, which notifies the candidate and the panel.

## 5. Candidates cannot see where they stand

From the applicant's side, the traditional process is a black hole: apply, wait, perhaps hear nothing.
That damages the employer's reputation and wastes candidates' time, and in many cases they withdraw or
accept another offer before the organization gets back to them.

**What HireFlow does.** Candidates have their own portal on the web and a native Android app. They
see each application's current stage and its history, their interview time, format and link in their
own timezone, and a notification (in the app, by email and as a phone notification) whenever something
changes. They can withdraw an application, update their profile, and delete their account and data.
Internal notes, scores and justifications stay internal.

## 6. Hiring managers lack a standard way to evaluate, and HR lacks reliable data

Each manager evaluates differently, so the evaluations cannot be compared across candidates or
interviewers. And because the data lives in different places, HR cannot answer basic questions: how
long does it take to hire, where do candidates drop out, which vacancies struggle to attract
applicants, how many offers are accepted?

**What HireFlow does.** Hiring managers get the same evaluation form for every candidate, on the web
and on Android, scoped to the vacancies they are assigned to. HR gets analytics computed live from the
records themselves: applications by stage and per week, shortlisting and offer rates, offer acceptance,
time to hire and time spent in each stage, interview completion and no-shows, and fill rate by vacancy. Nothing is typed in by hand and nothing is estimated.

## Human decisions, by design

HireFlow is a decision-support system. It organises information, structures judgement and keeps a
record. It does not decide. No score, rule or automation can reject a candidate; moving an
application to Offered, Hired or Rejected is always an explicit action by an authorised person, who
must write the justification for it, and the decision is recorded with their name and the time in the
history and the audit log. This keeps accountability where it belongs, with people, and makes every
outcome explainable to a reviewer, an auditor or the candidate's own request.

## Summary

| Problem | Traditional practice | HireFlow |
| --- | --- | --- |
| Manual CV screening | Skim each CV, inconsistent reviewers | Parsed profiles and an explainable, criteria-based match used to order reading |
| Halo effect | Free-form interviews, general impressions | Structured rubric, anchored 1 to 5 scale, written evidence per score |
| Affinity bias | Names, photos and backgrounds visible from the start, group discussion | Blind initial review, audited reveal, independent and locked evaluations |
| No central pipeline | Inboxes and spreadsheets | One pipeline with enforced stages, history and conflict protection |
| Candidate experience | No visibility, little feedback | Web portal and Android app with live status, interviews and notifications |
| Standard evaluation and analytics | Each manager's own method, manual reports | One evaluation form everywhere, analytics computed from live records |
