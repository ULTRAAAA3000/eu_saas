import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { page, siteFooter, siteHeader } from './layout';

const ENVELOPE_SVG = `<svg class="env-svg" viewBox="0 0 520 400" role="img" aria-label="A sealed envelope with a case receipt sliding out">
  <defs>
    <pattern id="tint" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="8" height="8" fill="#E4E9F2"/><rect width="1.4" height="8" fill="#C9D3E6"/>
    </pattern>
    <radialGradient id="wax" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#D9473C"/><stop offset=".6" stop-color="#B3261E"/><stop offset="1" stop-color="#7E1711"/></radialGradient>
  </defs>
  <g class="env-slip">
    <rect x="110" y="18" width="300" height="200" rx="2" fill="#fff"/>
    <rect x="110" y="18" width="12" height="200" fill="url(#tint)"/>
    <text x="142" y="58" font-family="Public Sans, sans-serif" font-size="13" fill="#5B6372">Case code</text>
    <text x="142" y="90" font-family="ui-monospace, Menlo, monospace" font-size="21" font-weight="700" fill="#1B2A4A" letter-spacing="1.5">K7QM-2HXA-9RTB</text>
    <text x="142" y="118" font-family="ui-monospace, Menlo, monospace" font-size="21" font-weight="700" fill="#1B2A4A" letter-spacing="1.5">4WCE-PN3D</text>
    <rect x="142" y="140" width="210" height="8" rx="4" fill="#E6EBF4"/><rect x="142" y="158" width="160" height="8" rx="4" fill="#E6EBF4"/>
  </g>
  <rect x="40" y="150" width="440" height="230" rx="10" fill="#F6F7F9"/>
  <rect x="40" y="150" width="440" height="230" rx="10" fill="url(#tint)" opacity=".55"/>
  <path d="M40 160 L260 290 L480 160 L480 370 Q480 380 470 380 L50 380 Q40 380 40 370 Z" fill="#fff"/>
  <path d="M40 380 L215 262 M480 380 L305 262" stroke="#DADFE7" stroke-width="2" fill="none"/>
  <path d="M40 160 L260 290 L480 160" stroke="#DADFE7" stroke-width="2" fill="none"/>
  <g class="env-seal">
    <circle cx="260" cy="290" r="44" fill="url(#wax)"/>
    <circle cx="260" cy="290" r="33" fill="none" stroke="#7E1711" stroke-width="2" opacity=".6"/>
    <path d="M244 280 h32 v22 h-32 z M244 280 l16 12 l16 -12" fill="none" stroke="#FBE3DF" stroke-width="3" stroke-linejoin="round"/>
  </g>
</svg>`;

const PHRASES: [string, string][] = [
  ['en', 'Report a concern'], ['de', 'Einen Missstand melden'], ['fr', 'Signaler un problème'], ['es', 'Comunicar una irregularidad'],
  ['it', 'Segnala un problema'], ['pl', 'Zgłoś nieprawidłowość'], ['cs', 'Oznámit pochybení'], ['nl', 'Een misstand melden'],
];

