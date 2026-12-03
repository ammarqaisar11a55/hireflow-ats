# Design: HireFlow ATS

The locked system. Every Hallmark run reads this first and both clients share it. Change it on purpose; the file is the rule.

Built with the Hallmark skill v2.0.0 (`nutlope/hallmark`, commit `04977e15f3dfd6ee4b74c887dac3eb52665d6c92`, installed with `npx skills add https://github.com/nutlope/hallmark --skill hallmark -y`, pinned in `skills-lock.json`).

## System
- Genre: modern-minimal (SaaS, B2B, dashboards)
- Shape: app screen (signed-in tools: tables, forms, a board). Marketing rules (hero, fold, word budget) step aside.
- Theme: Coral, dealt 1 of 3 (seed `hireflow-ats-recruitment-applicant-91a1·99bdf0c9·2026-12-02·r0`). Chosen over Dose and Ultraviolet because its material is records on a desk: candidates as index cards, decisions pressed into the stock. That is what an applicant tracker handles all day.
- Axes: light / grotesk-sans / warm · posture: restrained
- Personality: professional, trustworthy, calm, efficient. Plain second-person copy about the work.
- Signature: the pipeline board. Applications are cotton index cards on a felt desk, moved between stages by a person. A hire is the one place coral is pressed in.

## Tokens
`apps/web/src/styles/tokens.css` is the source of truth (Hallmark scaffold). Hex values are the exact sRGB conversions of the OKLCH tokens; Android uses the same hex values in `ui/theme/Color.kt`.

| Role | Token | Value | Use |
| --- | --- | --- | --- |
| Paper | `--color-paper` | oklch(97% 0.006 55) / #F8F4F1 | App background |
| Paper 2 | `--color-paper-2` | oklch(94.5% 0.007 55) / #F1ECE8 | Sidebar, toolbars, hover |
| Paper 3 | `--color-paper-3` | oklch(91.5% 0.009 55) / #E8E1DD | Selected row, pressed |
| Cotton | `--color-cotton` | oklch(98.8% 0.0045 80) / #FDFBF8 | Cards, panels, dialogs |
| Desk | `--color-desk` | oklch(94.3% 0.008 64) / #F0EBE7 | Pipeline board ground |
| Ink | `--color-ink` | oklch(21% 0.012 38) / #1D1614 | Text, primary buttons (board) |
| Ink 2 | `--color-ink-2` | oklch(29% 0.013 40) / #312926 | Secondary text emphasis |
| Muted | `--color-muted` | oklch(47% 0.013 45) / #615955 | Labels, helper text, input borders (3:1) |
| Rule | `--color-rule` | oklch(87% 0.009 55) / #D9D3CF | Dividers, table rules |
| Accent | `--color-accent` | oklch(74% 0.125 30) / #EF8B7B | Chart fills, selection marker |
| Accent 2 | `--color-accent-2` | oklch(54% 0.165 29) / #BB3D31 | Link underline hover, focus |
| Focus | `--color-focus` | oklch(54% 0.17 30) / #BD3A2B | Focus ring, 2px, offset 2px |
| Paid / settled | `--color-paid` | oklch(55.5% 0.15 33) / #BA4A34 | The pressed "Hired" stamp only |
| Error | `--color-error` | oklch(52% 0.19 27) / #BE2323 | Field errors, destructive confirm |
| Success | `--color-success` | oklch(50% 0.12 150) / #21763C | Server-confirmed success text |

Coral is never a band, a fill behind text or a heading colour.

## Typography
- One family: General Sans 400/500/600 (Fontshare), with system sans fallback. Android: General Sans bundled when present, else the platform sans.
- Figures in columns, scores, dates in tables: Geist Mono 400 with tabular numerals.
- App scale, ratio 1.2: 12 / 14 / 16 / 19.2 / 23 / 27.6 px for UI; page titles 36px (2.5x the 14px dense body, the ux-ui-agent-skills display ratio), weight 600, tracking -0.03em, line-height 1.08. Body 16px (14px in dense tables).
- Labels: body face, a step smaller, sentence case, `--color-muted`. Never tracked capitals, never small caps, never an eyebrow.

## Spacing and dimensions
- 4px base: 2, 4, 8, 12, 16, 24, 40, 64.
- Controls 36px tall on desktop (40px on coarse pointers), every hit target at least 44px. Two button sizes only: 36 and 32 (compact table actions).
- Inputs match the button beside them; 6px radius; 1px `--color-muted` border that never changes width.
- Sidebar 248px; collapses to a menu under 60rem (960px). Content container capped at 1440px; gutters grow beyond it.
- Dialog width min(560px, 100vw - 32px); max height min(80dvh, 40rem); scrolls inside.

## Radius and surfaces
- Cards and dialogs 8px, inputs 6px, chips 999px. One radius per nesting level; never a card inside a card.
- Stock: cards are cotton with a lit edge top-left and a cast falling right (`--edge-stock`, `--cast-stock`). One light, from the left.
- Lift on hover: 1px up into `--cast-stock-lift`. Press: 1px down.

