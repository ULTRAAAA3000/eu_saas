import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { audit, looksLikeBot, rateLimit, verifyTurnstile } from '../lib/security';
import { isB64url, isPublicJwk, isSealed, now, randomId, sha256, signToken, verifyToken } from '../lib/util';
import { CATEGORIES, MAX_FILE, MAX_FILES_PER_CASE, deadlines } from '../lib/cases';
import { LOCALES } from '../i18n';

/**
 * Anonymous reporter API. No cookies, no IP storage. The reporter proves
 * access with a lookup token derived in the browser from their case code,
 * then gets a short-lived signed token for this case.
 */
const r = new Hono<AppEnv>();
const TOKEN_TTL = 60 * 60 * 1000;
const strict = rateLimit('RL_STRICT', 'reporter');

async function caseFromToken(c: any): Promise<string | null> {
  const v = await verifyToken(c.env.PEPPER, c.req.header('X-Case-Token'));
  return v?.startsWith('case:') ? v.slice(5) : null;
}

async function caseView(env: AppEnv['Bindings'], caseId: string) {
  const k = await env.DB.prepare(`SELECT c.id, c.ref, c.status, c.locale, c.created_at, c.acknowledged_at, c.feedback_at, c.closed_at,
      c.reporter_wrapped_key, c.reporter_public_key, c.payload_ct, o.public_key AS org_public_key, o.name AS org_name, o.slug AS org_slug
    FROM cases c JOIN orgs o ON o.id = c.org_id WHERE c.id = ?`).bind(caseId).first<any>();
  if (!k) return null;
  const { results: messages } = await env.DB.prepare(
    `SELECT id, sender, body_ct, created_at FROM messages WHERE case_id = ? AND internal = 0 ORDER BY created_at`).bind(caseId).all();
  const { results: attachments } = await env.DB.prepare(
    `SELECT id, message_id, size, meta_ct, uploaded_by, created_at FROM attachments WHERE case_id = ? ORDER BY created_at`).bind(caseId).all();
  await env.DB.prepare('UPDATE cases SET reporter_unread = 0 WHERE id = ?').bind(caseId).run();
  const { id, ...rest } = k;
  return { ...rest, messages, attachments };
}

r.post('/:slug/cases', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => null);
  if (!b) return c.json({ error: 'Invalid request.' }, 400);
  if (looksLikeBot(b, 5000)) return c.json({ error: 'Your report could not be verified. Wait a few seconds and send it again.' }, 400);
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The anti-spam check failed. Reload the page and try again. Your text is still in the form.' }, 400);
  const org = await c.env.DB.prepare(`SELECT id FROM orgs WHERE slug = ? AND status = 'active'`).bind(c.req.param('slug')).first<{ id: string }>();
  if (!org) return c.json({ error: 'This reporting channel is not available.' }, 404);
  if (!isB64url(b.lookupToken, 40, 64) || !isPublicJwk(b.reporterPublicKey) || !isSealed(b.reporterWrappedKey, 4000) || !isSealed(b.payloadCt, 120_000))
    return c.json({ error: 'Encryption failed in your browser. Use an up-to-date browser and try again.' }, 400);
  const category = (CATEGORIES as readonly string[]).includes(b.category) ? b.category : 'other';
  const locale = (LOCALES as readonly string[]).includes(b.locale) ? b.locale : 'en';
  const t = now();
  const id = randomId();
  // Atomic per-org sequence for the human reference.
  const seq = await c.env.DB.prepare('UPDATE orgs SET case_seq = case_seq + 1 WHERE id = ? RETURNING case_seq').bind(org.id).first<{ case_seq: number }>();
  const ref = `C-${String(seq!.case_seq).padStart(4, '0')}`;
  const d = deadlines(t);
  try {
    await c.env.DB.prepare(`INSERT INTO cases (id, org_id, ref, lookup_hash, category, locale, reporter_public_key, reporter_wrapped_key, payload_ct,
      created_at, ack_due_at, feedback_due_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, org.id, ref, await sha256(b.lookupToken), category, locale, b.reporterPublicKey, b.reporterWrappedKey, b.payloadCt, t, d.ack_due_at, d.feedback_due_at, t).run();
  } catch {
    return c.json({ error: 'Could not save the report. Try again.' }, 409);
  }
  await audit(c.env, org.id, null, 'case.received', ref);
  return c.json({ ok: true, ref, token: await signToken(c.env.PEPPER, `case:${id}`, TOKEN_TTL) });
});

r.post('/login', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The anti-spam check failed. Reload the page and try again.' }, 400);
  if (!isB64url(b.lookupToken, 40, 64)) return c.json({ error: 'That case code does not match any report.' }, 404);
  const row = await c.env.DB.prepare(`SELECT c.id FROM cases c JOIN orgs o ON o.id = c.org_id WHERE c.lookup_hash = ? AND o.slug = ?`)
    .bind(await sha256(b.lookupToken), String(b.slug || '')).first<{ id: string }>();
  if (!row) return c.json({ error: 'That case code does not match any report. Check for typos: codes have 20 letters and digits.' }, 404);
  return c.json({ token: await signToken(c.env.PEPPER, `case:${row.id}`, TOKEN_TTL), case: await caseView(c.env, row.id) });
});

r.get('/case', rateLimit('RL_API', 'reporter-read'), async (c) => {
  const id = await caseFromToken(c);
  if (!id) return c.json({ error: 'Your session has ended. Enter your case code again.' }, 401);
  return c.json({ case: await caseView(c.env, id) });
});

r.post('/messages', strict, async (c) => {
  const id = await caseFromToken(c);
  if (!id) return c.json({ error: 'Your session has ended. Enter your case code again.' }, 401);
  const b = await c.req.json<any>().catch(() => ({}));
  if (!isSealed(b.bodyCt, 60_000)) return c.json({ error: 'Encryption failed. Try again.' }, 400);
  const k = await c.env.DB.prepare('SELECT org_id, status FROM cases WHERE id = ?').bind(id).first<any>();
  if (!k || k.status === 'closed') return c.json({ error: 'This case is closed. Make a new report if you have new information.' }, 409);
  const mid = randomId();
  const t = now();
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO messages (id, case_id, sender, body_ct, created_at) VALUES (?, ?, 'reporter', ?, ?)`).bind(mid, id, b.bodyCt, t),
    c.env.DB.prepare('UPDATE cases SET staff_unread = 1, updated_at = ? WHERE id = ?').bind(t, id),
  ]);
  return c.json({ ok: true, id: mid });
});

