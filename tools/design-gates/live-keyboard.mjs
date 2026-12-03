// Live arrow-key check for composite widgets (tablists and radiogroups).
//
// verify_keyboard measures the static snapshots, which carry no scripts, so it cannot see arrow keys
// that React handlers implement: every roving-tabindex widget reads as "dead arrows" there. This
// script re-tests exactly that finding on the running app: on each route it focuses the tab stop of
// every tablist and radiogroup, presses ArrowRight and ArrowLeft, and requires focus to move to
// another item of the same widget and back. Exit code 1 on any widget that does not answer.
//
//   node tools/design-gates/live-keyboard.mjs   (API seeded with demo data, web on WEB_URL)
import { createRequire } from 'node:module';
import path from 'node:path';

const KIT = process.env.UX_KIT_DIR ?? path.resolve('tools/ux-ui-kit');
const { chromium } = createRequire(path.join(KIT, 'noop.js'))('playwright');
const BASE = process.env.WEB_URL ?? 'http://127.0.0.1:5173';
const PASSWORD = 'HireFlow@Demo1'; // fictional demo seed only

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome' });
const failures = [];
let checked = 0;

async function signIn(email) {
  const page = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return page;
}

async function checkWidgets(page, label) {
  await page.locator('[role=tablist], [role=radiogroup]').first().waitFor({ timeout: 15000 });
  const groups = page.locator('[role=tablist], [role=radiogroup]');
  for (let i = 0; i < (await groups.count()); i++) {
    const group = groups.nth(i);
    const name = `${label}: ${(await group.getAttribute('role'))} "${(await group.getAttribute('aria-label')) ?? i}"`;
    const stop = group.locator('[tabindex="0"]').first();
    if (!(await stop.count())) { failures.push(`${name}: no item has tabindex="0"`); continue; }
    await stop.focus();
    const start = await page.evaluate(() => document.activeElement?.textContent?.trim());
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(80);
    const moved = await page.evaluate((g) => {
      const a = document.activeElement;
      return { inside: Boolean(a && g.contains(a)), text: a?.textContent?.trim() };
    }, await group.elementHandle());
    if (!moved.inside || moved.text === start) { failures.push(`${name}: ArrowRight did not move focus within the widget`); continue; }
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(80);
    const back = await page.evaluate(() => document.activeElement?.textContent?.trim());
    if (back !== start) { failures.push(`${name}: ArrowLeft did not return to "${start}"`); continue; }
    checked++;
  }
}

const recruiter = await signIn('recruiter@hireflow.demo');
for (const route of ['/jobs', '/interviews']) {
  await recruiter.goto(BASE + route);
  await checkWidgets(recruiter, route);
}
const candidate = await signIn('candidate@hireflow.demo');
for (const route of ['/my/applications', '/my/interviews']) {
  await candidate.goto(BASE + route);
  await checkWidgets(candidate, route);
}
// Omar's evaluation of Hira's completed interview is still open in the demo seed.
const manager = await signIn('manager2@hireflow.demo');
await manager.goto(`${BASE}/interviews?status=COMPLETED`);
await manager.locator('tbody a').first().click();
await checkWidgets(manager, 'evaluation form');

await browser.close();
if (failures.length) {
  console.log(`live-keyboard: FAIL: ${failures.length} widget(s)`);
  for (const f of failures) console.log(`  x ${f}`);
  process.exit(1);
}
console.log(`live-keyboard: OK: ${checked} tablist/radiogroup widget(s) move focus with ArrowRight and ArrowLeft`);
