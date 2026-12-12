import { api, $, setBusy, showFormError, turnstileToken, resetTurnstile, copyText, downloadBlob, ApiError } from '../lib.js';
import { b64, randomBytes, randomCode, deriveFromSecret, generateKeyPair, exportPublicKey, wrapPrivateKey, storeOrgKey } from '../crypto.js';

const ITER = 600000;
const form = $('#signup');
const slug = $('#slug');
let slugTouched = false;
slug.addEventListener('input', () => { slugTouched = true; });
$('#orgName').addEventListener('input', (e) => {
  if (slugTouched) return;
  slug.value = e.target.value.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  const f = form.elements;
  const fields = {};
  if (f.password.value.length < 12) fields.password = 'Use at least 12 characters.';
  if (!f.terms.checked) fields.terms = 'Accept the terms to continue.';
  if (Object.keys(fields).length) return showFormError(form, new ApiError('Check the highlighted fields.', 400, fields));
  setBusy(btn, true, 'Creating your encryption keys…');
  try {
    const kdfSalt = b64(randomBytes(16));
    const { authKey, wrapKey } = await deriveFromSecret(f.password.value, kdfSalt, ITER);
    const pair = await generateKeyPair();
    const recoveryCode = randomCode(24);
    const recSalt = b64(randomBytes(16));
    const rec = await deriveFromSecret(recoveryCode.replace(/-/g, ''), recSalt, ITER);
    const res = await api('/api/auth/signup', { method: 'POST', body: {
      orgName: f.orgName.value, slug: f.slug.value, country: f.country.value, band: f.band.value, name: f.name.value, email: f.email.value,
      terms: f.terms.checked, hp: f.website.value, t: Number(f.t.value), turnstile: turnstileToken(form),
      kdfSalt, authKey, wrappedKey: await wrapPrivateKey(pair.privateKey, wrapKey), publicKey: await exportPublicKey(pair.publicKey),
      recovery: { salt: recSalt, authKey: rec.authKey, wrappedKey: await wrapPrivateKey(pair.privateKey, rec.wrapKey) },
    } });
    // Re-import as non-extractable for the session store.
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const sessionKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    await storeOrgKey(res.userId, sessionKey);
    $('#recovery-code').textContent = recoveryCode;
    $('#step-form').hidden = true;
    $('#step-recovery').hidden = false;
    $('#copy-recovery').onclick = (ev) => copyText(recoveryCode, ev.target);
    $('#download-recovery').onclick = () => downloadBlob(new Blob([`Tellseal recovery code for ${f.email.value}\n\n${recoveryCode}\n\nKeep this file offline. It restores access to encrypted reports.\n`], { type: 'text/plain' }), 'tellseal-recovery-code.txt');
    $('#saved').onchange = (ev) => { $('#continue').disabled = !ev.target.checked; };
    $('#continue').onclick = () => { location.href = '/app/settings'; };
    window.scrollTo(0, 0);
  } catch (err) {
    showFormError(form, err);
    resetTurnstile();
  } finally {
    setBusy(btn, false);
  }
});
