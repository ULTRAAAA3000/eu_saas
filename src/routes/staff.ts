import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { EMAIL_RE, DAY, clampStr, isB64url, isSealed, now, randomId, sha256 } from '../lib/util';
import { audit, isSuperadmin, rateLimit, requireRole, requireUser } from '../lib/security';
import { STATUSES } from '../lib/cases';
import { LOCALES } from '../i18n';
import { uploadAttachment, downloadAttachment } from './reporter';
import { planLimits } from '../lib/plans';

const s = new Hono<AppEnv>();
s.use('*', requireUser, rateLimit('RL_API', 'staff'));

async function ownCase(c: any, id: string) {
  return c.env.DB.prepare('SELECT * FROM cases WHERE id = ? AND org_id = ?').bind(id, c.get('user').org_id).first();
}

s.get('/cases', async (c) => {
  const u = c.get('user')!;
  const status = c.req.query('status');
  const where = status && (STATUSES as readonly string[]).includes(status) ? 'AND status = ?' : status === 'open' ? "AND status != 'closed'" : '';
  const stmt = c.env.DB.prepare(`SELECT c.id, c.ref, c.status, c.category, c.locale, c.created_at, c.ack_due_at, c.acknowledged_at, c.feedback_due_at,
    c.feedback_at, c.closed_at, c.updated_at, c.staff_unread, u.name AS assignee FROM cases c LEFT JOIN users u ON u.id = c.assignee_id
    WHERE c.org_id = ? ${where} ORDER BY c.created_at DESC LIMIT 500`);
  const { results } = await (where === 'AND status = ?' ? stmt.bind(u.org_id, status) : stmt.bind(u.org_id)).all();
  return c.json({ cases: results });
});

s.get('/cases/:id', async (c) => {
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  const db = c.env.DB;
  const [{ results: messages }, { results: attachments }, { results: team }] = await Promise.all([
    db.prepare(`SELECT m.id, m.sender, m.internal, m.body_ct, m.created_at, u.name AS author FROM messages m LEFT JOIN users u ON u.id = m.user_id
      WHERE m.case_id = ? ORDER BY m.created_at`).bind(k.id).all(),
    db.prepare('SELECT id, message_id, size, meta_ct, uploaded_by, created_at FROM attachments WHERE case_id = ? ORDER BY created_at').bind(k.id).all(),
    db.prepare('SELECT id, name FROM users WHERE org_id = ? AND disabled = 0 ORDER BY name').bind(k.org_id).all(),
  ]);
  if (k.staff_unread) await db.prepare('UPDATE cases SET staff_unread = 0 WHERE id = ?').bind(k.id).run();
  await audit(c.env, k.org_id, c.get('user')!.id, 'case.viewed', k.ref);
  const { lookup_hash, reporter_wrapped_key, ...safe } = k;
  return c.json({ case: safe, messages, attachments, team });
});

/** Staff reply or internal note. Flags: acknowledge (7-day duty), feedback (3-month duty). */
s.post('/cases/:id/messages', async (c) => {
  const u = c.get('user')!;
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  if (!isSealed(b.bodyCt, 60_000)) return c.json({ error: 'Encryption failed. Unlock your keys and try again.' }, 400);
  const internal = b.internal === true;
  const t = now();
  const mid = randomId();
  const stmts = [
    c.env.DB.prepare('INSERT INTO messages (id, case_id, sender, user_id, internal, body_ct, created_at) VALUES (?, ?, \'staff\', ?, ?, ?, ?)')
      .bind(mid, k.id, u.id, internal ? 1 : 0, b.bodyCt, t),
  ];
  if (!internal) {
    let status = k.status;
    let ackAt = k.acknowledged_at;
    let fbAt = k.feedback_at;
    let fbDue = k.feedback_due_at;
    if (b.acknowledge === true && !ackAt) {
      ackAt = t;
      fbDue = Math.min(k.feedback_due_at, t + 90 * DAY);
      if (status === 'new') status = 'acknowledged';
    }
    if (b.feedback === true) { fbAt = fbAt ?? t; if (!ackAt) ackAt = t; }
    stmts.push(c.env.DB.prepare(`UPDATE cases SET status = ?, acknowledged_at = ?, feedback_at = ?, feedback_due_at = ?, reporter_unread = 1, updated_at = ? WHERE id = ?`)
      .bind(status, ackAt, fbAt, fbDue, t, k.id));
  }
  await c.env.DB.batch(stmts);
  await audit(c.env, k.org_id, u.id, internal ? 'case.note' : b.acknowledge ? 'case.acknowledged' : b.feedback ? 'case.feedback' : 'case.reply', k.ref);
  return c.json({ ok: true, id: mid });
});