export function landing(env: Env, user: SessionUser | null) {
  const n = env.APP_NAME;
  return page({
    env, title: `${n}: the sealed whistleblowing channel for EU companies`, scripts: ['/js/pages/landing.js'],
    description: `${n} is an end-to-end encrypted, anonymous reporting channel that meets the EU Whistleblower Directive. From €9 a month.`,
    body: html`<div class="dark-top">
${siteHeader(env, user, true)}
<main id="main">
  <section class="hero2"><div class="wrap hero2-grid">
    <div class="hero2-copy">
      <p class="law-tag">EU Directive 2019/1937 applies to every company with 50+ employees</p>
      <h1>Speak up in a sealed envelope</h1>
      <p class="lede">${n} is the reporting channel the law asks you to have. Reports are encrypted on the employee's phone and only your handlers can open them. Not us, not our host, not anyone else.</p>
      <div class="btn-row">
        <a class="btn btn-wax" href="/signup">Start 30-day free trial</a>
        <a class="btn btn-ghost" href="#demo">See the encryption live</a>
      </div>
      <ul class="hero-facts">
        <li><b>€9</b> a month, flat</li>
        <li><b>10 min</b> to go live</li>
        <li><b>8</b> reporter languages</li>
      </ul>
    </div>
    <div class="hero2-art">${raw(ENVELOPE_SVG)}</div>
  </div></section>
</main>
</div>

<section class="demo" id="demo"><div class="wrap">
  <h2>Type a report. Watch what reaches our server.</h2>
  <p class="muted prose">This runs in your browser with the same Web Crypto code the reporting page uses. Change the text and see the ciphertext change.</p>
  <div class="demo-grid">
    <div class="demo-pane">
      <label class="demo-label" for="demo-input">What the employee writes</label>
      <textarea id="demo-input" class="input demo-input" maxlength="600">The warehouse manager sells stock off the books every Friday. I have photos of the delivery notes.</textarea>
      <p class="small muted">Stays on the device until it's encrypted.</p>
    </div>
    <div class="demo-arrow" aria-hidden="true"><span class="demo-lock"></span></div>
    <div class="demo-pane demo-out">
      <span class="demo-label">What ${n} stores</span>
      <pre id="demo-output" class="demo-cipher" aria-live="off">Encrypting…</pre>
      <p class="small demo-note">AES-256-GCM with a key only your handlers hold. Without it, this is noise.</p>
    </div>
  </div>
</div></section>

<section class="timeline-sec"><div class="wrap">
  <h2>The deadlines, kept for you</h2>
  <ol class="timeline">
    <li><span class="tl-when">Day 0</span><strong>A report arrives</strong><span>The employee gets a case code instead of giving their name. Your handlers see a new case with both deadlines already set.</span></li>
    <li><span class="tl-when">Day 7</span><strong>Acknowledge receipt</strong><span>One click sends the acknowledgement. Cases close to the deadline turn amber, overdue ones turn red, and a daily digest reminds you.</span></li>
    <li><span class="tl-when">Month 3</span><strong>Give feedback</strong><span>Mark the reply that tells the reporter what you did. The record shows you met the duty, with a full audit log.</span></li>
  </ol>
</div></section>

<section class="who-sec"><div class="wrap">
  <h2>Who can read a report?</h2>
  <div class="table-wrap"><table class="who">
    <thead><tr><th scope="col"></th><th scope="col">The reporter</th><th scope="col">Your handlers</th><th scope="col">${n}</th><th scope="col">Our hosting provider</th><th scope="col">Someone with a database copy</th></tr></thead>
    <tbody>
      <tr><th scope="row">Report text and files</th><td class="yes">Yes</td><td class="yes">Yes</td><td class="no">No</td><td class="no">No</td><td class="no">No</td></tr>
      <tr><th scope="row">Reporter's identity</th><td class="yes">Yes</td><td class="no">Only if they share it</td><td class="no">No</td><td class="no">No</td><td class="no">No</td></tr>
      <tr><th scope="row">Case deadlines and status</th><td class="yes">Yes</td><td class="yes">Yes</td><td class="yes">Yes</td><td class="no">No</td><td class="part">Dates only</td></tr>
    </tbody>
  </table></div>
</div></section>

<section class="lang-band" aria-label="Reporter languages"><div class="wrap">
  <p class="lang-intro">The reporting page speaks the language of your staff</p>
  <ul class="phrases">${PHRASES.map(([l, p]) => html`<li lang="${l}"><span class="ph">${p}</span><span class="code-tag">${l.toUpperCase()}</span></li>`)}</ul>
</div></section>

<section class="price-sec" id="pricing"><div class="wrap">
  <h2>A fair price for a legal duty</h2>
  <div class="price-compare" role="img" aria-label="Monthly price: ${n} €9, typical competitors €29 to €99">
    <div class="pc-row"><span class="pc-name">${n} Starter</span><span class="pc-bar pc-us"><span>€9</span></span></div>
    <div class="pc-row"><span class="pc-name">Typical EU tools, entry plan</span><span class="pc-bar pc-them1"><span>€29</span></span></div>
    <div class="pc-row"><span class="pc-name">Typical EU tools, mid plan</span><span class="pc-bar pc-them2"><span>€99</span></span></div>
  </div>
  <div class="table-wrap"><table class="pricing">
    <thead><tr><th scope="col">Plan</th><th scope="col">For</th><th scope="col">Price</th><th scope="col">Includes</th></tr></thead>
    <tbody>
      <tr><td><strong>Free</strong></td><td>Under 50 employees</td><td class="price">€0</td><td>Reporting page, 1 handler, all languages</td></tr>
      <tr class="featured"><td><strong>Starter</strong></td><td>50 to 249 employees</td><td class="price">€9<span class="small muted"> / month</span></td><td>3 handlers, reminders, audit log, encrypted files</td></tr>
      <tr><td><strong>Growth</strong></td><td>250 employees or more</td><td class="price">€19<span class="small muted"> / month</span></td><td>10 handlers, everything in Starter</td></tr>
      <tr><td><strong>Partner</strong></td><td>Accountants, law firms, external ombudspersons</td><td class="price">€49<span class="small muted"> / month</span></td><td>25 handlers, run channels for your clients</td></tr>
    </tbody>
  </table></div>
  <p class="small muted">Prices exclude VAT. Yearly billing gets two months free. No setup fee, no per-report fees.</p>
</div></section>

<section class="faq-sec"><div class="wrap">
  <h2>Questions companies ask</h2>
  <div class="faq">
    <details><summary>Do we really need this?</summary><p>If you have 50 or more employees in an EU country, yes. National laws such as the German HinSchG, Czech Act 171/2023 and the French Loi Waserman require an internal reporting channel, with fines for not having one.</p></details>
    <details><summary>Can the employee stay anonymous?</summary><p>Yes. They don't create an account or give a name. We don't store IP addresses and the reporting page sets no cookies. They follow up with the case code from their receipt.</p></details>
    <details><summary>What if we lose the password?</summary><p>At sign-up you get a recovery code. With it, the account owner sets a new password and keeps access. Without any password or the recovery code, reports can't be decrypted by anyone, us included. That is the point.</p></details>
    <details><summary>Where is the data?</summary><p>On Cloudflare's network, encrypted before it leaves the reporter's device. We can't read it even under pressure, because we never hold the key.</p></details>
    <details><summary>Can our accountant or lawyer run it for us?</summary><p>Yes. The Partner plan lets an external ombudsperson handle reports for several client companies.</p></details>
  </div>
</div></section>

<section class="cta-band"><div class="wrap cta-inner">
  <h2>Your channel can be live before lunch</h2>
  <a class="btn btn-wax" href="/signup">Start free trial</a>
</div></section>
${siteFooter(env)}`,
  });
}

