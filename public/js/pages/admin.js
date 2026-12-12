import { api, $, h, toast, fmtDate, formatBytes } from '../lib.js';

const PLANS = ['trial', 'free', 'starter', 'growth', 'partner'];

async function load() {
  const { orgs, totals } = await api('/api/admin/orgs');
  $('#totals').replaceChildren(
    h('li', {}, h('b', {}, totals.orgs), 'organisations'), h('li', {}, h('b', {}, totals.users), 'handlers'),
    h('li', {}, h('b', {}, totals.cases), 'cases'), h('li', {}, h('b', {}, formatBytes(totals.bytes)), 'encrypted files'));
  $('#orgs').replaceChildren(h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', {}, h('tr', {}, ['Organisation', 'Country', 'Size', 'Plan', 'Handlers', 'Cases', 'Overdue', 'Created', 'Status'].map((x) => h('th', { scope: 'col' }, x)))),
    h('tbody', {}, orgs.map((o) => {
      const plan = h('select', { class: 'input', 'aria-label': `Plan for ${o.name}` }, PLANS.map((p) => h('option', { value: p, selected: p === o.plan }, p)));
      plan.onchange = async () => { try { await api(`/api/admin/orgs/${o.id}/plan`, { method: 'POST', body: { plan: plan.value } }); toast('Plan changed'); } catch (e) { toast(e.message); } };
      const btn = h('button', { class: o.status === 'active' ? 'btn btn-danger btn-small' : 'btn btn-secondary btn-small', type: 'button' }, o.status === 'active' ? 'Suspend' : 'Reactivate');
      btn.onclick = async () => {
        try { await api(`/api/admin/orgs/${o.id}/status`, { method: 'POST', body: { status: o.status === 'active' ? 'suspended' : 'active' } }); load(); } catch (e) { toast(e.message); }
      };
      return h('tr', {}, h('td', {}, h('strong', {}, o.name), h('br'), h('a', { class: 'small', href: `/r/${o.slug}`, target: '_blank', rel: 'noopener' }, `/r/${o.slug}`)),
        h('td', {}, o.country), h('td', {}, o.employee_band), h('td', {}, plan), h('td', {}, o.users), h('td', {}, o.cases),
        h('td', {}, o.overdue ? h('span', { class: 'chip chip-overdue' }, o.overdue) : '0'), h('td', {}, fmtDate(o.created_at)), h('td', {}, btn));
    })))));
}
load().catch((err) => $('#orgs').replaceChildren(h('p', { class: 'form-error' }, err.message)));