s.post('/cases/:id/status', async (c) => {
  const u = c.get('user')!;
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(STATUSES as readonly string[]).includes(b.status) || b.status === 'new') return c.json({ error: 'Unknown status.' }, 400);
  const t = now();
  await c.env.DB.prepare('UPDATE cases SET status = ?, closed_at = ?, acknowledged_at = COALESCE(acknowledged_at, ?), updated_at = ? WHERE id = ?')
    .bind(b.status, b.status === 'closed' ? t : null, t, t, k.id).run();
  await audit(c.env, k.org_id, u.id, `case.status.${b.status}`, k.ref);
  return c.json({ ok: true });
});

s.post('/cases/:id/assign', async (c) => {
  const u = c.get('user')!;
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  if (b.userId) {
    const ok = await c.env.DB.prepare('SELECT 1 FROM users WHERE id = ? AND org_id = ? AND disabled = 0').bind(b.userId, u.org_id).first();
    if (!ok) return c.json({ error: 'Unknown team member.' }, 400);
  }
  await c.env.DB.prepare('UPDATE cases SET assignee_id = ?, updated_at = ? WHERE id = ?').bind(b.userId || null, now(), k.id).run();
  await audit(c.env, k.org_id, u.id, 'case.assigned', k.ref);
  return c.json({ ok: true });
});

/** GDPR: delete a closed case and its files for good. */
s.delete('/cases/:id', requireRole('owner', 'admin'), async (c) => {
  const u = c.get('user')!;
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  if (k.status !== 'closed') return c.json({ error: 'Close the case before deleting it.' }, 409);
  const { results } = await c.env.DB.prepare('SELECT r2_key FROM attachments WHERE case_id = ?').bind(k.id).all<{ r2_key: string }>();
  if (results.length) await c.env.FILES.delete(results.map((r) => r.r2_key));
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM attachments WHERE case_id = ?').bind(k.id),
    c.env.DB.prepare('DELETE FROM messages WHERE case_id = ?').bind(k.id),
    c.env.DB.prepare('DELETE FROM cases WHERE id = ?').bind(k.id),
  ]);
  await audit(c.env, k.org_id, u.id, 'case.deleted', k.ref);
  return c.json({ ok: true });
});

s.post('/cases/:id/attachments', async (c) => {
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  return uploadAttachment(c, k.id, 'staff');
});

s.get('/cases/:id/attachments/:aid', async (c) => {
  const k: any = await ownCase(c, c.req.param('id'));
  if (!k) return c.json({ error: 'Case not found.' }, 404);
  return downloadAttachment(c, k.id, c.req.param('aid'));
});

/* Organisation settings */
s.get('/org', async (c) => {
  const o = await c.env.DB.prepare(`SELECT id, slug, name, country, employee_band, plan, plan_status, trial_ends_at, intro_text, locales, public_key, created_at
    FROM orgs WHERE id = ?`).bind(c.get('user')!.org_id).first<any>();
  return c.json({ org: { ...o, locales: JSON.parse(o.locales) } });
});

s.patch('/org', requireRole('owner', 'admin'), async (c) => {
  const u = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const name = clampStr(b.name, 120);
  if (name.length < 2) return c.json({ error: 'Enter your company name.', fields: { name: 'Enter your company name.' } }, 400);
  const locales = Array.isArray(b.locales) ? b.locales.filter((l: string) => (LOCALES as readonly string[]).includes(l)) : ['en'];
  if (!locales.length) locales.push('en');
  await c.env.DB.prepare('UPDATE orgs SET name = ?, intro_text = ?, locales = ? WHERE id = ?')
    .bind(name, clampStr(b.introText, 2000), JSON.stringify(locales), u.org_id).run();
  await audit(c.env, u.org_id, u.id, 'org.updated');
  return c.json({ ok: true });
});

/* Team */
s.get('/team', async (c) => {
  const org = c.get('user')!.org_id;
  const [{ results: users }, { results: invites }] = await Promise.all([
    c.env.DB.prepare('SELECT id, name, email, role, disabled, last_login_at, created_at FROM users WHERE org_id = ? ORDER BY created_at').bind(org).all(),
    c.env.DB.prepare('SELECT id, email, role, expires_at, created_at FROM invites WHERE org_id = ? AND used_at IS NULL AND expires_at > ? ORDER BY created_at')
      .bind(org, now()).all(),
  ]);
  return c.json({ users, invites });
});

