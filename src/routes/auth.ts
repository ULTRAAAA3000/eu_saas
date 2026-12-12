import { Hono } from 'hono';
import type { AppEnv } from '../env';
import {
  EMAIL_RE, SLUG_RE, DAY, b64url, clampStr, hashAuthKey, hmac, isB64url, isPublicJwk, isSealed, now, randomId, sha256, verifyAuthKey,
} from '../lib/util';
import { audit, createSession, destroySession, looksLikeBot, rateLimit, requireUser, verifyTurnstile } from '../lib/security';

export const CLIENT_KDF_ITERATIONS = 600_000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const RESERVED = new Set(['app', 'admin', 'api', 'login', 'signup', 'www', 'r', 'static', 'invite', 'recover', 'legal', 'billing', 'help', 'support']);

const auth = new Hono<AppEnv>();
const strict = rateLimit('RL_STRICT', 'auth');

/** Salt for client-side key derivation. Unknown emails get a stable fake salt, so the endpoint can't be used to find accounts. */
auth.post('/prelogin', strict, async (c) => {
  const body = await c.req.json<{ email?: string }>().catch(() => ({} as { email?: string }));
  const email = clampStr(body.email, 254).toLowerCase();
  const row = await c.env.DB.prepare('SELECT kdf_salt FROM users WHERE email = ?').bind(email).first<{ kdf_salt: string }>();
  const salt = row?.kdf_salt ?? b64url((await hmac(c.env.PEPPER, `fake-salt:${email}`)).slice(0, 16));
  return c.json({ salt, iterations: CLIENT_KDF_ITERATIONS });
});

