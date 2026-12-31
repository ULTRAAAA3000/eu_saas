import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import type { Env, SessionUser } from '../env';
import { isSuperadmin, turnstileEnabled } from '../lib/security';

type H = HtmlEscapedString | Promise<HtmlEscapedString>;

export const ENVELOPE_SVG = `<svg class="env-svg" viewBox="0 0 520 400" role="img" aria-label="A sealed envelope with a case receipt sliding out">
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

/** Split screen for sign-in style pages: dark sealed-envelope panel + form. */
export function authSplit(env: Env, content: H, tagline = 'Reports stay sealed. Only your handlers hold the key.') {
  return html`<div class="auth-split">
  <aside class="auth-art" aria-hidden="true">
    ${brand(env)}
    <div class="auth-env">${raw(ENVELOPE_SVG)}</div>
    <p class="auth-tagline">${tagline}</p>
  </aside>
  <main id="main" class="auth">${content}</main>
</div>`;
}

export interface PageOpts {
  env: Env;
  title: string;
  body: H;
  scripts?: string[];
  lang?: string;
  turnstile?: boolean;
  description?: string;
  noindex?: boolean;
}

export const ASSET_VERSION = '1';

export function page(o: PageOpts) {
  const ts = o.turnstile && turnstileEnabled(o.env);
  return html`<!doctype html>
<html lang="${o.lang || 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${o.title}</title>
${o.description ? html`<meta name="description" content="${o.description}">` : ''}
${o.noindex ? html`<meta name="robots" content="noindex, nofollow">` : ''}
<meta name="referrer" content="no-referrer">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/public-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/app.css?v=${ASSET_VERSION}">
${ts ? html`<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ''}
${(o.scripts || []).map((s) => html`<script type="module" src="${s}?v=${ASSET_VERSION}"></script>`)}
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
${o.body}
<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>`;
}

/** Turnstile widget (renders nothing in local dev without a site key). */
export function turnstileWidget(env: Env, lang = 'auto') {
  if (!turnstileEnabled(env)) return html`<input type="hidden" name="cf-turnstile-response" value="dev">`;
  return html`<div class="cf-turnstile field" data-sitekey="${env.TURNSTILE_SITE_KEY}" data-language="${lang}" data-theme="light"></div>`;
}

/** Bot traps: honeypot + render time. */
export function botTraps() {
  return html`<div class="hp" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="t" value="${Date.now()}">`;
}

export function brand(env: Env, href = '/') {
  return html`<a class="brand" href="${href}"><span class="brand-mark" aria-hidden="true"></span>${env.APP_NAME}</a>`;
}

export function siteHeader(env: Env, user: SessionUser | null, dark = false) {
  return html`<header class="site-head${dark ? ' on-dark' : ''}"><div class="wrap">
  ${brand(env)}
  <nav class="site-nav" aria-label="Main">
    <a href="/#pricing">Pricing</a>
    <a href="/security">Security</a>
    ${user ? html`<a class="btn btn-primary btn-small" href="/app">Open dashboard</a>`
      : html`<a href="/login">Sign in</a><a class="btn btn-primary btn-small" href="/signup">Start free trial</a>`}
  </nav>
</div></header>`;
}

export function siteFooter(env: Env) {
  return html`<footer class="site-foot"><div class="wrap">
  <span>${env.APP_NAME}. Whistleblowing channel for EU companies. Data hosted in the EU.</span>
  <span><a href="/legal/privacy">Privacy</a> &nbsp; <a href="/legal/terms">Terms</a> &nbsp; <a href="/security">Security</a> &nbsp; <a href="https://gladnod.cc">Cookie consent by Gladnod</a></span>
  ${poweredBy()}
</div></footer>`;
}

export function poweredBy() {
  return html`<span class="powered">Powered by <a href="https://wysb.eu" target="_blank" rel="noopener noreferrer">WYSB</a></span>`;
}

export function appShell(env: Env, user: SessionUser, current: string, title: string, content: H, scripts: string[] = []) {
  const nav = [
    ['cases', '/app', 'Cases'],
    ['team', '/app/team', 'Team'],
    ['settings', '/app/settings', 'Reporting page'],
    ['billing', '/app/billing', 'Billing'],
    ['account', '/app/account', 'Account'],
  ];
  if (isSuperadmin(env, user)) nav.push(['admin', '/admin', 'Platform admin']);
  return page({
    env, title: `${title} | ${env.APP_NAME}`, noindex: true, scripts: ['/js/pages/app-common.js', ...scripts],
    body: html`<div class="app">
  <nav class="app-nav" aria-label="App">
    ${brand(env, '/app')}
    ${nav.map(([k, href, label]) => html`<a class="nav" href="${href}" ${k === current ? raw('aria-current="page"') : ''}>${label}</a>`)}
    <div class="who">${user.name}<br>${user.email}<br><button class="btn btn-quiet btn-small" type="button" id="logout">Sign out</button></div>
  </nav>
  <main class="app-main" id="main" data-user-id="${user.id}" data-role="${user.role}">${content}</main>
</div>`,
  });
}