r.post('/attachments', strict, async (c) => {
  const id = await caseFromToken(c);
  if (!id) return c.json({ error: 'Your session has ended. Enter your case code again.' }, 401);
  return uploadAttachment(c, id, 'reporter');
});

r.get('/attachments/:aid', rateLimit('RL_API', 'reporter-read'), async (c) => {
  const id = await caseFromToken(c);
  if (!id) return c.json({ error: 'Your session has ended.' }, 401);
  return downloadAttachment(c, id, c.req.param('aid'));
});

export async function uploadAttachment(c: any, caseId: string, by: 'reporter' | 'staff') {
  const meta = c.req.header('X-Attachment-Meta') || '';
  const messageId = c.req.header('X-Message-Id') || null;
  let metaJson: string;
  try { metaJson = new TextDecoder().decode(Uint8Array.from(atob(meta), (ch) => ch.charCodeAt(0))); } catch { return c.json({ error: 'Invalid file data.' }, 400); }
  if (!isSealed(metaJson, 4000)) return c.json({ error: 'Invalid file data.' }, 400);
  const len = Number(c.req.header('Content-Length') || 0);
  if (!len || len > MAX_FILE + 1024) return c.json({ error: 'Files can be up to 10 MB.' }, 413);
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM attachments WHERE case_id = ?').bind(caseId).first();
  if ((count?.n ?? 0) >= MAX_FILES_PER_CASE) return c.json({ error: 'This case already has the maximum of 10 files.' }, 409);
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength > MAX_FILE + 1024) return c.json({ error: 'Files can be up to 10 MB.' }, 413);
  const aid = randomId();
  const key = `cases/${caseId}/${aid}`;
  await c.env.FILES.put(key, buf, { httpMetadata: { contentType: 'application/octet-stream' } });
  await c.env.DB.prepare(`INSERT INTO attachments (id, case_id, message_id, r2_key, size, meta_ct, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(aid, caseId, messageId && /^[A-Za-z0-9_-]{10,40}$/.test(messageId) ? messageId : null, key, buf.byteLength, metaJson, by, now()).run();
  return c.json({ ok: true, id: aid });
}

export async function downloadAttachment(c: any, caseId: string, aid: string) {
  const a = await c.env.DB.prepare('SELECT r2_key FROM attachments WHERE id = ? AND case_id = ?').bind(aid, caseId).first();
  if (!a) return c.json({ error: 'File not found.' }, 404);
  const obj = await c.env.FILES.get(a.r2_key);
  if (!obj) return c.json({ error: 'File not found.' }, 404);
  return new Response(obj.body, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
}

export default r;