auth.post('/signup', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => null);
  if (!b) return c.json({ error: 'Invalid request.' }, 400);
  if (looksLikeBot(b)) return c.json({ error: 'Your form could not be verified. Reload the page and try again.' }, 400);
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The anti-spam check failed. Reload the page and try again.' }, 400);

  const orgName = clampStr(b.orgName, 120);
  const slug = clampStr(b.slug, 40).toLowerCase();
  const country = clampStr(b.country, 2).toUpperCase();
  const band = ['1-49', '50-249', '250+'].includes(b.band) ? b.band : '50-249';
  const name = clampStr(b.name, 120);
  const email = clampStr(b.email, 254).toLowerCase();
  const errors: Record<string, string> = {};
  if (orgName.length < 2) errors.orgName = 'Enter your company name.';
  if (!SLUG_RE.test(slug) || RESERVED.has(slug)) errors.slug = 'Use 3 to 40 lowercase letters, digits or hyphens.';
  if (!/^[A-Z]{2}$/.test(country)) errors.country = 'Choose a country.';
  if (name.length < 2) errors.name = 'Enter your name.';
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid work email.';
  if (b.terms !== true) errors.terms = 'Accept the terms to continue.';
  if (Object.keys(errors).length) return c.json({ error: 'Check the highlighted fields.', fields: errors }, 400);
  if (!isB64url(b.kdfSalt, 16, 64) || !isB64url(b.authKey, 40, 64) || !isSealed(b.wrappedKey, 4000) || !isPublicJwk(b.publicKey)
    || !isB64url(b.recovery?.salt, 16, 64) || !isB64url(b.recovery?.authKey, 40, 64) || !isSealed(b.recovery?.wrappedKey, 4000))
    return c.json({ error: 'Key setup failed in your browser. Use an up-to-date browser and try again.' }, 400);

  const db = c.env.DB;
  if (await db.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first())
    return c.json({ error: 'An account with this email already exists. Sign in instead.', fields: { email: 'Already registered.' } }, 409);
  if (await db.prepare('SELECT 1 FROM orgs WHERE slug = ?').bind(slug).first())
    return c.json({ error: 'That address is taken.', fields: { slug: 'Already taken. Try another.' } }, 409);

  const t = now();
  const orgId = randomId();
  const userId = randomId();
  const authSalt = randomId();
  const recAuthSalt = randomId();
  await db.batch([
    db.prepare(`INSERT INTO orgs (id, slug, name, country, employee_band, plan, trial_ends_at, public_key, recovery_wrapped_key, recovery_salt,
      recovery_auth_hash, recovery_auth_salt, locales, created_at) VALUES (?, ?, ?, ?, ?, 'trial', ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(orgId, slug, orgName, country, band, t + 30 * DAY, b.publicKey, b.recovery.wrappedKey, b.recovery.salt,
        await hashAuthKey(b.recovery.authKey, recAuthSalt, c.env.PEPPER), recAuthSalt, JSON.stringify(['en']), t),
    db.prepare(`INSERT INTO users (id, org_id, email, name, role, kdf_salt, auth_hash, auth_salt, wrapped_key, created_at)
      VALUES (?, ?, ?, ?, 'owner', ?, ?, ?, ?, ?)`)
      .bind(userId, orgId, email, name, b.kdfSalt, await hashAuthKey(b.authKey, authSalt, c.env.PEPPER), authSalt, b.wrappedKey, t),
  ]);
  await audit(c.env, orgId, userId, 'org.created');
  await createSession(c, userId);
  return c.json({ ok: true, userId });
});

auth.post('/login', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The anti-spam check failed. Reload the page and try again.' }, 400);
  const email = clampStr(b.email, 254).toLowerCase();
  const fail = () => c.json({ error: 'Email or password is incorrect.' }, 401);
  if (!isB64url(b.authKey, 40, 64)) return fail();
  const u = await c.env.DB.prepare('SELECT id, org_id, auth_hash, auth_salt, wrapped_key, failed_logins, locked_until, disabled FROM users WHERE email = ?')
    .bind(email).first<any>();
  if (!u) { await hashAuthKey(b.authKey, 'x', c.env.PEPPER); return fail(); } // equalise timing
  if (u.disabled) return fail();
  if (u.locked_until > now()) return c.json({ error: 'Too many failed attempts. This account is locked for 15 minutes.' }, 429);
  if (!(await verifyAuthKey(b.authKey, u.auth_salt, u.auth_hash, c.env.PEPPER))) {
    const fails = u.failed_logins + 1;
    await c.env.DB.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?')
      .bind(fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? now() + LOCK_MS : 0, u.id).run();
    await audit(c.env, u.org_id, u.id, fails >= MAX_FAILS ? 'login.locked' : 'login.failed');
    return fail();
  }
  await c.env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = 0, last_login_at = ? WHERE id = ?').bind(now(), u.id).run();
  await audit(c.env, u.org_id, u.id, 'login.ok');
  await createSession(c, u.id);
  return c.json({ ok: true, userId: u.id, wrappedKey: u.wrapped_key });
});

auth.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

/* Account recovery with the recovery code shown at signup (owner only). */
auth.post('/recover/start', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const email = clampStr(b.email, 254).toLowerCase();
  const row = await c.env.DB.prepare(`SELECT o.recovery_salt FROM users u JOIN orgs o ON o.id = u.org_id WHERE u.email = ? AND u.role = 'owner'`)
    .bind(email).first<{ recovery_salt: string }>();
  const salt = row?.recovery_salt ?? b64url((await hmac(c.env.PEPPER, `fake-rsalt:${email}`)).slice(0, 16));
  return c.json({ salt, iterations: CLIENT_KDF_ITERATIONS });
});

async function checkRecovery(c: any, email: string, recAuth: unknown) {
  if (!isB64url(recAuth, 40, 64)) return null;
  const row = await c.env.DB.prepare(`SELECT u.id, u.org_id, o.recovery_auth_hash, o.recovery_auth_salt, o.recovery_wrapped_key
    FROM users u JOIN orgs o ON o.id = u.org_id WHERE u.email = ? AND u.role = 'owner'`).bind(email).first();
  if (!row) return null;
  return (await verifyAuthKey(recAuth as string, row.recovery_auth_salt, row.recovery_auth_hash, c.env.PEPPER)) ? row : null;
}

auth.post('/recover/key', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The anti-spam check failed. Reload the page and try again.' }, 400);
  const row = await checkRecovery(c, clampStr(b.email, 254).toLowerCase(), b.recoveryAuthKey);
  if (!row) return c.json({ error: 'Email or recovery code is incorrect.' }, 401);
  return c.json({ wrappedKey: row.recovery_wrapped_key });
});

auth.post('/recover/finish', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const row = await checkRecovery(c, clampStr(b.email, 254).toLowerCase(), b.recoveryAuthKey);
  if (!row) return c.json({ error: 'Email or recovery code is incorrect.' }, 401);
  if (!isB64url(b.kdfSalt, 16, 64) || !isB64url(b.authKey, 40, 64) || !isSealed(b.wrappedKey, 4000)) return c.json({ error: 'Invalid key data.' }, 400);
  const authSalt = randomId();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET kdf_salt = ?, auth_hash = ?, auth_salt = ?, wrapped_key = ?, failed_logins = 0, locked_until = 0 WHERE id = ?')
      .bind(b.kdfSalt, await hashAuthKey(b.authKey, authSalt, c.env.PEPPER), authSalt, b.wrappedKey, row.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.id),
  ]);
  await audit(c.env, row.org_id, row.id, 'password.recovered');
  await createSession(c, row.id);
  return c.json({ ok: true, userId: row.id });
});

/* Change password while signed in: the browser re-wraps the org key. */
auth.post('/password', requireUser, strict, async (c) => {
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const u = await c.env.DB.prepare('SELECT auth_hash, auth_salt FROM users WHERE id = ?').bind(user.id).first<any>();
  if (!isB64url(b.currentAuthKey, 40, 64) || !(await verifyAuthKey(b.currentAuthKey, u.auth_salt, u.auth_hash, c.env.PEPPER)))
    return c.json({ error: 'Your current password is incorrect.' }, 401);
  if (!isB64url(b.kdfSalt, 16, 64) || !isB64url(b.authKey, 40, 64) || !isSealed(b.wrappedKey, 4000)) return c.json({ error: 'Invalid key data.' }, 400);
  const authSalt = randomId();
  await c.env.DB.prepare('UPDATE users SET kdf_salt = ?, auth_hash = ?, auth_salt = ?, wrapped_key = ? WHERE id = ?')
    .bind(b.kdfSalt, await hashAuthKey(b.authKey, authSalt, c.env.PEPPER), authSalt, b.wrappedKey, user.id).run();
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
  await createSession(c, user.id);
  await audit(c.env, user.org_id, user.id, 'password.changed');
  return c.json({ ok: true });
});

/** Returns the signed-in user's wrapped key (to re-unlock, e.g. after closing the tab). */
auth.get('/me', requireUser, async (c) => {
  const user = c.get('user')!;
  const u = await c.env.DB.prepare('SELECT kdf_salt, wrapped_key FROM users WHERE id = ?').bind(user.id).first<any>();
  return c.json({ user, kdfSalt: u.kdf_salt, iterations: CLIENT_KDF_ITERATIONS, wrappedKey: u.wrapped_key });
});

/* Invites: the key to unwrap the org key travels only in the URL fragment, which browsers never send to the server. */
auth.get('/invites/:token', strict, async (c) => {
  const inv = await c.env.DB.prepare(`SELECT i.email, i.role, i.wrapped_key, o.name AS org_name FROM invites i JOIN orgs o ON o.id = i.org_id
    WHERE i.token_hash = ? AND i.used_at IS NULL AND i.expires_at > ?`).bind(await sha256(c.req.param('token')), now()).first<any>();
  if (!inv) return c.json({ error: 'This invitation has expired or was already used. Ask your admin for a new one.' }, 404);
  return c.json({ email: inv.email, role: inv.role, orgName: inv.org_name, wrappedKey: inv.wrapped_key, iterations: CLIENT_KDF_ITERATIONS });
});

auth.post('/invites/:token/accept', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: 'The anti-spam check failed. Reload the page and try again.' }, 400);
  const db = c.env.DB;
  const inv = await db.prepare('SELECT id, org_id, email, role FROM invites WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?')
    .bind(await sha256(c.req.param('token')), now()).first<any>();
  if (!inv) return c.json({ error: 'This invitation has expired or was already used.' }, 404);
  const name = clampStr(b.name, 120);
  if (name.length < 2) return c.json({ error: 'Enter your name.', fields: { name: 'Enter your name.' } }, 400);
  if (!isB64url(b.kdfSalt, 16, 64) || !isB64url(b.authKey, 40, 64) || !isSealed(b.wrappedKey, 4000)) return c.json({ error: 'Invalid key data.' }, 400);
  if (await db.prepare('SELECT 1 FROM users WHERE email = ?').bind(inv.email).first())
    return c.json({ error: 'An account with this email already exists.' }, 409);
  const userId = randomId();
  const authSalt = randomId();
  const t = now();
  await db.batch([
    db.prepare(`INSERT INTO users (id, org_id, email, name, role, kdf_salt, auth_hash, auth_salt, wrapped_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(userId, inv.org_id, inv.email, name, inv.role, b.kdfSalt, await hashAuthKey(b.authKey, authSalt, c.env.PEPPER), authSalt, b.wrappedKey, t),
    db.prepare('UPDATE invites SET used_at = ?, wrapped_key = \'\' WHERE id = ?').bind(t, inv.id),
  ]);
  await audit(c.env, inv.org_id, userId, 'invite.accepted', inv.email);
  await createSession(c, userId);
  return c.json({ ok: true, userId });
});

export default auth;
