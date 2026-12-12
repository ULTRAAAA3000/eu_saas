import { api, $, setBusy, showFormError } from '../lib.js';
import { deriveFromSecret, unwrapPrivateKey, storeOrgKey } from '../crypto.js';

const form = $('#unlock');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  setBusy(btn, true, 'Unlocking…');
  try {
    const me = await api('/api/auth/me');
    const { wrapKey } = await deriveFromSecret(form.elements.password.value, me.kdfSalt, me.iterations);
    let key;
    try { key = await unwrapPrivateKey(me.wrappedKey, wrapKey); } catch { throw new Error('That password is incorrect.'); }
    await storeOrgKey(me.user.id, key);
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/app') ? next : '/app';
  } catch (err) {
    showFormError(form, err);
  } finally {
    setBusy(btn, false);
  }
});