s.post('/team/invites', requireRole('owner', 'admin'), rateLimit('RL_STRICT', 'invite'), async (c) => {
  const u = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const email = clampStr(b.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) return c.json({ error: 'Enter a valid email.', fields: { email: 'Enter a valid email.' } }, 400);
  const role = b.role === 'admin' ? 'admin' : 'handler';
  if (!isB64url(b.token, 20, 64) || !isSealed(b.wrappedKey, 4000)) return c.json({ error: 'Invalid key data.' }, 400);
  const org = await c.env.DB.prepare('SELECT plan FROM orgs WHERE id = ?').bind(u.org_id).first<{ plan: string }>();
  const n = await c.env.DB.prepare(`SELECT (SELECT COUNT(*) FROM users WHERE org_id = ?1 AND disabled = 0) + (SELECT COUNT(*) FROM invites WHERE org_id = ?1 AND used_at IS NULL AND expires_at > ?2) AS n`)
    .bind(u.org_id, now()).first<{ n: number }>();
  const limit = planLimits(org!.plan).users;
  if ((n?.n ?? 0) >= limit) return c.json({ error: `Your plan includes ${limit} team member${limit === 1 ? '' : 's'}. Upgrade in Billing to add more.` }, 402);
  if (await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first())
    return c.json({ error: 'This person already has an account.', fields: { email: 'Already has an account.' } }, 409);
  const id = randomId();
  await c.env.DB.prepare('INSERT INTO invites (id, org_id, email, role, token_hash, wrapped_key, invited_by, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, u.org_id, email, role, await sha256(b.token), b.wrappedKey, u.id, now() + 7 * DAY, now()).run();
  await audit(c.env, u.org_id, u.id, 'invite.created', email);
  return c.json({ ok: true, id });
});

s.delete('/team/invites/:id', requireRole('owner', 'admin'), async (c) => {
  const u = c.get('user')!;
  await c.env.DB.prepare('DELETE FROM invites WHERE id = ? AND org_id = ?').bind(c.req.param('id'), u.org_id).run();
  await audit(c.env, u.org_id, u.id, 'invite.revoked');
  return c.json({ ok: true });
});

s.post('/team/:id/disable', requireRole('owner', 'admin'), async (c) => {
  const u = c.get('user')!;
  const target = await c.env.DB.prepare('SELECT id, role FROM users WHERE id = ? AND org_id = ?').bind(c.req.param('id'), u.org_id).first<any>();
  if (!target) return c.json({ error: 'Unknown team member.' }, 404);
  if (target.role === 'owner' || target.id === u.id) return c.json({ error: 'You cannot remove the owner or yourself.' }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET disabled = 1, wrapped_key = \'\' WHERE id = ?').bind(target.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id),
  ]);
  await audit(c.env, u.org_id, u.id, 'user.removed', target.id);
  return c.json({ ok: true });
});

s.get('/audit', requireRole('owner', 'admin'), async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT a.action, a.target, a.created_at, u.name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.org_id = ? ORDER BY a.id DESC LIMIT 200`).bind(c.get('user')!.org_id).all();
  return c.json({ events: results });
});

/* Platform admin (operator). Cannot read any report: contents are end-to-end encrypted. */
s.get('/admin/orgs', async (c) => {
  if (!isSuperadmin(c.env, c.get('user'))) return c.json({ error: 'Not found.' }, 404);
  const { results } = await c.env.DB.prepare(`SELECT o.id, o.slug, o.name, o.country, o.employee_band, o.plan, o.plan_status, o.status, o.trial_ends_at, o.created_at,
    (SELECT COUNT(*) FROM users u WHERE u.org_id = o.id AND u.disabled = 0) AS users,
    (SELECT COUNT(*) FROM cases k WHERE k.org_id = o.id) AS cases,
    (SELECT COUNT(*) FROM cases k WHERE k.org_id = o.id AND k.acknowledged_at IS NULL AND k.ack_due_at < ?1) AS overdue
    FROM orgs o ORDER BY o.created_at DESC LIMIT 1000`).bind(now()).all();
  const totals = await c.env.DB.prepare(`SELECT (SELECT COUNT(*) FROM orgs) AS orgs, (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM cases) AS cases,
    (SELECT COALESCE(SUM(size),0) FROM attachments) AS bytes`).first();
  return c.json({ orgs: results, totals });
});

s.post('/admin/orgs/:id/status', async (c) => {
  const u = c.get('user')!;
  if (!isSuperadmin(c.env, u)) return c.json({ error: 'Not found.' }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  const status = b.status === 'suspended' ? 'suspended' : 'active';
  await c.env.DB.prepare('UPDATE orgs SET status = ? WHERE id = ?').bind(status, c.req.param('id')).run();
  await audit(c.env, c.req.param('id'), u.id, `platform.org.${status}`);
  return c.json({ ok: true });
});

s.post('/admin/orgs/:id/plan', async (c) => {
  const u = c.get('user')!;
  if (!isSuperadmin(c.env, u)) return c.json({ error: 'Not found.' }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  if (!['trial', 'free', 'starter', 'growth', 'partner'].includes(b.plan)) return c.json({ error: 'Unknown plan.' }, 400);
  await c.env.DB.prepare('UPDATE orgs SET plan = ?, plan_status = \'active\' WHERE id = ?').bind(b.plan, c.req.param('id')).run();
  await audit(c.env, c.req.param('id'), u.id, `platform.org.plan.${b.plan}`);
  return c.json({ ok: true });
});

export default s;
