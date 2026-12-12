import { api, $, h, toast, setBusy, showFormError, fmtDate, copyText } from '../lib.js';
import { b64, randomBytes, deriveFromSecret, unwrapPrivateKey, wrapPrivateKey } from '../crypto.js';

const role = $('#main').dataset.role;
const me = $('#main').dataset.userId;
const ROLES = { owner: 'Owner', admin: 'Admin', handler: 'Handler' };

async function load() {
  const { users, invites } = await api('/api/team');
  const canManage = role !== 'handler';
  const rows = users.filter((u) => !u.disabled).map((u) => {
    const actions = canManage && u.role !== 'owner' && u.id !== me
      ? h('button', { class: 'btn btn-danger btn-small', type: 'button', onclick: (e) => removeUser(e, u) }, 'Remove') : '';
    return h('tr', {}, h('td', {}, h('strong', {}, u.name)), h('td', {}, u.email), h('td', {}, ROLES[u.role]),
      h('td', {}, u.last_login_at ? fmtDate(u.last_login_at) : 'Never'), h('td', {}, actions));
  });
  const inv = invites.map((i) => h('tr', {}, h('td', {}, h('span', { class: 'muted' }, 'Invited')), h('td', {}, i.email), h('td', {}, ROLES[i.role]),
    h('td', {}, `Link expires ${fmtDate(i.expires_at)}`),
    h('td', {}, canManage ? h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: () => revoke(i.id) }, 'Cancel invitation') : '')));
  $('#team').replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', {}, h('tr', {}, ['Name', 'Email', 'Role', 'Last sign-in', ''].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, rows, inv))));
}

async function removeUser(e, u) {
  const btn = e.target;
  if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; btn.textContent = `Click again to remove ${u.name}`; return; }
  try { await api(`/api/team/${u.id}/disable`, { method: 'POST', body: {} }); toast(`${u.name} removed`); load(); } catch (err) { toast(err.message); }
}

async function revoke(idv) {
  try { await api(`/api/team/invites/${idv}`, { method: 'DELETE' }); toast('Invitation cancelled'); load(); } catch (err) { toast(err.message); }
}

const form = $('#invite');
form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  setBusy(btn, true, 'Preparing secure link…');
  try {
    const mine = await api('/api/auth/me');
    const { wrapKey } = await deriveFromSecret(form.elements.password.value, mine.kdfSalt, mine.iterations);
    let priv;
    try { priv = await unwrapPrivateKey(mine.wrappedKey, wrapKey, true); } catch { throw new Error('Your password is incorrect.'); }
    const token = b64(randomBytes(16));
    const secret = b64(randomBytes(32));
    const inv = await deriveFromSecret(secret, b64(new TextEncoder().encode('ombudly-invite-v1')), 10000);
    await api('/api/team/invites', { method: 'POST', body: {
      email: form.elements.email.value, role: form.elements.role.value, token, wrappedKey: await wrapPrivateKey(priv, inv.wrapKey),
    } });
    const link = `${location.origin}/invite/${token}#${secret}`;
    $('#invite-link').textContent = link;
    $('#invite-result').hidden = false;
    $('#copy-invite').onclick = (ev) => copyText(link, ev.target);
    form.reset();
    showFormError(form, null);
    load();
  } catch (err) {
    showFormError(form, err);
  } finally {
    setBusy(btn, false);
  }
});

load().catch((err) => $('#team').replaceChildren(h('p', { class: 'form-error' }, err.message)));
