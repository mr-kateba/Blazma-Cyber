// End-to-end smoke test of the REAL Electron app (real main process, real IPC), kept off-screen:
// NAKHLA_OFFSCREEN=1 creates the window at -32000,-32000 and never shows it. A temporary data
// folder is used and Offline Mode is forced, so nothing reaches the network and no real settings
// are touched. Screenshots go to the ignored screenshots-tmp/; with --docs the README images are
// written to docs/screenshots/ as well.
//
// Usage: node scripts/ui-smoke.mjs [--docs]
import { _electron as electron } from 'playwright';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'screenshots-tmp');
const docs = join(root, 'docs', 'screenshots');
const writeDocs = process.argv.includes('--docs');
mkdirSync(out, { recursive: true });
if (writeDocs) mkdirSync(docs, { recursive: true });
const dataDir = mkdtempSync(join(tmpdir(), 'nakhla-smoke-'));

const L = { ar: JSON.parse(readFileSync(join(root, 'locales', 'ar.json'), 'utf8')), en: JSON.parse(readFileSync(join(root, 'locales', 'en.json'), 'utf8')) };
const tr = (lang, key) => key.split('.').reduce((o, k) => o?.[k], L[lang]);
const NAV = readFileSync(join(root, 'src', 'renderer', 'nav.ts'), 'utf8');
const PAGES = [...NAV.matchAll(/id: '([a-z-]+)'.*?labelKey: '([a-zA-Z.]+)'/g)].map((m) => ({ id: m[1], key: m[2] }));
assert.ok(PAGES.length >= 15, 'nav entries found');

const app = await electron.launch({
  executablePath: createRequire(import.meta.url)('electron'),
  args: [root],
  env: { ...process.env, NAKHLA_DATA_DIR: dataDir, NAKHLA_OFFSCREEN: '1', BLAZMA_FORCE_OFFLINE: '1' },
});

const errors = [];
let win;
const shot = async (name, opts = {}) => {
  await win.waitForTimeout(300);
  await win.screenshot({ path: join(out, name), ...opts });
};
const docShot = (from, to) => writeDocs && copyFileSync(join(out, from), join(docs, to));
const nav = (lang, key) => win.locator('.nav-item', { hasText: tr(lang, key) }).first().click();

try {
  win = await app.firstWindow();
  win.on('pageerror', (e) => errors.push(String(e)));
  win.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await win.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => { const b = w.getBounds(); return b.x + b.width < -10000 || b.y + b.height < -10000 || !w.isVisible(); })), true, 'every window stays off-screen');

  // 1) First launch: bilingual picker, simple mode preselected.
  await win.getByText(tr('ar', 'langPicker.title')).first().waitFor();
  await shot('01-language-picker.png');
  docShot('01-language-picker.png', 'language-picker.png');
  await win.getByRole('button', { name: /العربية/ }).first().click();
  assert.equal(await win.getByRole('radio', { name: new RegExp(tr('ar', 'mode.simple')) }).getAttribute('aria-checked'), 'true');
  await win.getByRole('button', { name: tr('ar', 'langPicker.continue') }).click();

  // 2) First run lands on the checkup, in Arabic RTL.
  await win.locator('h1', { hasText: tr('ar', 'checkup.title') }).waitFor();
  assert.equal(await win.evaluate(() => document.documentElement.dir), 'rtl');
  const sb = await win.locator('.sidebar').boundingBox();
  assert.ok(sb && sb.x > 700, `sidebar on the right in RTL (x=${sb?.x})`);
  await shot('02-checkup-ar.png');
  docShot('02-checkup-ar.png', 'checkup-ar.png');

  // 3) Expert mode, then every page renders without errors.
  await win.getByRole('button', { name: tr('ar', 'mode.switchToExpert') }).click();
  await win.locator('.nav-item', { hasText: tr('ar', 'nav.windowsForensics') }).waitFor();
  for (const p of PAGES) {
    await nav('ar', p.key);
    await win.locator('.page-title').first().waitFor();
    await shot(`ar-${p.id}.png`);
    if (p.id === 'dashboard') { await win.evaluate(() => document.querySelector('.tool-rows')?.scrollIntoView()); await shot('ar-dashboard-tools.png'); }
  }
  docShot('ar-file-analyzer.png', 'file-analyzer-ar.png');
  docShot('ar-privacy.png', 'privacy-ar.png');

  // 4) English, LTR.
  await win.getByRole('button', { name: 'English' }).click();
  await nav('en', 'nav.domainIntel');
  await win.locator('h1', { hasText: tr('en', 'nav.domainIntel') }).first().waitFor({ timeout: 15000 }).catch(() => {});
  assert.equal(await win.evaluate(() => document.documentElement.dir), 'ltr');
  await shot('en-domain-intel.png');
  docShot('en-domain-intel.png', 'link-check-en.png');

  // 5) Update check is blocked in Offline Mode; nothing is fetched or installed.
  await nav('en', 'nav.appearance');
  await win.getByRole('tab', { name: 'About' }).click();
  await win.getByRole('button', { name: tr('en', 'settings.update.check') }).click();
  await win.getByText(tr('en', 'errors.offline_mode')).first().waitFor();

  // 6) Light theme uses the Nakhla light palette.
  await win.getByRole('tab', { name: 'General' }).click();
  await win.locator('select.select', { has: win.locator('option[value="light"]') }).selectOption('light');
  await win.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  const bg = await win.evaluate(() => getComputedStyle(document.body).getPropertyValue('--bg').trim());
  assert.equal(bg, '#f3f3f0', 'light palette active');
  await nav('en', 'nav.passwordCheck');
  await win.locator('.page-title').first().waitFor();
  await shot('en-light-password-check.png');
  docShot('en-light-password-check.png', 'password-check-light-en.png');
  for (const p of PAGES.filter((x) => ['dashboard', 'file-analyzer', 'checkup', 'settings-appearance'].includes(x.id))) {
    await nav('en', p.key);
    await win.locator('.page-title').first().waitFor();
    await shot(`en-light-${p.id}.png`);
  }
  await win.getByRole('button', { name: 'العربية' }).click().catch(() => {});
  await nav('ar', 'nav.dashboard');
  await win.locator('.page-title').first().waitFor();
  await shot('ar-light-dashboard.png');
  await win.evaluate(() => document.querySelector('.tool-rows')?.scrollIntoView());
  await shot('ar-light-dashboard-tools.png');

  assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().every((w) => { const b = w.getBounds(); return b.x + b.width < -10000 || b.y + b.height < -10000 || !w.isVisible(); })), true, 'every window stays off-screen');
  assert.deepEqual(errors, [], `renderer errors:\n${errors.join('\n')}`);
  console.log(`UI smoke test passed (${PAGES.length} pages). Screenshots in screenshots-tmp/${writeDocs ? ' and docs/screenshots/' : ''}`);
} catch (e) {
  if (win) await win.screenshot({ path: join(out, 'failure.png') }).catch(() => {});
  if (errors.length) console.error(`renderer errors:\n${errors.join('\n')}`);
  throw e;
} finally {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
