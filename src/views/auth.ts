import { html } from 'hono/html';
import type { Env } from '../env';
import { authSplit, botTraps, brand, page, turnstileWidget } from './layout';

const COUNTRIES: [string, string][] = [
  ['AT', 'Austria'], ['BE', 'Belgium'], ['BG', 'Bulgaria'], ['HR', 'Croatia'], ['CY', 'Cyprus'], ['CZ', 'Czechia'], ['DK', 'Denmark'], ['EE', 'Estonia'],
  ['FI', 'Finland'], ['FR', 'France'], ['DE', 'Germany'], ['GR', 'Greece'], ['HU', 'Hungary'], ['IE', 'Ireland'], ['IT', 'Italy'], ['LV', 'Latvia'],
  ['LT', 'Lithuania'], ['LU', 'Luxembourg'], ['MT', 'Malta'], ['NL', 'Netherlands'], ['PL', 'Poland'], ['PT', 'Portugal'], ['RO', 'Romania'],
  ['SK', 'Slovakia'], ['SI', 'Slovenia'], ['ES', 'Spain'], ['SE', 'Sweden'], ['IS', 'Iceland'], ['LI', 'Liechtenstein'], ['NO', 'Norway'],
  ['CH', 'Switzerland'], ['GB', 'United Kingdom'], ['US', 'United States'], ['CA', 'Canada'], ['AU', 'Australia'], ['NZ', 'New Zealand'],
];

function field(name: string, label: string, input: unknown, help?: string) {
  return html`<div class="field" data-field="${name}"><label for="${name}">${label}</label>${help ? html`<p class="help" id="${name}-help">${help}</p>` : ''}${input}<p class="error" id="${name}-error" hidden></p></div>`;
}

export function signupPage(env: Env) {
  return page({
    env, title: `Create your account | ${env.APP_NAME}`, turnstile: true, scripts: ['/js/pages/signup.js'],
    body: authSplit(env, html`
  <p class="auth-brand">${brand(env)}</p>
  <section id="step-form">
    <h1>Create your account</h1>
    <p class="muted">30 days free, no card needed.</p>
    <div class="form-error" id="form-error" role="alert"></div>
    <form id="signup" novalidate>
      ${field('orgName', 'Company name', html`<input class="input" id="orgName" name="orgName" required maxlength="120" autocomplete="organization">`)}
      ${field('slug', 'Reporting page address', html`<input class="input" id="slug" name="slug" required maxlength="40" pattern="[a-z0-9-]+" autocapitalize="none" spellcheck="false">`,
        `Your staff will use ${new URL(env.APP_URL).host}/r/your-address`)}
      ${field('country', 'Country', html`<select class="input" id="country" name="country" required><option value="">Choose…</option>${COUNTRIES.map(([c, n]) => html`<option value="${c}">${n}</option>`)}</select>`)}
      ${field('band', 'Number of employees', html`<select class="input" id="band" name="band"><option value="1-49">1 to 49</option><option value="50-249" selected>50 to 249</option><option value="250+">250 or more</option></select>`)}
      ${field('name', 'Your name', html`<input class="input" id="name" name="name" required maxlength="120" autocomplete="name">`)}
      ${field('email', 'Work email', html`<input class="input" id="email" name="email" type="email" required maxlength="254" autocomplete="email">`)}
      ${field('password', 'Password', html`<input class="input" id="password" name="password" type="password" required minlength="12" autocomplete="new-password" aria-describedby="password-help">`,
        'At least 12 characters. It unlocks your reports, so we cannot reset it for you.')}
      <div class="field" data-field="terms"><label class="choice"><input type="checkbox" id="terms" name="terms"> <span>I accept the <a href="/legal/terms" target="_blank">terms</a> and the <a href="/legal/privacy" target="_blank">privacy notice</a>.</span></label><p class="error" id="terms-error" hidden></p></div>
      ${botTraps()}
      ${turnstileWidget(env)}
      <button class="btn btn-primary" type="submit">Create account</button>
    </form>
    <p class="small muted">Already have an account? <a href="/login">Sign in</a></p>
  </section>
  <section id="step-recovery" hidden>
    <h1>Save your recovery code</h1>
    <p>This code is the only way back in if you forget your password. We can't see your reports, so we can't reset access for you.</p>
    <p class="recovery" id="recovery-code"></p>
    <div class="btn-row"><button class="btn btn-secondary" type="button" id="copy-recovery">Copy code</button><button class="btn btn-secondary" type="button" id="download-recovery">Download as a text file</button></div>
    <div class="field"><label class="choice"><input type="checkbox" id="saved"> <span>I saved the recovery code somewhere safe, outside this computer.</span></label></div>
    <button class="btn btn-primary" type="button" id="continue" disabled>Go to dashboard</button>
  </section>
`),
  });
}

