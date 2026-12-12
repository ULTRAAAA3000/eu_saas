import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { LOCALES, LOCALE_NAMES } from '../i18n';
import { PLANS } from '../lib/plans';
import { appShell } from './layout';

export function casesPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'cases', 'Cases', html`
<header><h1>Cases</h1>
  <nav class="filters" aria-label="Filter cases" id="filters">
    <a href="?status=open" data-status="open">Open</a><a href="?status=new" data-status="new">New</a>
    <a href="?status=investigating" data-status="investigating">Investigating</a><a href="?status=closed" data-status="closed">Closed</a><a href="?status=all" data-status="all">All</a>
  </nav>
</header>
<ul class="stats" id="stats"></ul>
<div id="cases"><p class="muted">Loading cases…</p></div>`, ['/js/pages/cases.js']);
}

export function casePage(env: Env, user: SessionUser, id: string) {
  return appShell(env, user, 'cases', 'Case', html`
<p><a href="/app">All cases</a></p>
<header><h1 id="case-title">Case</h1><span id="case-status-chip"></span></header>
<div class="form-error" id="form-error" role="alert"></div>
<div class="case-grid" data-case-id="${id}" id="case-root">
  <div>
    <section class="panel" aria-labelledby="report-h"><h2 id="report-h">Report</h2><div id="report"><p class="muted">Decrypting…</p></div></section>
    <h2 class="mt">Conversation and notes</h2>
    <ul class="thread" id="thread"></ul>
    <form id="reply" class="panel" novalidate>
      <div class="field"><label for="reply-body">Message</label>
        <p class="help">Reporters see replies the next time they enter their case code. Internal notes are visible to your team only.</p>
        <textarea class="input" id="reply-body" maxlength="20000" required></textarea></div>
      <div class="field"><label for="reply-files">Files (optional)</label><input class="input" id="reply-files" type="file" multiple></div>
      <fieldset class="field"><legend class="label">Send as</legend>
        <label class="choice"><input type="radio" name="kind" value="reply" checked> <span>Reply to the reporter</span></label>
        <label class="choice"><input type="radio" name="kind" value="ack"> <span>Acknowledgement of receipt (7-day duty)</span></label>
        <label class="choice"><input type="radio" name="kind" value="feedback"> <span>Feedback on the follow-up (3-month duty)</span></label>
        <label class="choice"><input type="radio" name="kind" value="note"> <span>Internal note, not shown to the reporter</span></label>
      </fieldset>
      <button class="btn btn-primary" type="submit" id="reply-send">Send reply</button>
    </form>
  </div>
  <aside class="panel">
    <h2>Details</h2>
    <dl class="facts" id="facts"></dl>
    <hr>
    <div class="field"><label for="status">Status</label>
      <select class="input" id="status"><option value="acknowledged">Acknowledged</option><option value="investigating">Investigating</option><option value="closed">Closed</option></select></div>
    <div class="field"><label for="assignee">Handler</label><select class="input" id="assignee"><option value="">Nobody</option></select></div>
    ${user.role !== 'handler' ? html`<hr><p class="small muted">When the case is closed and you no longer need the records, delete it.</p><button class="btn btn-danger btn-small" type="button" id="delete-case">Delete case for good</button>` : ''}
  </aside>
</div>`, ['/js/pages/case.js']);
}

export function teamPage(env: Env, user: SessionUser) {
  const canManage = user.role !== 'handler';
  return appShell(env, user, 'team', 'Team', html`
<header><h1>Team</h1></header>
<p class="muted prose">Handlers can read and answer every case. Appoint people who are impartial and bound to confidentiality.</p>
<div id="team"><p class="muted">Loading…</p></div>
${canManage ? html`<section class="panel mt" aria-labelledby="inv-h">
  <h2 id="inv-h">Invite a handler</h2>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="invite" novalidate>
    <div class="field" data-field="email"><label for="email">Email</label><input class="input" id="email" type="email" required><p class="error" id="email-error" hidden></p></div>
    <div class="field"><label for="role">Role</label><select class="input" id="role"><option value="handler">Handler: works on cases</option><option value="admin">Admin: also manages team and settings</option></select></div>
    <div class="field"><label for="password">Your password</label><p class="help">Needed to share access to encrypted reports with the new handler.</p><input class="input" id="password" type="password" required autocomplete="current-password"></div>
    <button class="btn btn-primary" type="submit">Create invitation link</button>
  </form>
  <div id="invite-result" hidden><div class="notice"><p>Send this link to the person yourself, for example in a direct message. It works once, for 7 days. Anyone with the link can join, so don't post it in a group.</p></div>
    <p class="recovery" id="invite-link"></p><button class="btn btn-secondary btn-small" type="button" id="copy-invite">Copy link</button></div>
</section>` : ''}`, ['/js/pages/team.js']);
}

