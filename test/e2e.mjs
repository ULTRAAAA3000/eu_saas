// End-to-end test against a running `wrangler dev` (default http://localhost:8787).
// Covers: signup with key generation, reporter submission with encrypted file, handler decrypt + acknowledge,
// reporter follow-up via case code, invite + second handler decrypt, unlock after browser restart, security headers.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR || '';
const stamp = Date.now().toString(36);
const owner = { email: process.env.OWNER_EMAIL || `owner-${stamp}@example.com`, password: 'correct horse battery staple', org: `Acme ${stamp}`, slug: `acme-${stamp}` };
const errors = [];
let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);
const assert = (cond, msg) => { if (!cond) throw new Error(`Assertion failed: ${msg}`); };
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };

function watch(page, label) {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
}

const DSF = Number(process.env.DSF || 1);
const browser = await chromium.launch();
try {
  // Security headers and CSRF.
  const res = await fetch(`${BASE}/`);
  const csp = res.headers.get('content-security-policy') || '';
  assert(csp.includes("script-src 'self'") && !csp.includes('unsafe-inline') && csp.includes("frame-ancestors 'none'"), 'strict CSP on HTML');
  assert(res.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options');
  const csrf = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' });
  assert(csrf.status === 403, 'cross-origin POST blocked');
  const form = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE }, body: 'a=b' });
  assert(form.status === 415, 'form-encoded POST rejected');
  const anon = await fetch(`${BASE}/api/cases`);
  assert(anon.status === 401, 'staff API requires session');
  ok('security headers, origin check and auth guard');

  // 1. Owner signs up.
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: DSF });
  const a = await ctxA.newPage(); watch(a, 'owner');
  await a.goto(`${BASE}/`); await shot(a, '01-landing');
  await a.goto(`${BASE}/signup`);
  await a.fill('#orgName', owner.org);
  assert((await a.inputValue('#slug')) === owner.slug, 'slug auto-filled from company name');
  await a.selectOption('#country', 'CZ');
  await a.fill('#name', 'Olga Owner');
  await a.fill('#email', owner.email);
  await a.fill('#password', owner.password);
  await a.check('#terms');
  await a.waitForTimeout(3100); // bot timer
  await shot(a, '02-signup');
  await a.click('#signup button[type=submit]');
  await a.waitForSelector('#step-recovery:not([hidden])', { timeout: 30000 });
  const recovery = (await a.textContent('#recovery-code')).trim();
  assert(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){5}$/.test(recovery), 'recovery code format');
  await shot(a, '03-recovery');
  await a.check('#saved');
  await a.click('#continue');
  await a.waitForURL('**/app/settings');
  await a.waitForFunction(() => document.querySelector('#portal-link').textContent.includes('/r/'));
  await a.check('input[name=locales][value=de]');
  await a.check('input[name=locales][value=cs]');
  await a.click('#settings button[type=submit]');
  await a.waitForSelector('#toast:not([hidden])');
  await shot(a, '04-settings');
  ok('owner signed up, keys generated, recovery code shown, languages enabled');

  // 2. Anonymous reporter submits in German with an attachment.
  const ctxR = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const r = await ctxR.newPage(); watch(r, 'reporter');
  await r.goto(`${BASE}/r/${owner.slug}?lang=de`);
  assert((await r.textContent('h1')).includes('Missstand'), 'German portal');
  await shot(r, '05-portal-de');
  await r.click('text=Meldung abgeben');
  await r.check('input[name=category][value=fraud]');
  const secretText = `Der Lagerleiter verkauft Ware schwarz. Marker ${stamp}`;
  await r.fill('#what', secretText);
  await r.fill('#when', 'März 2026');
  await r.fill('#who', 'Lagerleitung');
  fs.writeFileSync('/tmp/evidence.txt', `invoice evidence ${stamp}`);
  await r.setInputFiles('#files', '/tmp/evidence.txt');
  await r.waitForTimeout(5100);
  await r.click('#send');
  await r.waitForSelector('#receipt-section:not([hidden])', { timeout: 30000 });
  const caseCode = (await r.textContent('#case-code')).trim();
  const ref = (await r.textContent('#case-ref')).trim();
  assert(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){4}$/.test(caseCode), 'case code format');
  assert(ref === 'C-0001', 'first case ref');
  assert((await ctxR.cookies()).length === 0, 'reporter has no cookies');
  await r.waitForTimeout(1200);
  await shot(r, '06-receipt');
  ok(`reporter sent case ${ref} with an encrypted file; no cookies set`);

  // 3. Handler sees the case, decrypts and acknowledges.
  await a.goto(`${BASE}/app`);
  await a.waitForSelector(`a.rowlink:text("${ref}")`);
  await shot(a, '07-cases');
  await a.click(`a.rowlink:text("${ref}")`);
  await a.waitForSelector(`#report dd:text("${secretText}")`);
  await a.fill('#reply-body', 'Danke, wir haben Ihre Meldung erhalten und prüfen sie.');
  await a.click('#reply-send');
  await a.waitForSelector('#thread li.from-staff');
  const [download] = await Promise.all([a.waitForEvent('download'), a.click('#report button:has-text("Download")')]);
  const dlPath = await download.path();
  assert(fs.readFileSync(dlPath, 'utf8') === `invoice evidence ${stamp}`, 'attachment decrypts to original');
  assert(download.suggestedFilename() === 'evidence.txt', 'attachment filename decrypted');
  await a.fill('#reply-body', 'Internal: check warehouse inventory first.');
  await a.check('input[name=kind][value=note]');
  await a.click('#reply-send');
  await a.waitForSelector('#thread li.internal');
  await shot(a, '08-case');
  ok('handler decrypted report and file, acknowledged, added internal note');

  // 4. Reporter checks with case code (lowercase, spaces) and replies.
  await r.goto(`${BASE}/r/${owner.slug}/check?lang=de`);
  await r.fill('#code', caseCode.toLowerCase().replace(/-/g, ' '));
  await r.click('#check button[type=submit]');
  await r.waitForSelector('#case-section:not([hidden])', { timeout: 30000 });
  const thread = await r.textContent('#thread');
  assert(thread.includes('wir haben Ihre Meldung erhalten'), 'reporter sees reply');
  assert(!thread.includes('Internal: check'), 'internal note hidden from reporter');
  assert((await r.textContent('#case-report')).includes(secretText), 'reporter sees own report');
  await r.fill('#reply-body', 'Es gibt auch Lieferscheine im Büro.');
  await r.click('#reply button[type=submit]');
  await r.waitForFunction(() => document.querySelector('#thread').textContent.includes('Lieferscheine'));
  await shot(r, '09-reporter-thread');
  const bad = await fetch(`${BASE}/api/r/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ lookupToken: 'A'.repeat(43), slug: owner.slug }) });
  assert(bad.status === 404, 'wrong case code rejected');
  ok('reporter opened case with code, saw reply (not the internal note) and answered');

  // 5. Invite a handler; they join and can decrypt.
  await a.goto(`${BASE}/app/team`);
  await a.fill('#email', `handler-${stamp}@example.com`);
  await a.fill('#password', owner.password);
  await a.click('#invite button[type=submit]');
  await a.waitForSelector('#invite-result:not([hidden])');
  const link = (await a.textContent('#invite-link')).trim();
  assert(link.includes('#'), 'invite link carries fragment secret');
  await shot(a, '10-team');
  const ctxH = await browser.newContext();
  const hp = await ctxH.newPage(); watch(hp, 'handler');
  await hp.goto(link);
  await hp.waitForSelector('#invite:not([hidden])');
  await hp.fill('#name', 'Hana Handler');
  await hp.fill('#password', 'another long password 42');
  await hp.click('#invite button[type=submit]');
  await hp.waitForURL(`${BASE}/app`);
  await hp.click(`a.rowlink:text("${ref}")`);
  await hp.waitForSelector(`#report dd:text("${secretText}")`);
  assert((await hp.textContent('#thread')).includes('Lieferscheine'), 'handler sees reporter follow-up');
  ok('invited handler joined via link and decrypts the case');

  // 6. Owner closes browser (new context = new session cookie jar) -> must sign in and unlock.
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage(); watch(b, 'owner-2');
  await b.goto(`${BASE}/login`);
  await b.fill('#email', owner.email);
  await b.fill('#password', 'wrong password here');
  await b.click('#login button[type=submit]');
  await b.waitForFunction(() => document.querySelector('#form-error').textContent.includes('incorrect'));
  await b.fill('#password', owner.password);
  await b.click('#login button[type=submit]');
  await b.waitForURL(`${BASE}/app`);
  await b.click(`a.rowlink:text("${ref}")`);
  await b.waitForSelector(`#report dd:text("${secretText}")`);
  ok('wrong password rejected; sign-in restores decryption');

  // 7. Recovery with the recovery code sets a new password and keeps access.
  const ctxC = await browser.newContext();
  const cpage = await ctxC.newPage(); watch(cpage, 'recover');
  await cpage.goto(`${BASE}/recover`);
  await cpage.fill('#email', owner.email);
  await cpage.fill('#code', recovery.toLowerCase());
  await cpage.fill('#password', 'brand new password 2026');
  await cpage.click('#recover button[type=submit]');
  await cpage.waitForURL(`${BASE}/app`);
  await cpage.click(`a.rowlink:text("${ref}")`);
  await cpage.waitForSelector(`#report dd:text("${secretText}")`);
  ok('recovery code restored access with a new password');

  // 8. Platform admin page (owner email is superadmin in .dev.vars only if configured).
  const adm = await cpage.goto(`${BASE}/admin`);
  console.log(`  · /admin status for this owner: ${adm.status()} (200 only if email is in SUPERADMIN_EMAILS)`);
  if (adm.status() === 200) { await cpage.waitForSelector('#orgs table'); await shot(cpage, '11-admin'); }
  await cpage.goto(`${BASE}/app`); await cpage.waitForSelector('a.rowlink'); await shot(cpage, '07b-cases-after');

  const benign = errors.filter((e) => !/Failed to load resource: the server responded with a status of (401|404)/.test(e));
  assert(benign.length === 0, `no console errors (CSP or JS):\n${benign.join('\n')}`);
  ok('no console or CSP errors in any page');
  console.log(`\nAll ${step} checks passed.`);
} catch (e) {
  console.error('\nFAILED:', e.message);
  if (errors.length) console.error('Console errors:\n' + errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
