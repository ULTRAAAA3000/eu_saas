import { html, raw } from 'hono/html';
import type { Env } from '../env';
import { LOCALE_NAMES, type Locale, type Strings } from '../i18n';
import { CATEGORIES } from '../lib/cases';
import { ENVELOPE_SVG, botTraps, page, poweredBy, turnstileWidget } from './layout';

export interface PortalOrg { slug: string; name: string; intro_text: string; public_key: string; locales: string[] }

const fmt = (s: string, org: string) => (org.endsWith('.') ? s.replace('{org}.', org) : s).replace('{org}', org);
const jsonScript = (id: string, v: unknown) => raw(`<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c')}</script>`);

function band(env: Env, org: PortalOrg, t: Strings, lang: Locale, path: string, title: string, lede?: string, art = false) {
  const home = `/r/${org.slug}${lang !== org.locales[0] ? `?lang=${lang}` : ''}`;
  return html`<header class="tint-band portal-hero"><div class="wrap">
  <div class="band-row">
    <a class="org" href="${home}">${org.name}</a>
    ${org.locales.length > 1 ? html`<form class="lang-switch" method="get" action="${path}">
      <label for="lang">${t.language}</label>
      <select id="lang" name="lang" data-autosubmit>${org.locales.map((l) => html`<option value="${l}" ${l === lang ? raw('selected') : ''}>${LOCALE_NAMES[l as Locale] ?? l}</option>`)}</select>
      <noscript><button class="btn btn-small btn-secondary" type="submit">OK</button></noscript>
    </form>` : ''}
  </div>
  <div class="portal-hero-grid${art ? ' with-art' : ''}">
    <div><h1>${title}</h1>${lede ? html`<p class="lede">${lede}</p>` : ''}</div>
    ${art ? html`<div class="portal-art" aria-hidden="true">${raw(ENVELOPE_SVG)}</div>` : ''}
  </div>
</div></header>`;
}

function footer(env: Env, t: Strings) {
  return html`<footer class="site-foot"><div class="wrap"><span>${t.safety_tip}</span><span>${env.APP_NAME}</span>${poweredBy()}</div></footer>`;
}

export function portalHome(env: Env, org: PortalOrg, t: Strings, lang: Locale) {
  const base = `/r/${org.slug}`;
  const q = lang !== org.locales[0] ? `?lang=${lang}` : '';
  return page({
    env, lang, title: `${t.portal_title} | ${org.name}`, noindex: true, scripts: ['/js/pages/reporter-common.js'],
    body: html`${band(env, org, t, lang, base, t.portal_title, fmt(t.portal_intro, org.name), true)}
<main class="reporter" id="main"><div class="wrap">
  ${org.intro_text ? html`<div class="notice"><p class="report-body">${org.intro_text}</p></div>` : ''}
  <ul class="promises">
    <li><strong>${t.promise_anon_t}</strong><span class="muted">${t.promise_anon_d}</span></li>
    <li><strong>${t.promise_enc_t}</strong><span class="muted">${fmt(t.promise_enc_d, org.name)}</span></li>
    <li><strong>${t.promise_time_t}</strong><span class="muted">${t.promise_time_d}</span></li>
  </ul>
  <div class="btn-row">
    <a class="btn btn-primary" href="${base}/new${q}">${t.make_report}</a>
    <a class="btn btn-secondary" href="${base}/check${q}">${t.check_report}</a>
  </div>
</div></main>
${footer(env, t)}`,
  });
}

