import { api, $, setBusy, showFormError, turnstileToken, resetTurnstile, ApiError } from '../lib.js';
import { b64, randomBytes, deriveFromSecret, unwrapPrivateKey, wrapPrivateKey, storeOrgKey } from '../crypto.js';

const form = $('#recover');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = form.elements;
  const btn = form.querySelector('button[type="submit"]');
  if (f.password.value.length < 12) return showFormError(form, new ApiError('Check the highlighted fields.', 400, { password: 'Use at least 12 characters.' }));
  setBusy(btn, true, 'Checking your code…');
  try {
    const email = f.email.value.trim();
    const code = f.code.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const start = await api('/api/auth/recover/start', { method: 'POST', body: { email } });
    const rec = await deriveFromSecret(code, start.salt, start.iterations);
    const { wrappedKey } = await api('/api/auth/recover/key', { method: 'POST', body: { email, recoveryAuthKey: rec.authKey, turnstile: turnstileToken(form) } });
    const priv = await unwrapPrivateKey(wrappedKey, rec.wrapKey, true);
    const kdfSalt = b64(randomBytes(16));
    const next = await deriveFromSecret(f.password.value, kdfSalt, start.iterations);
    const res = await api('/api/auth/recover/finish', { method: 'POST', body: {
      email, recoveryAuthKey: rec.authKey, kdfSalt, authKey: next.authKey, wrappedKey: await wrapPrivateKey(priv, next.wrapKey),
    } });
    const jwk = await crypto.subtle.exportKey('jwk', priv);
    await storeOrgKey(res.userId, await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']));
    location.href = '/app';
  } catch (err) {
    showFormError(form, err);
    resetTurnstile();
  } finally {
    setBusy(btn, false);
  }
});