export function securityPage(env: Env, user: SessionUser | null) {
  return page({
    env, title: `Security | ${env.APP_NAME}`,
    body: html`${siteHeader(env, user)}
<main id="main"><div class="wrap prose section">
  <h1>How ${env.APP_NAME} protects reporters</h1>
  <h2>End-to-end encryption</h2>
  <p>When your company signs up, the browser creates a key pair. The private key is locked with each handler's password before it leaves the browser, so our servers only ever store it in encrypted form.</p>
  <p>A report is encrypted in the reporter's browser with your company's public key (ECDH P-256 and AES-256-GCM, using the browser's built-in Web Crypto). We store only the encrypted text. Replies to the reporter are encrypted to a key that only their case code unlocks.</p>
  <h2>Anonymity</h2>
  <p>The reporting page sets no cookies, loads nothing from third parties except Cloudflare's bot check, and we don't store IP addresses. Rate limits use a one-way hash of the address that changes every day.</p>
  <h2>Passwords</h2>
  <p>Your password never reaches us. The browser derives two keys from it with PBKDF2-SHA256 (600,000 iterations): one unlocks your company key, the other signs you in. We hash the sign-in key again with a per-user salt and a secret pepper.</p>
  <h2>What this means for you</h2>
  <p>If every handler forgets their password and the recovery code is lost, nobody can read existing reports, including us. Keep the recovery code from sign-up somewhere safe.</p>
  <h2>Infrastructure</h2>
  <p>We run on Cloudflare Workers with data in Cloudflare D1 and R2. Strict content security policy, HSTS, no inline scripts, same-site cookies, origin checks on every change, account lockout after five failed sign-ins and an audit log for every case action.</p>
</div></main>
${siteFooter(env)}`,
  });
}

export function legalPage(env: Env, user: SessionUser | null, kind: 'privacy' | 'terms') {
  const body = kind === 'privacy'
    ? html`<h1>Privacy notice</h1>
<p>This notice is a draft for the MVP and will be replaced by the final text from the operating company before launch.</p>
<h2>Reporters</h2><p>We do not collect names, IP addresses or device identifiers from people who use a reporting page. Report contents are encrypted in the browser and can only be read by the company's appointed handlers. The company is the controller for report data; we act as processor.</p>
<h2>Customers</h2><p>For company accounts we store the name and email of each handler, sign-in records and billing details handled by our payment provider, Paddle.</p>
<h2>Retention</h2><p>Companies delete cases when they are no longer needed. Deleted cases and files are removed immediately from our database and storage.</p>`
    : html`<h1>Terms of service</h1>
<p>These terms are a draft for the MVP and will be replaced by the final text from the operating company before launch.</p>
<p>You are responsible for appointing impartial handlers, following up on reports and meeting the deadlines that apply to you. We provide the software and keep it available and secure. Because reports are end-to-end encrypted, we cannot recover them if you lose all passwords and your recovery code.</p>`;
  return page({ env, title: `${kind === 'privacy' ? 'Privacy' : 'Terms'} | ${env.APP_NAME}`,
    body: html`${siteHeader(env, user)}<main id="main"><div class="wrap prose section">${body}</div></main>${siteFooter(env)}` });
}

export function notFound(env: Env) {
  return page({ env, title: 'Page not found', noindex: true, body: html`<main id="main" class="auth"><h1>Page not found</h1>
<p>Check the address. If someone sent you a link to a reporting page, ask them for it again.</p><p><a href="/">Go to the home page</a></p></main>` });
}
