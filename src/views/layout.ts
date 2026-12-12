import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import type { Env, SessionUser } from '../env';
import { isSuperadmin, turnstileEnabled } from '../lib/security';

type H = HtmlEscapedString | Promise<HtmlEscapedString>;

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
  <span><a href="/legal/privacy">Privacy</a> &nbsp; <a href="/legal/terms">Terms</a> &nbsp; <a href="/security">Security</a></span>
</div></footer>`;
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
