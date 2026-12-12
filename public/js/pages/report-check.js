import { api, $, h, setBusy, showFormError, turnstileToken, resetTurnstile, fmtDate, fmtDateTime, downloadBlob, formatBytes, ApiError } from '../lib.js';
import { deriveFromCaseCode, unwrapPrivateKey, importPublicKey, exportPublicKey, open, openFile, seal, sealFile } from '../crypto.js';

const t = JSON.parse($('#i18n').textContent);
const main = $('#main');
const lang = main.dataset.lang;
const form = $('#check');
let state = null; // { token, priv, recipients }

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  const code = form.elements.code.value;
  if (code.replace(/[^A-Za-z0-9]/g, '').length !== 20) return showFormError(form, new ApiError(t.err_code, 400));
  setBusy(btn, true);
  try {
    const { authKey: lookupToken, wrapKey } = await deriveFromCaseCode(code);
    const res = await api('/api/r/login', { method: 'POST', body: { lookupToken, slug: main.dataset.slug, turnstile: turnstileToken(form) } });
    const priv = await unwrapPrivateKey(res.case.reporter_wrapped_key, wrapKey);
    state = { token: res.token, priv, recipients: { org: await importPublicKey(res.case.org_public_key), rep: await importPublicKey(res.case.reporter_public_key) } };
    form.reset();
    await render(res.case);
    $('#login-section').hidden = true;
    $('#case-section').hidden = false;
    $('#case-title').focus();
  } catch (err) {
    showFormError(form, err.status === 404 ? new ApiError(t.err_code, 404) : err.status ? err : new Error(t.err_generic));
    resetTurnstile();
  } finally {
    setBusy(btn, false);
  }
});

function attachmentList(list) {
  if (!list.length) return null;
  return h('ul', { class: 'files' }, list.map((a) => {
    const btn = h('button', { class: 'btn btn-quiet btn-small', type: 'button' }, `${t.download} (${formatBytes(a.size)})`);
    btn.onclick = async () => {
      const res = await api(`/api/r/attachments/${a.id}`, { raw: true, headers: { 'X-Case-Token': state.token } });
      const file = await openFile(a.meta_ct, await res.arrayBuffer(), 'rep', state.priv);
      downloadBlob(file.blob, file.name);
    };
    return h('li', { 'data-sensitive': true }, btn);
  }));
}

async function render(k) {
  $('#case-title').textContent = `${k.org_name}: ${k.ref}`;
  $('#case-status').textContent = t[`status_${k.status}`] || k.status;
  $('#case-received').textContent = fmtDate(k.created_at, lang);
  const report = await open(k.payload_ct, 'rep', state.priv);
  const dl = h('dl', { class: 'kv', 'data-sensitive': true },
    h('dt', {}, t.category_label), h('dd', {}, t[`cat_${report.category}`] || report.category),
    h('dt', {}, t.what_label), h('dd', {}, report.what),
    report.when && [h('dt', {}, t.when_label), h('dd', {}, report.when)],
    report.where && [h('dt', {}, t.where_label), h('dd', {}, report.where)],
    report.who && [h('dt', {}, t.who_label), h('dd', {}, report.who)],
    report.contact && [h('dt', {}, t.contact_label), h('dd', {}, report.contact)]);
  $('#case-report').replaceChildren(dl, attachmentList(k.attachments.filter((a) => !a.message_id && a.uploaded_by === 'reporter')) || '');
  const thread = $('#thread');
  thread.replaceChildren();
  for (const m of k.messages) {
    let body;
    try { body = (await open(m.body_ct, 'rep', state.priv)).text; } catch { body = '…'; }
    thread.append(h('li', { class: m.sender === 'staff' ? 'from-staff' : '', 'data-sensitive': true },
      h('div', { class: 'meta' }, `${m.sender === 'staff' ? t.handler : t.you}, ${fmtDateTime(m.created_at, lang)}`),
      h('div', { class: 'body' }, body),
      attachmentList(k.attachments.filter((a) => a.message_id === m.id))));
  }
  $('#no-messages').hidden = k.messages.some((m) => m.sender === 'staff');
  const closed = k.status === 'closed';
  $('#closed-note').hidden = !closed;
  $('#reply').hidden = closed;
}

$('#reply').addEventListener('submit', async (e) => {
  e.preventDefault();
  const replyForm = e.target;
  const btn = replyForm.querySelector('button[type="submit"]');
  const text = $('#reply-body').value.trim();
  const files = [...$('#reply-files').files];
  if (!text && !files.length) return;
  if (files.some((x) => x.size > 10 * 1024 * 1024)) return showFormError(replyForm, new Error(t.err_file), $('#reply-error'));
  setBusy(btn, true, t.sending);
  try {
    const res = await api('/api/r/messages', { method: 'POST', headers: { 'X-Case-Token': state.token },
      body: { bodyCt: await seal({ text }, state.recipients) } });
    for (const file of files) {
      const enc = await sealFile(file, state.recipients);
      await api('/api/r/attachments', { method: 'POST', body: enc.body, headers: { 'X-Case-Token': state.token, 'X-Attachment-Meta': btoa(enc.meta), 'X-Message-Id': res.id } });
    }
    replyForm.reset();
    showFormError(replyForm, null, $('#reply-error'));
    const fresh = await api('/api/r/case', { headers: { 'X-Case-Token': state.token } });
    await render(fresh.case);
  } catch (err) {
    showFormError(replyForm, err.status ? err : new Error(t.err_generic), $('#reply-error'));
  } finally {
    setBusy(btn, false);
  }
});
