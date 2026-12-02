# Design gates

HireFlow's UI is held to two skills: [Hallmark](https://github.com/nutlope/hallmark) (the locked
Coral system in `design.md`) and [ux-ui-agent-skills](https://github.com/plugin87/ux-ui-agent-skills)
(doctrine, measured gates, critic). These scripts run the second kit's gates against the real app.

```bash
# once: install the kit locally (ignored by git) and the browser driver it pins
mkdir -p tools/ux-ui-kit && (cd tools/ux-ui-kit && npx ux-ui-agent-skills@3.1.1 init && npm init -y >/dev/null && npm i playwright@1.63.0)
# with the API (seeded) and the web dev server running:
tools/design-gates/run-gates.sh
```

`snapshot.mjs` signs in with the fictional demo accounts, renders every route in Chrome and writes a
static copy with the CSS inlined, because the render gates measure files. `run-gates.sh` then runs the
static lints (hardcoded values, native `<select>`, emoji and dashes) and every render gate (states,
axe, responsive at 1.25x text, target size, reduced motion, overflow, spacing, mobile-first, keyboard,
slop tells, taste). It exits non-zero on any failure; CI runs it in the `design-gates` job.

Hallmark's own checks run with `node .agents/skills/hallmark/scripts/sloplint.mjs` (see `design.md`).
The adversarial critic (`/critique`) is a command a person starts, by the kit's design.
