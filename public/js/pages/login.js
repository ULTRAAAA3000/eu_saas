import { api, $, setBusy, showFormError, turnstileToken, resetTurnstile } from '../lib.js';
import { deriveFromSecret, unwrapPrivateKey, storeOrgKey } from '../crypto.js';

const form = $('#login');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  setBusy(btn, true, 'Signing in…');
  try {
    const email = form.elements.email.value.trim();
    const pre = await api('/api/auth/prelogin', { method: 'POST', body: { email } });
    const { authKey, wrapKey } = await deriveFromSecret(form.elements.password.value, pre.salt, pre.iterations);
    const res = await api('/api/auth/login', { method: 'POST', body: { email, authKey, turnstile: turnstileToken(form) } });
    await storeOrgKey(res.userId, await unwrapPrivateKey(res.wrappedKey, wrapKey));
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/app') ? next : '/app';
  } catch (err) {
    showFormError(form, err);
    resetTurnstile();
  } finally {
    setBusy(btn, false);
  }
});
