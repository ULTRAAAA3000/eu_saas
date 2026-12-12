import { api, $, h, setBusy, showFormError, turnstileToken, resetTurnstile, copyText, fmtDate, ApiError } from '../lib.js';
import { randomCode, deriveFromCaseCode, generateKeyPair, exportPublicKey, wrapPrivateKey, importPublicKey, seal, sealFile } from '../crypto.js';

const t = JSON.parse($('#i18n').textContent);
const main = $('#main');
const form = $('#report');
const MAX = 10 * 1024 * 1024;

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = form.elements;
  const btn = $('#send');
  const files = [...f.files.files];
  const fields = {};
  if (f.what.value.trim().length < 3) fields.what = t.err_what;
  if (files.some((x) => x.size > MAX) || files.length > 10) fields.files = t.err_file;
  if (Object.keys(fields).length) return showFormError(form, new ApiError(fields.what || fields.files, 400, fields));
  setBusy(btn, true, t.sending);
  try {
    const code = randomCode(20);
    const { authKey: lookupToken, wrapKey } = await deriveFromCaseCode(code);
    const reporter = await generateKeyPair();
    const recipients = { org: await importPublicKey(main.dataset.orgKey), rep: reporter.publicKey };
    const report = {
      category: f.category.value, what: f.what.value, when: f.when.value, where: f.where.value, who: f.who.value, contact: f.contact.value,
      locale: main.dataset.lang,
    };
    const res = await api(`/api/r/${main.dataset.slug}/cases`, { method: 'POST', body: {
      category: report.category, locale: report.locale, lookupToken,
      reporterPublicKey: await exportPublicKey(reporter.publicKey), reporterWrappedKey: await wrapPrivateKey(reporter.privateKey, wrapKey),
      payloadCt: await seal(report, recipients), hp: f.website.value, t: Number(f.t.value), turnstile: turnstileToken(form),
    } });
    for (const file of files) {
      const enc = await sealFile(file, recipients);
      await api('/api/r/attachments', { method: 'POST', body: enc.body, headers: { 'X-Case-Token': res.token, 'X-Attachment-Meta': btoa(enc.meta) } });
    }
    form.reset();
    $('#case-code').textContent = code;
    $('#case-ref').textContent = res.ref;
    $('#case-date').textContent = fmtDate(Date.now(), main.dataset.lang);
    $('#copy-code').onclick = (ev) => copyText(code, ev.target, t.copied);
    $('#form-section').hidden = true;
    $('#receipt-section').hidden = false;
    $('#slip').classList.add('is-new');
    $('#receipt-title').focus();
  } catch (err) {
    showFormError(form, err.status ? err : new Error(t.err_generic));
    resetTurnstile();
  } finally {
    setBusy(btn, false);
  }
});

window.addEventListener('beforeunload', (e) => {
  if (!$('#form-section').hidden && form.elements.what.value.trim()) { e.preventDefault(); e.returnValue = ''; }
});
