import { EyeOff, FileCheck2, Lock, Scale, ShieldCheck, Smartphone } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { PressFilter } from '@/components/StatusChip';
import { Wordmark } from '@/layouts/Shell';
import '@/styles/landing.css';

/**
 * Public landing page for signed-out visitors. Built with the Hallmark skill
 * (locked Coral system in design.md) and the ux-ui-agent-skills design-screen
 * pipeline. Every picture is a capture of the running product with fictional
 * demo data; there are no invented figures, logos or quotes.
 */
export function LandingPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = 'HireFlow ATS: structured hiring, decided by people';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="landing">
      <a href="#main" className="skip-link">Skip to content</a>
      <PressFilter />
      <header className="land-nav">
        <div className="wrap">
          <Wordmark />
          <nav aria-label="Account">
            <Link to="/register" className="land-text-link land-link land-btn--sm">Create a candidate account</Link>
            <Link to="/login" className="land-btn land-btn--card land-btn--sm">Sign in</Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="land-hero" aria-labelledby="hero-title">
          <div className="wrap land-hero__grid">
            <div className="land-hero__text">
              <h1 id="hero-title">Every hiring decision, made by a person.</h1>
              <p className="lead">Structured screening and interviews for HR teams and the candidates they meet.</p>
              <div className="land-hero__actions">
                <Link to="/login" className="land-btn land-btn--ink">Sign in to HireFlow</Link>
                <Link to="/register" className="land-text-link">Apply as a candidate</Link>
              </div>
              <p className="land-hero__note">HR teams join by invitation from their administrator.</p>
            </div>
            <figure className="capture land-hero__visual" style={{ aspectRatio: '2048 / 1096' }} data-slot="hero" data-kind="product" data-alt="The pipeline board: applications as cards in stage columns, one pressed as hired">
              <img src="/landing/pipeline-screen.jpg" width={2048} height={1096} alt="The HireFlow pipeline board with applications in interview, offer and hired columns; the hired card carries a pressed Hired stamp" fetchPriority="high" />
            </figure>
          </div>
        </section>

        <section className="land-stack" aria-labelledby="screen-title">
          <div className="wrap land-stack__grid">
            <div className="land-stack__pane">
              <h2 id="screen-title">Read the work before the name.</h2>
              <p className="lead">Initial review hides who applied, so skills and experience are read first.</p>
              <ul className="land-facts">
                <li><EyeOff aria-hidden /><span>Names, contact details and resumes stay hidden until shortlisting.</span></li>
                <li><ShieldCheck aria-hidden /><span>Revealing early takes a written reason, and the audit log keeps it.</span></li>
                <li><Scale aria-hidden /><span>The match score shows every input and weight. It never rejects anyone.</span></li>
              </ul>
            </div>
            <div className="land-stack__captures">
              <figure>
                <div className="capture" style={{ aspectRatio: '2368 / 1640' }} data-slot="blind" data-kind="product" data-alt="An application in blind review with the screening panel">
                  <img src="/landing/blind-review.jpg" width={2368} height={1640} loading="lazy" alt="An application under review: the candidate shows only as reference CAND-4VTE4S, a banner explains blind screening, and the screening panel lists matched and missing skills" />
                </div>
                <figcaption className="capture-caption">An application under review. The candidate is a reference number until a recruiter records a reason to reveal them.</figcaption>
              </figure>
              <figure>
                <div className="capture" style={{ aspectRatio: '800 / 1140', maxWidth: 400 }} data-slot="screening" data-kind="product" data-alt="The explainable screening panel">
                  <img src="/landing/screening-panel.jpg" width={800} height={1140} loading="lazy" alt="Screening support panel: a score of 83 out of 100 split into skills, experience and education, with each weight shown" />
                </div>
                <figcaption className="capture-caption">Skills 60%, experience 25%, education 15%. Missing skills are struck through, never hidden.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="land-stack" aria-labelledby="interview-title">
          <div className="wrap land-stack__grid">
            <div className="land-stack__pane">
              <h2 id="interview-title">Five criteria, scored on evidence.</h2>
              <p className="lead">Every candidate meets the same questions and the same rubric.</p>
              <ul className="land-facts">
                <li><FileCheck2 aria-hidden /><span>Each score from 1 to 5 needs a written observation behind it.</span></li>
                <li><Lock aria-hidden /><span>Colleagues’ ratings stay hidden until you submit your own.</span></li>
              </ul>
            </div>
            <div className="land-stack__captures">
              <figure>
                <div className="capture" style={{ aspectRatio: '1472 / 1520' }} data-slot="rubric" data-kind="product" data-alt="An interviewer filling the structured rubric">
                  <img src="/landing/evaluation-form.jpg" width={1472} height={1520} loading="lazy" alt="The evaluation form: technical skills scored 4 and communication scored 3, each with a written observation" />
                </div>
                <figcaption className="capture-caption">An interviewer’s own form, mid-way. Nothing from the panel is visible yet.</figcaption>
              </figure>
              <figure>
                <div className="capture" style={{ aspectRatio: '1472 / 1090' }} data-slot="panel" data-kind="product" data-alt="The panel's submitted evaluations side by side">
                  <img src="/landing/panel-evaluations.jpg" width={1472} height={1090} loading="lazy" alt="Panel evaluations table comparing two interviewers’ scores per criterion with averages and their written evidence" />
                </div>
                <figcaption className="capture-caption">After everyone submits, scores sit side by side with the evidence that earned them.</figcaption>
              </figure>
            </div>
          </div>
        </section>

        <section className="land-rows" aria-labelledby="human-title">
          <div className="wrap">
            <div className="land-rows__head">
              <h2 id="human-title">The score suggests. People decide.</h2>
              <p className="lead">HireFlow informs the call. Your team makes it.</p>
            </div>
            <ol>
              <li>
                <h3>No automatic rejection</h3>
                <p>A low match moves nothing. Only a person does.</p>
              </li>
              <li>
                <h3>Decisions carry a reason</h3>
                <p>Each offer, hire and decline records who, when and why.</p>
              </li>
              <li>
                <h3>Every stage is checked</h3>
                <p>The server refuses skipped stages, like applied to hired.</p>
              </li>
              <li>
                <h3>Sensitive actions are logged</h3>
                <p>Reveals, downloads and role changes go to the audit log.</p>
              </li>
            </ol>
          </div>
        </section>

        <section className="land-split" aria-labelledby="devices-title">
          <div className="wrap land-split__grid">
            <figure className="capture land-split__phone" style={{ aspectRatio: '780 / 1688' }} data-slot="phone" data-kind="product" data-alt="A candidate's application on a phone">
              <img src="/landing/candidate-phone.jpg" width={780} height={1688} loading="lazy" alt="A candidate’s application on a phone: progress through interview scheduled, and the round one technical interview time" />
            </figure>
            <div className="land-split__text">
              <h2 id="devices-title">One record, on the web and Android.</h2>
              <p className="lead">Both apps read and write the same backend, so nothing is copied or resynced.</p>
              <ul className="land-facts">
                <li><Smartphone aria-hidden /><span>Apply in the Android app; the recruiter sees the application on the web board within moments.</span></li>
                <li><FileCheck2 aria-hidden /><span>Schedule an interview on the web; the time appears on the candidate’s phone.</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section className="land-roles" aria-labelledby="roles-title">
          <div className="wrap">
            <div className="land-roles__head">
              <h2 id="roles-title">Four roles, enforced by the server.</h2>
              <p className="lead">The API checks every request, not just the buttons.</p>
            </div>
            <table className="land-table">
              <caption className="visually-hidden">What each role can see and do</caption>
              <thead>
                <tr><th scope="col">Role</th><th scope="col">Sees</th><th scope="col">Does</th></tr>
              </thead>
              <tbody>
                <tr><th scope="row">HR admin</th><td data-label="Sees">The organization and audit log</td><td data-label="Does">Invites staff, sets policy</td></tr>
                <tr><th scope="row">Recruiter</th><td data-label="Sees">Every vacancy</td><td data-label="Does">Publishes, screens, decides</td></tr>
                <tr><th scope="row">Hiring manager</th><td data-label="Sees">Assigned vacancies</td><td data-label="Does">Interviews and evaluates</td></tr>
                <tr><th scope="row">Candidate</th><td data-label="Sees">Their own applications</td><td data-label="Does">Applies, tracks, withdraws</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="land-band" aria-labelledby="close-title">
          <div className="wrap land-band__grid">
            <div className="grid gap-3">
              <h2 id="close-title">Pick up where your team left off.</h2>
              <p>One account works on the web and on Android.</p>
            </div>
            <div className="land-band__actions land-hero__actions">
              <Link to="/login" className="land-btn land-btn--card">Sign in</Link>
              <Link to="/register" className="land-text-link">Apply as a candidate</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="land-footer">
        <div className="wrap">
          <div className="land-footer__grid">
            <div className="land-footer__letter">
              <p>One backend, one database, a web app and a native Android app.</p>
              <p className="land-footer__sign">The HireFlow team</p>
            </div>
            <nav aria-label="Footer">
              <ul>
                <li><Link className="land-text-link" to="/login">Sign in</Link></li>
                                <li><a className="land-text-link" href="/api/v1/docs">API documentation</a></li>
                <li><a className="land-text-link" href="https://github.com/ammarqaisar11a55/hireflow-ats">Source on GitHub</a></li>
              </ul>
            </nav>
          </div>
          <small>Screens show fictional demo data.</small>
        </div>
      </footer>
    </div>
  );
}
