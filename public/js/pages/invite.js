import { api, $, setBusy, showFormError, turnstileToken, resetTurnstile, ApiError } from '../lib.js';
import { b64, randomBytes, deriveFromSecret, unwrapPrivateKey, wrapPrivateKey, storeOrgKey } from '../crypto.js';

const token = location.pathname.split('/').pop();
const secret = location.hash.slice(1);
const form = $('#invite');
const errBox = $('#form-error');
history.replaceState(null, '', location.pathname); // drop the secret from the address bar

let invite;
(async () => {
  if (!secret) { errBox.textContent = 'This link is incomplete. Copy the whole link from the invitation, including the part after #.'; return; }
  try {
    invite = await api(`/api/auth/invites/${encodeURIComponent(token)}`);
    $('#title').textContent = `Join ${invite.orgName}`;
    $('#invite-info').textContent = `You were invited as ${invite.role} with ${invite.email}.`;
    form.hidden = false;
  } catch (err) { errBox.textContent = err.message; }
})();

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = form.elements;
  const btn = form.querySelector('button[type="submit"]');
  if (f.password.value.length < 12) return showFormError(form, new ApiError('Check the highlighted fields.', 400, { password: 'Use at least 12 characters.' }));
  setBusy(btn, true, 'Setting up your keys…');
  try {
    const inv = await deriveFromSecret(secret, b64(new TextEncoder().encode('ombudly-invite-v1')), 10000);
    const priv = await unwrapPrivateKey(invite.wrappedKey, inv.wrapKey, true);
    const kdfSalt = b64(randomBytes(16));
    const mine = await deriveFromSecret(f.password.value, kdfSalt, invite.iterations);
    const res = await api(`/api/auth/invites/${encodeURIComponent(token)}/accept`, { method: 'POST', body: {
      name: f.name.value, kdfSalt, authKey: mine.authKey, wrappedKey: await wrapPrivateKey(priv, mine.wrapKey), turnstile: turnstileToken(form),
    } });
    const jwk = await crypto.subtle.exportKey('jwk', priv);
    await storeOrgKey(res.userId, await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']));
    location.href = '/app';
  } catch (err) {
    showFormError(form, err.name === 'OperationError' ? new Error('This link is damaged. Ask for a new invitation.') : err);
    resetTurnstile();
  } finally {
    setBusy(btn, false);
  }
});
