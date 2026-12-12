import { api, $, h, toast, setBusy, showFormError, fmtDateTime, ApiError } from '../lib.js';
import { b64, randomBytes, deriveFromSecret, unwrapPrivateKey, wrapPrivateKey } from '../crypto.js';

const form = $('#password-form');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  if (form.elements.next.value.length < 12) return showFormError(form, new ApiError('Use at least 12 characters for the new password.', 400));
  setBusy(btn, true, 'Re-encrypting your key…');
  try {
    const me = await api('/api/auth/me');
    const cur = await deriveFromSecret(form.elements.current.value, me.kdfSalt, me.iterations);
    let priv;
    try { priv = await unwrapPrivateKey(me.wrappedKey, cur.wrapKey, true); } catch { throw new Error('Your current password is incorrect.'); }
    const kdfSalt = b64(randomBytes(16));
    const next = await deriveFromSecret(form.elements.next.value, kdfSalt, me.iterations);
    await api('/api/auth/password', { method: 'POST', body: { currentAuthKey: cur.authKey, kdfSalt, authKey: next.authKey, wrappedKey: await wrapPrivateKey(priv, next.wrapKey) } });
    form.reset();
    showFormError(form, null);
    toast('Password changed');
  } catch (err) { showFormError(form, err); } finally { setBusy(btn, false); }
});

const LABELS = {
  'org.created': 'Created the account', 'login.ok': 'Signed in', 'login.failed': 'Failed sign-in', 'login.locked': 'Account locked after failed sign-ins',
  'case.received': 'New report received', 'case.viewed': 'Opened case', 'case.reply': 'Replied to reporter', 'case.acknowledged': 'Acknowledged receipt',
  'case.feedback': 'Sent feedback', 'case.note': 'Added internal note', 'case.assigned': 'Changed handler', 'case.deleted': 'Deleted case',
  'invite.created': 'Invited', 'invite.accepted': 'Joined', 'invite.revoked': 'Cancelled an invitation', 'user.removed': 'Removed a team member',
  'org.updated': 'Changed reporting page settings', 'password.changed': 'Changed password', 'password.recovered': 'Recovered access with recovery code',
};

const audit = $('#audit');
if (audit) {
  api('/api/audit').then(({ events }) => {
    audit.replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, ['When', 'Who', 'What', 'Item'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, events.map((ev) => h('tr', {}, h('td', {}, fmtDateTime(ev.created_at)), h('td', {}, ev.name || 'Reporter or system'),
        h('td', {}, LABELS[ev.action] || ev.action.replace(/^case\.status\./, 'Set status to ')), h('td', { class: 'code' }, ev.target || '')))))));
  }).catch((err) => audit.replaceChildren(h('p', { class: 'form-error' }, err.message)));
}
