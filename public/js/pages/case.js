import { api, $, h, toast, setBusy, showFormError, fmtDate, fmtDateTime, deadlineChip, downloadBlob, formatBytes, STATUS_LABELS } from '../lib.js';
import { importPublicKey, open, openFile, seal, sealFile } from '../crypto.js';
import { requireOrgKey } from './keys.js';

const CATS = { fraud: 'Fraud or financial misconduct', corruption: 'Bribery or corruption', safety: 'Health and safety', environment: 'Environment',
  privacy: 'Data protection and privacy', harassment: 'Harassment or bullying', discrimination: 'Discrimination', competition: 'Competition or procurement',
  money_laundering: 'Money laundering or tax', other: 'Something else' };
const LANGS = { en: 'English', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', pl: 'Polish', cs: 'Czech', nl: 'Dutch' };

const id = $('#case-root').dataset.caseId;
let key, data, recipients;

async function load() {
  key = await requireOrgKey();
  data = await api(`/api/cases/${id}`);
  const org = await api('/api/org');
  recipients = { org: await importPublicKey(org.org.public_key), rep: await importPublicKey(data.case.reporter_public_key) };
  await render();
}

function files(list) {
  if (!list.length) return null;
  return h('ul', { class: 'files' }, list.map((a) => {
    const btn = h('button', { class: 'btn btn-quiet btn-small', type: 'button' }, `Download file (${formatBytes(a.size)})`);
    btn.onclick = async () => {
      try {
        const res = await api(`/api/cases/${id}/attachments/${a.id}`, { raw: true });
        const f = await openFile(a.meta_ct, await res.arrayBuffer(), 'org', key);
        downloadBlob(f.blob, f.name);
      } catch (err) { toast(err.message || 'Could not decrypt the file.'); }
    };
    return h('li', {}, btn);
  }));
}

async function render() {
  const k = data.case;
  document.title = `${k.ref} | Case`;
  $('#case-title').textContent = `Case ${k.ref}`;
  $('#case-status-chip').replaceChildren(h('span', { class: 'chip chip-status' }, STATUS_LABELS[k.status]));
  $('#facts').replaceChildren(
    h('dt', {}, 'Received'), h('dd', {}, fmtDateTime(k.created_at)),
    h('dt', {}, 'Acknowledge by'), h('dd', {}, deadlineChip(k.ack_due_at, k.acknowledged_at)),
    h('dt', {}, 'Feedback by'), h('dd', {}, k.status === 'closed' && !k.feedback_at ? 'Closed' : deadlineChip(k.feedback_due_at, k.feedback_at)),
    h('dt', {}, 'Reporter language'), h('dd', {}, LANGS[k.locale] || k.locale),
    ...(k.closed_at ? [h('dt', {}, 'Closed'), h('dd', {}, fmtDate(k.closed_at))] : []));
  $('#status').value = k.status === 'new' ? 'acknowledged' : k.status;
  const sel = $('#assignee');
  sel.replaceChildren(h('option', { value: '' }, 'Nobody'), ...data.team.map((u) => h('option', { value: u.id }, u.name)));
  sel.value = k.assignee_id || '';

  let report;
  try { report = await open(k.payload_ct, 'org', key); } catch { report = null; }
  $('#report').replaceChildren(report ? h('dl', { class: 'kv' },
    h('dt', {}, 'Category'), h('dd', {}, CATS[report.category] || report.category),
    h('dt', {}, 'What happened'), h('dd', {}, report.what),
    h('dt', {}, 'When'), h('dd', {}, report.when || '–'),
    h('dt', {}, 'Where'), h('dd', {}, report.where || '–'),
    h('dt', {}, 'Who is involved'), h('dd', {}, report.who || '–'),
    h('dt', {}, 'Reporter contact'), h('dd', {}, report.contact || 'Anonymous, no contact given'),
  ) : h('p', { class: 'form-error' }, 'This report could not be decrypted with your key.'),
  files(data.attachments.filter((a) => !a.message_id && a.uploaded_by === 'reporter')) || '');

  const thread = $('#thread');
  thread.replaceChildren();
  for (const m of data.messages) {
    let text;
    try { text = (await open(m.body_ct, 'org', key)).text; } catch { text = '(could not decrypt)'; }
    const who = m.sender === 'reporter' ? 'Reporter' : m.author || 'Handler';
    thread.append(h('li', { class: m.internal ? 'internal' : m.sender === 'staff' ? 'from-staff' : '' },
      h('div', { class: 'meta' }, `${who}${m.internal ? ', internal note' : ''}, ${fmtDateTime(m.created_at)}`),
      h('div', { class: 'body' }, text),
      files(data.attachments.filter((a) => a.message_id === m.id))));
  }
  if (!data.messages.length) thread.append(h('li', {}, h('span', { class: 'muted' }, 'No messages yet. Acknowledge receipt within 7 days.')));
  const closed = k.status === 'closed';
  $('#reply').hidden = closed;
  const ackRadio = document.querySelector('input[name="kind"][value="ack"]');
  if (!k.acknowledged_at && ackRadio && !closed) ackRadio.checked = true;
  updateSendLabel();
}

function updateSendLabel() {
  const kind = document.querySelector('input[name="kind"]:checked')?.value;
  $('#reply-send').textContent = { reply: 'Send reply', ack: 'Send acknowledgement', feedback: 'Send feedback', note: 'Save note' }[kind] || 'Send';
}
document.querySelectorAll('input[name="kind"]').forEach((r) => r.addEventListener('change', updateSendLabel));

$('#reply').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const btn = $('#reply-send');
  const text = $('#reply-body').value.trim();
  const kind = form.elements.kind.value;
  const fl = [...$('#reply-files').files];
  if (!text) return showFormError(form, new Error('Write a message first.'));
  setBusy(btn, true, 'Encrypting…');
  try {
    const internal = kind === 'note';
    const to = internal ? { org: recipients.org } : recipients;
    const res = await api(`/api/cases/${id}/messages`, { method: 'POST', body: {
      bodyCt: await seal({ text }, to), internal, acknowledge: kind === 'ack', feedback: kind === 'feedback',
    } });
    for (const f of fl) {
      if (f.size > 10 * 1024 * 1024) { toast(`${f.name} is larger than 10 MB and was skipped.`); continue; }
      const enc = await sealFile(f, to);
      await api(`/api/cases/${id}/attachments`, { method: 'POST', body: enc.body, headers: { 'X-Attachment-Meta': btoa(enc.meta), 'X-Message-Id': res.id } });
    }
    form.reset();
    showFormError(form, null);
    toast({ reply: 'Reply sent', ack: 'Acknowledgement sent', feedback: 'Feedback sent', note: 'Note saved' }[kind]);
    data = await api(`/api/cases/${id}`);
    await render();
  } catch (err) {
    showFormError(form, err);
  } finally {
    setBusy(btn, false);
    updateSendLabel();
  }
});

$('#status').addEventListener('change', async (e) => {
  try {
    await api(`/api/cases/${id}/status`, { method: 'POST', body: { status: e.target.value } });
    toast(`Status changed to ${STATUS_LABELS[e.target.value]}`);
    data = await api(`/api/cases/${id}`);
    await render();
  } catch (err) { toast(err.message); }
});

$('#assignee').addEventListener('change', async (e) => {
  try { await api(`/api/cases/${id}/assign`, { method: 'POST', body: { userId: e.target.value || null } }); toast('Handler changed'); }
  catch (err) { toast(err.message); }
});

$('#delete-case')?.addEventListener('click', async (e) => {
  const btn = e.target;
  if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; btn.textContent = 'Click again to delete for good'; return; }
  try {
    await api(`/api/cases/${id}`, { method: 'DELETE' });
    location.href = '/app?status=closed';
  } catch (err) { toast(err.message); btn.dataset.confirm = ''; btn.textContent = 'Delete case for good'; }
});

load().catch((err) => { if (err.message !== 'locked') $('#form-error').textContent = err.message; });