## Navigation
- Staff (HR admin, recruiter, hiring manager): left sidebar with nine destinations, grouped Work (Dashboard, Pipeline, Vacancies, Candidates, Interviews) and Insight (Analytics), Admin (Team, Audit log, Settings). Current item: ink text on paper 3 with a 2px coral marker.
- Candidates: top bar (Home, Vacancies, My applications, Interviews, Profile). On phones the bar becomes a bottom tab row on Android and a menu on web.
- Breadcrumb-style back link on detail pages. State that matters (filters, tabs, page) lives in the URL.

## Buttons
- Primary: ink board fill, cotton label, 8px radius, 36px. One primary per screen and per dialog.
- Secondary: cotton stock with edge and cast, ink label.
- Quiet: text only, underline on hover.
- Destructive: secondary style with error text; the confirm inside the dialog is the only error-filled control.
- States: default, hover (1px lift), focus-visible (ring at once), active (1px press), disabled (opacity 0.55, not-allowed, native disabled), loading (spinner replaces the icon, label stays, width fixed), error and success shown next to the control from the server's answer.

## Forms
- Visible label above every field; placeholder shows a format only.
- Helper line reserves one line; the error replaces it, tied by `aria-describedby`, `aria-invalid` set.
- Validate on blur once touched, then on input. Submit stays enabled until the request starts; a failed submit focuses the first invalid field.

## Tables
- Sentence-case heads that never wrap, horizontal rules only, no outer border, numbers right-aligned in Geist Mono.
- Under 60rem rows restack as labelled blocks; the name and the action stay visible.

## Dialogs
- Native `<dialog>` with `showModal()`: focus trap, Escape, backdrop click closes. Title, one sentence, the form, actions bottom-right (primary last).
- Destructive or decision dialogs (reject, hire) restate the consequence and offer an optional justification that is saved to the audit trail.

## Status
- Stage chips: ink outline, sentence case, text only. No decorative dots, no colour coding as the only signal.
- Hired: the word pressed into the card in `--color-paid`, tilted a few degrees. Rejected and withdrawn: muted text, no red.

## Interaction and motion
- Durations: micro 120ms, short 220ms, long 420ms (kit rule: UI transitions 100 to 300ms; long is reserved for overlays and reveals); ease-out `cubic-bezier(0.16, 1, 0.3, 1)`.
- Transform and opacity only; never `transition: all`; never animate width, height, top or left.
- Route change: content fades and rises 4px (short). Dialogs scale from 0.98 and fade. Menus fade and drop 4px. Tab indicator slides with transform. Skeletons shimmer with an opacity pulse. Charts enter once.
- `prefers-reduced-motion: reduce` ends every animation at once. Android follows the system animator scale.
- Every region that loads data has loading (skeleton in the shape of the content), empty (what belongs here and one action), error (what broke and a retry) and full states.

## Data visualisation
- Recharts on web, Compose Canvas on Android, both drawn in the Hallmark data-viz rules: one accent series, neutral context, 1px rule-coloured grid, bars at most 24px with zero baselines, horizontal bars for stage comparisons, no pies or gauges, tabular numerals, labels in ink not in the data colour.

## Accessibility
- Contrast (WCAG 2.x, computed from the exact token values above): ink on paper 16.3:1, ink on cotton 17.3:1; muted on paper 6.3:1, on paper 2 5.8:1, on cotton 6.6:1; focus ring 5.1:1 on paper and 5.3:1 on cotton; error on cotton 5.9:1; success on cotton 5.5:1; board type on board 15.7:1. Rendered pages are also measured in every state by the kit's `verify_states` and `axe_audit` gates.
- Keyboard: every action reachable; the pipeline board supports drag with pointer or keyboard and a "Move to" menu on every card.
- Screen readers: landmarks, labelled icon buttons, live region for background errors and sync status.

## Doctrine and gates (ux-ui-agent-skills)
The UI also follows [ux-ui-agent-skills](https://github.com/plugin87/ux-ui-agent-skills) `3.1.1`, used with Hallmark rather than instead of it: Hallmark set the theme and the floor; the kit adds the doctrine and the measured gates.
- Doctrine applied everywhere: token by intent (destructive actions use the danger variant on the trigger and in the confirm dialog), one theme from one token source, all eight states on every control, mobile-first base styles, no native `<select>` (the `Listbox` component instead), no one-sided coloured borders, no emoji and no em or en dashes in UI copy, one thing leads on every screen.
- Redesigns done with the kit: the sign-in and sign-up pages (`/redesign`, split auth template with a brand panel, show and hide password, a live password checklist, the first invalid field focused on submit).
- Gates run against the real app by `tools/design-gates/run-gates.sh` (signed-in snapshots of every route): `lint_hardcodes`, `lint_native_select`, `check_no_emoji`, `verify_states`, `axe_audit`, `verify_responsive --scale=1.25`, `verify_target_size`, `verify_reduced_motion`, `verify_overflow`, `verify_spacing`, `verify_mobile_first`, `verify_keyboard`, `slop_tells --strict` and `taste_audit --strict`, all with `DS_REQUIRE_BROWSER=1` so a missing browser fails instead of skipping. Gates prove objective correctness, not taste.

## Exports
`apps/web/src/styles/tokens.css` (web) and `apps/android/app/src/main/java/com/hireflow/ats/ui/theme/` (Android).
