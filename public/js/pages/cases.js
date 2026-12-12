import { api, $, $$, h, fmtDate, deadlineChip, STATUS_LABELS } from '../lib.js';

const CATS = { fraud: 'Fraud', corruption: 'Corruption', safety: 'Health and safety', environment: 'Environment', privacy: 'Privacy',
  harassment: 'Harassment', discrimination: 'Discrimination', competition: 'Competition', money_laundering: 'Money laundering or tax', other: 'Other' };

const status = new URLSearchParams(location.search).get('status') || 'open';
for (const a of $$('#filters a')) if (a.dataset.status === status) a.setAttribute('aria-current', 'true');

(async () => {
  const root = $('#cases');
  try {
    const [{ cases }, all] = await Promise.all([
      api(`/api/cases${status === 'all' ? '' : `?status=${status}`}`),
      api('/api/cases?status=open'),
    ]);
    const open = all.cases;
    const now = Date.now();
    const overdue = open.filter((c) => (!c.acknowledged_at && c.ack_due_at < now) || (!c.feedback_at && c.feedback_due_at < now)).length;
    const unread = open.filter((c) => c.staff_unread).length;
    $('#stats').replaceChildren(
      h('li', {}, h('b', {}, open.length), 'open cases'),
      h('li', { class: overdue ? 'bad' : '' }, h('b', {}, overdue), 'past a deadline'),
      h('li', {}, h('b', {}, unread), 'with new messages'));
    if (!cases.length) {
      root.replaceChildren(h('div', { class: 'empty' },
        h('h2', {}, status === 'open' ? 'No open cases' : 'No cases here'),
        h('p', { class: 'muted' }, 'When someone uses your reporting page, the case appears here with its deadlines.'),
        h('a', { class: 'btn btn-secondary', href: '/app/settings' }, 'Get your reporting page link')));
      return;
    }
    root.replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, ['Case', 'Category', 'Received', 'Status', 'Acknowledge by', 'Feedback by', 'Handler'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, cases.map((c) => h('tr', {},
        h('td', {}, h('a', { class: 'rowlink code', href: `/app/cases/${c.id}` }, c.ref), c.staff_unread ? h('span', { class: 'chip chip-soon ml' }, 'New message') : ''),
        h('td', {}, CATS[c.category] || c.category),
        h('td', {}, fmtDate(c.created_at)),
        h('td', {}, h('span', { class: 'chip chip-status' }, STATUS_LABELS[c.status])),
        h('td', {}, deadlineChip(c.ack_due_at, c.acknowledged_at)),
        h('td', {}, c.status === 'closed' && !c.feedback_at ? h('span', { class: 'chip' }, 'Closed') : deadlineChip(c.feedback_due_at, c.feedback_at)),
        h('td', {}, c.assignee || h('span', { class: 'muted' }, 'Nobody'))))))));
  } catch (err) {
    root.replaceChildren(h('p', { class: 'form-error' }, err.message));
  }
})();
