import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { page, siteFooter, siteHeader } from './layout';

export function landing(env: Env, user: SessionUser | null) {
  return page({
    env, title: `${env.APP_NAME}: anonymous whistleblowing channel for EU companies`,
    description: 'A secure, anonymous reporting channel that meets the EU Whistleblower Directive. From €9 a month.',
    body: html`${siteHeader(env, user)}
<main id="main">
  <div class="wrap">
    <section class="hero">
      <div>
        <h1>A reporting channel your staff can trust</h1>
        <p class="lede">Companies with 50 or more employees in the EU must run a confidential channel for reporting wrongdoing. ${env.APP_NAME} gives you one in ten minutes, for €9 a month.</p>
        <div class="btn-row">
          <a class="btn btn-primary" href="/signup">Start 30-day free trial</a>
          <a class="btn btn-secondary" href="/security">How encryption works</a>
        </div>
        <p class="small muted">No card needed for the trial. Free for companies under 50 people.</p>
      </div>
      <div aria-hidden="true">
        <div class="slip">
          <p class="slip-label">Case code</p>
          <p class="slip-code">K7QM-2HXA-9RTB-4WCE-PN3D</p>
          <p class="small">Save this code. You need it to read replies. Nobody can recover it for you.</p>
          <div class="slip-meta"><span>Reference C-0012</span><span>Acknowledge by 19 Dec</span></div>
        </div>
      </div>
    </section>
  </div>

  <section class="section"><div class="wrap">
    <h2>What the law asks of you, and how it's covered</h2>
    <p class="muted prose">Directive (EU) 2019/1937 and national laws such as the German HinSchG, Czech 171/2023 Sb. and French Loi Waserman.</p>
    <dl class="duties">
      <dt>A secure, confidential channel</dt>
      <dd>Reports are encrypted in the reporter's browser before they leave the device. Only your appointed handlers hold the key. We can't read them.</dd>
      <dt>Anonymous reporting</dt>
      <dd>No name, no account and no IP address stored. Reporters get a case code instead.</dd>
      <dt>Acknowledge within 7 days</dt>
      <dd>Every case shows its deadline. Overdue cases turn red, and you get a daily reminder.</dd>
      <dt>Feedback within 3 months</dt>
      <dd>Reply to the reporter through the case code. Mark the reply that counts as feedback, and the deadline closes.</dd>
      <dt>Reports in the local language</dt>
      <dd>The reporting page speaks English, German, French, Spanish, Italian, Polish, Czech and Dutch.</dd>
      <dt>Records and deletion</dt>
      <dd>An audit log of who opened what and when. Delete closed cases when you no longer need them, as GDPR requires.</dd>
    </dl>
  </div></section>

  <section class="section" id="pricing"><div class="wrap">
    <h2>Pricing</h2>
    <p class="muted prose">One flat price per company. No per-report fees, no setup fee. Prices exclude VAT.</p>
    <div class="table-wrap"><table class="pricing">
      <thead><tr><th scope="col">Plan</th><th scope="col">For</th><th scope="col">Price</th><th scope="col">Includes</th></tr></thead>
      <tbody>
        <tr><td><strong>Free</strong></td><td>Under 50 employees</td><td class="price">€0</td><td>Reporting page, 1 handler, all languages</td></tr>
        <tr><td><strong>Starter</strong></td><td>50 to 249 employees</td><td class="price">€9<span class="small muted"> / month</span></td><td>3 handlers, reminders, audit log, files up to 10 MB</td></tr>
        <tr><td><strong>Growth</strong></td><td>250 employees or more</td><td class="price">€19<span class="small muted"> / month</span></td><td>10 handlers, everything in Starter</td></tr>
        <tr><td><strong>Partner</strong></td><td>Accountants, law firms, external ombudspersons</td><td class="price">€49<span class="small muted"> / month</span></td><td>25 handlers, run channels for your clients</td></tr>
      </tbody>
    </table></div>
    <p class="small muted">Yearly billing gets two months free.</p>
  </div></section>

  <section class="section"><div class="wrap prose">
    <h2>Set up in three steps</h2>
    <ol class="steps">
      <li>Create your account. Your browser generates your company's encryption keys.</li>
      <li>Choose the languages for your reporting page and add a short introduction.</li>
      <li>Share the link on your intranet, in the staff handbook or on a poster.</li>
    </ol>
    <div class="btn-row"><a class="btn btn-primary" href="/signup">Start free trial</a></div>
  </div></section>
</main>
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
