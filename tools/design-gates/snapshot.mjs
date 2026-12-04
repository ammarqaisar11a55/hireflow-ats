// Renders each HireFlow route in Chrome, signed in with the fictional demo accounts from the seed,
// and writes a static HTML snapshot with all same-origin CSS inlined. The ux-ui-agent-skills render
// gates take files, so this is how they measure a signed-in single-page app.
//   node tools/design-gates/snapshot.mjs <out-dir> [route-name,...]
// Env: HIREFLOW_WEB (default http://localhost:5173), UX_KIT_DIR (default tools/ux-ui-kit).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const KIT = resolve(process.env.UX_KIT_DIR ?? 'tools/ux-ui-kit');
const require = createRequire(`${KIT}/noop.js`);
const { chromium } = require('playwright');
const [OUT, only] = [process.argv[2], process.argv[3]?.split(',')];
const BASE = process.env.HIREFLOW_WEB ?? 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
async function session(email) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  if (!email) return { ctx, page };
  await page.goto(`${BASE}/login`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('HireFlow@Demo1');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return { ctx, page };
}
async function settle(page) {
  await page.waitForLoadState('load');
  await page.waitForSelector('main h1', { timeout: 15000 });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
  await page.waitForFunction(() => !document.querySelector('.skeleton, [aria-busy="true"]'), null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
}
async function snap(page, name) {
  if (only && !only.includes(name)) return;
  await settle(page);
  const html = await page.evaluate(() => {
    const css = [...document.styleSheets].map((sh) => { try { return [...sh.cssRules].map((r) => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll('script, style, link[rel="modulepreload"]').forEach((n) => n.remove());
    clone.querySelectorAll('link[rel="stylesheet"]').forEach((n) => { if (n.href.startsWith(location.origin)) n.remove(); });
    clone.querySelectorAll('img[loading]').forEach((i) => i.removeAttribute('loading'));
    clone.querySelectorAll('img[src^="/"]').forEach((i) => i.setAttribute('src', location.origin + i.getAttribute('src')));
    const style = document.createElement('style');
    style.textContent = css.replaceAll('url("/', `url("${location.origin}/`);
    clone.querySelector('head').appendChild(style);
    return '<!doctype html>\n' + clone.outerHTML;
  });
  writeFileSync(`${OUT}/${name}.html`, html);
  console.log('wrote', name);
}
const go = async (page, path, name) => { await page.goto(BASE + path); await snap(page, name); };
const anon = await session(null);
await go(anon.page, '/login', 'login');
await go(anon.page, '/register', 'register');
await go(anon.page, '/forgot-password', 'forgot-password');
if (!only || only.includes('landing')) await go(anon.page, '/', 'landing').catch((e) => console.log('landing skipped', e.message.split('\n')[0]));
await anon.ctx.close();
const r = (await session('recruiter@hireflow.demo')).page;
for (const [p, n] of [['/dashboard', 'dashboard'], ['/pipeline', 'pipeline'], ['/jobs', 'jobs'], ['/jobs/new', 'job-form'], ['/candidates', 'candidates'], ['/interviews?status=', 'interviews'], ['/analytics', 'analytics'], ['/team', 'team'], ['/settings', 'settings'], ['/notifications', 'notifications']]) await go(r, p, n);
await r.goto(`${BASE}/jobs`); await settle(r); await r.locator('tbody a').first().click(); await snap(r, 'job-detail');
await r.goto(`${BASE}/pipeline`); await settle(r); await r.locator('.index-card a').first().click(); await snap(r, 'application');
await r.goto(`${BASE}/candidates`); await settle(r); await r.locator('tbody a').first().click(); await snap(r, 'candidate-detail');
const a = (await session('admin@hireflow.demo')).page;
await go(a, '/audit', 'audit');
const m = (await session('manager2@hireflow.demo')).page;
await m.goto(`${BASE}/interviews?status=COMPLETED`); await settle(m); await m.locator('tbody a').first().click(); await snap(m, 'interview-evaluate');
const c = (await session('candidate@hireflow.demo')).page;
for (const [p, n] of [['/my', 'portal-home'], ['/my/jobs', 'portal-jobs'], ['/my/applications?tab=all', 'portal-applications'], ['/my/interviews?tab=all', 'portal-interviews'], ['/my/profile', 'portal-profile']]) await go(c, p, n);
await c.goto(`${BASE}/my/jobs`); await settle(c); await c.locator('main ul a').first().click(); await snap(c, 'portal-job');
await c.goto(`${BASE}/my/applications?tab=all`); await settle(c); await c.locator('main ul a').first().click(); await snap(c, 'portal-application');
const pa = (await session('platform@hireflow.demo')).page;
await go(pa, '/platform/organizations', 'platform-organizations');
await pa.goto(`${BASE}/platform/organizations?q=`); await settle(pa); await pa.getByRole('link', { name: /Bluewater/ }).click(); await snap(pa, 'platform-organization');
await go(pa, '/platform/account', 'platform-account');
await browser.close();