export function settingsPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'settings', 'Reporting page', html`
<header><h1>Reporting page</h1></header>
<section class="panel"><h2>Your link</h2>
  <p>Share this address with staff, contractors and suppliers: in your intranet, handbook or on a poster.</p>
  <p class="recovery" id="portal-link"></p>
  <div class="btn-row"><button class="btn btn-secondary btn-small" type="button" id="copy-link">Copy link</button><a class="btn btn-quiet btn-small" id="open-link" target="_blank" rel="noopener">Open the page</a></div>
</section>
<section class="panel mt"><h2>Settings</h2>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="settings" novalidate ${user.role === 'handler' ? raw('inert') : ''}>
    <div class="field" data-field="name"><label for="name">Company name</label><input class="input" id="name" required maxlength="120"><p class="error" id="name-error" hidden></p></div>
    <div class="field"><label for="intro">Introduction for reporters</label><p class="help">Optional. For example, who handles reports and other ways to reach them. Shown in every language as you write it.</p><textarea class="input" id="intro" maxlength="2000"></textarea></div>
    <fieldset class="field"><legend class="label">Languages</legend><p class="help">The first language you tick is the default. Reporters can switch.</p>
      ${LOCALES.map((l) => html`<label class="choice"><input type="checkbox" name="locales" value="${l}"> <span>${LOCALE_NAMES[l]}</span></label>`)}
    </fieldset>
    <button class="btn btn-primary" type="submit">Save changes</button>
  </form>
</section>`, ['/js/pages/settings.js']);
}

export function accountPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'account', 'Account', html`
<header><h1>Account</h1></header>
<section class="panel"><h2>Change password</h2>
  <div class="form-error" id="form-error" role="alert"></div>
  <form id="password-form" novalidate>
    <div class="field"><label for="current">Current password</label><input class="input" id="current" type="password" required autocomplete="current-password"></div>
    <div class="field"><label for="next">New password</label><p class="help">At least 12 characters.</p><input class="input" id="next" type="password" required minlength="12" autocomplete="new-password"></div>
    <button class="btn btn-primary" type="submit">Change password</button>
  </form>
</section>
${user.role !== 'handler' ? html`<section class="panel mt"><h2>Activity log</h2><p class="muted">Who did what, most recent first. Kept for accountability; it never contains report contents.</p><div id="audit"></div></section>` : ''}`,
  ['/js/pages/account.js']);
}

export function billingPage(env: Env, user: SessionUser) {
  const paid = (['starter', 'growth', 'partner'] as const).map((id) => ({ id, ...PLANS[id], price_id: (env as any)[`PADDLE_PRICE_${id.toUpperCase()}`] as string }));
  return appShell(env, user, 'billing', 'Billing', html`
<header><h1>Billing</h1></header>
<div id="billing" data-paddle-token="${env.PADDLE_CLIENT_TOKEN}" data-paddle-env="${env.PADDLE_ENV}" data-email="${user.email}">
  <p id="current-plan" class="muted">Loading…</p>
  <div class="table-wrap"><table class="table"><thead><tr><th>Plan</th><th>For</th><th>Handlers</th><th>Price</th><th></th></tr></thead><tbody>
  ${paid.map((p) => html`<tr><td><strong>${p.name}</strong></td><td>${p.note}</td><td>${p.users}</td><td>${p.price}</td>
    <td>${user.role === 'owner' ? html`<button class="btn btn-secondary btn-small" type="button" data-price="${p.price_id}" data-plan="${p.id}">Choose ${p.name}</button>` : ''}</td></tr>`)}
  </tbody></table></div>
  <p class="small muted mt">Payments are handled by Paddle, our merchant of record. Paddle issues VAT invoices. Companies under 50 people can stay on the free plan.</p>
  <p class="notice" id="billing-off" hidden>Online payment is not switched on yet. Write to us and we'll set up your plan by invoice.</p>
</div>`, ['/js/pages/billing.js']);
}

export function adminPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'admin', 'Platform admin', html`
<header><h1>Platform admin</h1></header>
<p class="muted prose">All customer organisations. Report contents are end-to-end encrypted, so they are not visible here.</p>
<ul class="stats" id="totals"></ul>
<div id="orgs"><p class="muted">Loading…</p></div>`, ['/js/pages/admin.js']);
}
