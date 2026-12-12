import type { Env } from '../env';
import { DAY, now } from './util';

/**
 * Daily deadline digest per organisation. Delivery is pluggable: for the MVP
 * it logs a summary; wire `deliver` to an email provider (e.g. Cloudflare
 * Email Service or a transactional SMTP relay) before launch.
 */
export async function runDailyReminders(env: Env) {
  const t = now();
  const { results } = await env.DB.prepare(`SELECT o.id AS org_id, o.name,
      SUM(CASE WHEN c.acknowledged_at IS NULL AND c.ack_due_at < ?1 THEN 1 ELSE 0 END) AS ack_overdue,
      SUM(CASE WHEN c.acknowledged_at IS NULL AND c.ack_due_at BETWEEN ?1 AND ?2 THEN 1 ELSE 0 END) AS ack_soon,
      SUM(CASE WHEN c.feedback_at IS NULL AND c.status != 'closed' AND c.feedback_due_at < ?3 THEN 1 ELSE 0 END) AS fb_soon,
      SUM(c.staff_unread) AS unread
    FROM cases c JOIN orgs o ON o.id = c.org_id WHERE c.status != 'closed' GROUP BY o.id`).bind(t, t + 2 * DAY, t + 14 * DAY).all<any>();
  for (const r of results) {
    if (!r.ack_overdue && !r.ack_soon && !r.fb_soon && !r.unread) continue;
    const { results: users } = await env.DB.prepare(`SELECT email FROM users WHERE org_id = ? AND disabled = 0`).bind(r.org_id).all<{ email: string }>();
    await deliver(env, users.map((u) => u.email), `${env.APP_NAME}: cases need attention`,
      `Overdue acknowledgements: ${r.ack_overdue}\nAcknowledgements due within 2 days: ${r.ack_soon}\nFeedback due within 14 days: ${r.fb_soon}\nCases with new messages: ${r.unread}\n\n${env.APP_URL}/app`);
  }
}

async function deliver(_env: Env, to: string[], subject: string, _text: string) {
  // No report contents are ever included: the server cannot read them.
  console.log(JSON.stringify({ reminder: subject, recipients: to.length }));
}