export function loginPage(env: Env) {
  return page({
    env, title: `Sign in | ${env.APP_NAME}`, turnstile: true, scripts: ['/js/pages/login.js'],
    body: authSplit(env, html`
  <p class="auth-brand">${brand(env)}</p>
  <h1>Sign in</h1>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="login" novalidate>
    ${field('email', 'Email', html`<input class="input" id="email" name="email" type="email" required autocomplete="username">`)}
    ${field('password', 'Password', html`<input class="input" id="password" name="password" type="password" required autocomplete="current-password">`)}
    ${turnstileWidget(env)}
    <button class="btn btn-primary" type="submit">Sign in</button>
  </form>
  <p class="small muted">Forgot your password? <a href="/recover">Use your recovery code</a>. New here? <a href="/signup">Create an account</a></p>
`),
  });
}

export function unlockPage(env: Env) {
  return page({
    env, title: `Unlock | ${env.APP_NAME}`, scripts: ['/js/pages/unlock.js'], noindex: true,
    body: authSplit(env, html`
  <p class="auth-brand">${brand(env)}</p>
  <h1>Unlock your reports</h1>
  <p class="muted">Your keys are cleared when you close the browser. Enter your password to read reports again.</p>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="unlock" novalidate>
    ${field('password', 'Password', html`<input class="input" id="password" name="password" type="password" required autocomplete="current-password">`)}
    <button class="btn btn-primary" type="submit">Unlock</button>
  </form>
`),
  });
}

export function recoverPage(env: Env) {
  return page({
    env, title: `Recover access | ${env.APP_NAME}`, turnstile: true, scripts: ['/js/pages/recover.js'],
    body: authSplit(env, html`
  <p class="auth-brand">${brand(env)}</p>
  <h1>Recover access</h1>
  <p class="muted">For account owners. Use the recovery code you saved when you created the account, then choose a new password.</p>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="recover" novalidate>
    ${field('email', 'Owner email', html`<input class="input" id="email" name="email" type="email" required autocomplete="username">`)}
    ${field('code', 'Recovery code', html`<input class="input code" id="code" name="code" required autocomplete="off" spellcheck="false">`)}
    ${field('password', 'New password', html`<input class="input" id="password" name="password" type="password" required minlength="12" autocomplete="new-password">`, 'At least 12 characters.')}
    ${turnstileWidget(env)}
    <button class="btn btn-primary" type="submit">Set new password</button>
  </form>
  <p class="small muted">Not the owner? Ask your account owner to invite you again.</p>
`),
  });
}

export function invitePage(env: Env) {
  return page({
    env, title: `Join your team | ${env.APP_NAME}`, turnstile: true, scripts: ['/js/pages/invite.js'], noindex: true,
    body: authSplit(env, html`
  <p class="auth-brand">${brand(env)}</p>
  <h1 id="title">Join your team</h1>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="invite" novalidate hidden>
    <p id="invite-info" class="muted"></p>
    ${field('name', 'Your name', html`<input class="input" id="name" name="name" required maxlength="120" autocomplete="name">`)}
    ${field('password', 'Password', html`<input class="input" id="password" name="password" type="password" required minlength="12" autocomplete="new-password">`,
      'At least 12 characters. It unlocks reports, so nobody can reset it for you.')}
    ${turnstileWidget(env)}
    <button class="btn btn-primary" type="submit">Join and sign in</button>
  </form>
`),
  });
}
