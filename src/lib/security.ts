import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppEnv, Env, SessionUser } from '../env';
import { DAY, b64url, hmac, now, randomId, sha256 } from './util';

const SESSION_TTL = 12 * 60 * 60 * 1000; // 12h absolute

export const isHttps = (env: Env) => env.APP_URL.startsWith('https://');
export const cookieName = (env: Env) => (isHttps(env) ? '__Host-sid' : 'sid');

/** Strict security headers on every Worker response. */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const h = c.res.headers;
  const paddle = c.req.path.startsWith('/app/billing');
  const csp = [
    "default-src 'self'",
    `script-src 'self' https://challenges.cloudflare.com${paddle ? ' https://cdn.paddle.com' : ''}`,
    `style-src 'self'${paddle ? " 'unsafe-inline'" : ''}`,
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${paddle ? ' https://*.paddle.com' : ''}`,
    `frame-src https://challenges.cloudflare.com${paddle ? ' https://*.paddle.com' : ''}`,
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join('; ');
  h.set('Content-Security-Policy', csp);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'no-referrer');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  if (isHttps(c.env)) h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
};

/** CSRF: state-changing requests must come from our own origin. Cookies are also SameSite=Strict. */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const m = c.req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS' || c.req.path === '/api/billing/paddle-webhook') return next();
  const origin = c.req.header('Origin');
  const expected = new URL(c.req.url).origin;
  const app = new URL(c.env.APP_URL).origin;
  if (!origin || (origin !== expected && origin !== app)) return c.json({ error: 'Request blocked: bad origin.' }, 403);
  const ct = c.req.header('Content-Type') || '';
  if (m !== 'DELETE' && !ct.startsWith('application/json') && !ct.startsWith('application/octet-stream'))
    return c.json({ error: 'Unsupported content type.' }, 415);
  return next();
};

/**
 * Rate limiting with the Workers Rate Limiting binding. The key is an HMAC of
 * the client IP with a daily rotating salt, so raw IPs are never stored or logged.
 */
export async function clientKey(c: Context<AppEnv>, scope: string): Promise<string> {
  const ip = c.req.header('CF-Connecting-IP') || 'local';
  const day = Math.floor(now() / DAY);
  return `${scope}:${b64url(await hmac(c.env.PEPPER, `${day}:${ip}`)).slice(0, 22)}`;
}

export function rateLimit(binding: 'RL_STRICT' | 'RL_API', scope: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const rl = c.env[binding];
    if (rl) {
      const { success } = await rl.limit({ key: await clientKey(c, scope) });
      if (!success) return c.json({ error: 'Too many requests. Wait a minute and try again.' }, 429);
    }
    return next();
  };
}

export function turnstileEnabled(env: Env) {
  return Boolean(env.TURNSTILE_SITE_KEY);
}

/** Verify a Cloudflare Turnstile token. Never sends the user's IP. */
export async function verifyTurnstile(env: Env, token: unknown): Promise<boolean> {
  if (!turnstileEnabled(env)) {
    // Allowed only for local development over plain http.
    return !isHttps(env);
  }
  if (typeof token !== 'string' || token.length < 10 || token.length > 4096 || !env.TURNSTILE_SECRET) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const j = (await r.json()) as { success?: boolean };
    return j.success === true;
  } catch {
    return false;
  }
}

/** Basic bot traps for public forms: honeypot field + minimum fill time. */
export function looksLikeBot(body: { hp?: unknown; t?: unknown }, minMs = 3000): boolean {
  if (typeof body.hp === 'string' && body.hp.length > 0) return true;
  const t = Number(body.t);
  if (!Number.isFinite(t)) return true;
  const elapsed = now() - t;
  return elapsed < minMs || elapsed > 3 * DAY;
}

export async function createSession(c: Context<AppEnv>, userId: string) {
  const token = randomId(32);
  const t = now();
  await c.env.DB.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, t, t + SESSION_TTL).run();
  setCookie(c, cookieName(c.env), token, {
    httpOnly: true, secure: isHttps(c.env), sameSite: 'Strict', path: '/', maxAge: SESSION_TTL / 1000,
  });
}

export async function destroySession(c: Context<AppEnv>) {
  const token = getCookie(c, cookieName(c.env));
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, cookieName(c.env), { path: '/', secure: isHttps(c.env) });
}

export const loadSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  const token = getCookie(c, cookieName(c.env));
  if (token && token.length < 100) {
    const row = await c.env.DB.prepare(
      `SELECT u.id, u.org_id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id_hash = ? AND s.expires_at > ? AND u.disabled = 0`,
    ).bind(await sha256(token), now()).first<SessionUser>();
    if (row) c.set('user', row);
  }
  return next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user')) {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'Sign in to continue.' }, 401);
    return c.redirect('/login');
  }
  return next();
};

export function requireRole(...roles: SessionUser['role'][]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const u = c.get('user');
    if (!u || !roles.includes(u.role)) return c.json({ error: 'You do not have permission to do this.' }, 403);
    return next();
  };
}

export function isSuperadmin(env: Env, user: SessionUser | null): boolean {
  if (!user) return false;
  return env.SUPERADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(user.email);
}

export async function audit(env: Env, orgId: string | null, userId: string | null, action: string, target?: string) {
  await env.DB.prepare('INSERT INTO audit_log (org_id, user_id, action, target, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(orgId, userId, action, target ?? null, now()).run();
}