export function portalNew(env: Env, org: PortalOrg, t: Strings, lang: Locale) {
  const base = `/r/${org.slug}`;
  const f = (name: string, label: string, input: unknown, help?: string) =>
    html`<div class="field" data-field="${name}"><label for="${name}">${label}</label>${help ? html`<p class="help">${help}</p>` : ''}${input}<p class="error" id="${name}-error" hidden></p></div>`;
  return page({
    env, lang, title: `${t.form_title} | ${org.name}`, noindex: true, turnstile: true, scripts: ['/js/pages/reporter-common.js', '/js/pages/report-new.js'],
    body: html`${band(env, org, t, lang, `${base}/new`, t.form_title, t.promise_enc_d.replace('{org}', org.name))}
<main class="reporter" id="main" data-slug="${org.slug}" data-lang="${lang}" data-org-key="${org.public_key}"><div class="wrap">
  ${jsonScript('i18n', t)}
  <section id="form-section">
    <div class="form-error" id="form-error" role="alert"></div>
    <form id="report" novalidate>
      <fieldset class="field" data-field="category"><legend class="label">${t.category_label}</legend><p class="help">${t.category_help}</p>
        ${CATEGORIES.map((c, i) => html`<label class="choice"><input type="radio" name="category" value="${c}" ${i === CATEGORIES.length - 1 ? raw('checked') : ''}> <span>${(t as any)[`cat_${c}`]}</span></label>`)}
      </fieldset>
      ${f('what', t.what_label, html`<textarea class="input" id="what" name="what" required maxlength="20000"></textarea>`, t.what_help)}
      ${f('when', t.when_label, html`<input class="input" id="when" name="when" maxlength="200">`, t.when_help)}
      ${f('where', t.where_label, html`<input class="input" id="where" name="where" maxlength="500">`)}
      ${f('who', t.who_label, html`<input class="input" id="who" name="who" maxlength="1000">`, t.who_help)}
      ${f('files', t.files_label, html`<input class="input" id="files" name="files" type="file" multiple>`, t.files_help)}
      ${f('contact', t.contact_label, html`<input class="input" id="contact" name="contact" maxlength="300" autocomplete="off">`, t.contact_help)}
      ${botTraps()}
      ${turnstileWidget(env, lang)}
      <button class="btn btn-primary" type="submit" id="send">${t.send}</button>
    </form>
  </section>
  <section id="receipt-section" hidden aria-live="polite">
    <h1 tabindex="-1" id="receipt-title">${t.receipt_title}</h1>
    <p>${t.receipt_save}</p>
    <div class="slip" id="slip">
      <span class="slip-seal" aria-hidden="true"></span>
      <p class="slip-label">${t.receipt_label}</p>
      <p class="slip-code" id="case-code"></p>
      <button class="btn btn-secondary btn-small" type="button" id="copy-code">${t.copy}</button>
      <div class="slip-meta"><span>${t.receipt_ref} <b id="case-ref"></b></span><span>${t.receipt_date} <b id="case-date"></b></span></div>
    </div>
    <p>${t.receipt_next}</p>
    <div class="btn-row"><a class="btn btn-secondary" href="${base}/check${lang !== org.locales[0] ? `?lang=${lang}` : ''}">${t.check_report}</a><a class="btn btn-quiet" href="about:blank">${t.exit}</a></div>
  </section>
</div></main>
${footer(env, t)}`,
  });
}

export function portalCheck(env: Env, org: PortalOrg, t: Strings, lang: Locale) {
  const base = `/r/${org.slug}`;
  return page({
    env, lang, title: `${t.check_title} | ${org.name}`, noindex: true, turnstile: true, scripts: ['/js/pages/reporter-common.js', '/js/pages/report-check.js'],
    body: html`${band(env, org, t, lang, `${base}/check`, t.check_title, t.code_help)}
<main class="reporter" id="main" data-slug="${org.slug}" data-lang="${lang}"><div class="wrap">
  ${jsonScript('i18n', t)}
  <section id="login-section">
    <div class="form-error" id="form-error" role="alert"></div>
    <form id="check" novalidate>
      <div class="field"><label for="code">${t.code_label}</label><p class="help">${t.code_help}</p>
        <input class="input code" id="code" name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
      ${turnstileWidget(env, lang)}
      <button class="btn btn-primary" type="submit">${t.open}</button>
    </form>
  </section>
  <section id="case-section" hidden>
    <h1 tabindex="-1" id="case-title"></h1>
    <dl class="facts"><dt>${t.status}</dt><dd id="case-status"></dd><dt>${t.received_on}</dt><dd id="case-received"></dd></dl>
    <h2 class="section-title">${t.your_report}</h2>
    <div class="panel" id="case-report"></div>
    <h2>${t.messages}</h2>
    <ul class="thread" id="thread"></ul>
    <p class="muted" id="no-messages" hidden>${t.no_messages}</p>
    <p class="notice" id="closed-note" hidden>${t.closed_note}</p>
    <form id="reply" novalidate>
      <div class="form-error" id="reply-error" role="alert"></div>
      <div class="field"><label for="reply-body">${t.reply_label}</label><textarea class="input" id="reply-body" maxlength="20000"></textarea></div>
      <div class="field"><label for="reply-files">${t.files_label}</label><input class="input" id="reply-files" type="file" multiple></div>
      <button class="btn btn-primary" type="submit">${t.send_message}</button>
      <a class="btn btn-quiet" href="about:blank">${t.exit}</a>
    </form>
  </section>
</div></main>
${footer(env, t)}`,
  });
}
