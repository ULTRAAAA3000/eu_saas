const te = new TextEncoder();

export const now = () => Date.now();
export const DAY = 86_400_000;

export function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

export const randomId = (bytes = 16) => b64url(randomBytes(bytes));

export async function sha256(data: string | Uint8Array): Promise<string> {
  const d = typeof data === 'string' ? te.encode(data) : data;
  return b64url(await crypto.subtle.digest('SHA-256', d));
}

export async function hmac(key: string, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', te.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, te.encode(data)));
}

export async function hmacHex(key: string, data: string): Promise<string> {
  return [...(await hmac(key, data))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two strings. */
export function safeEqual(a: string, b: string): boolean {
  const x = te.encode(a), y = te.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Server-side hash of the client-derived auth key. The browser already ran
 * PBKDF2 (600k iterations) on the password; we hash again with a per-user
 * salt and a secret pepper, so a database dump alone is useless.
 * Workers caps PBKDF2 at 100k iterations.
 */
export async function hashAuthKey(authKey: string, salt: string, pepper: string): Promise<string> {
  const material = await crypto.subtle.importKey('raw', te.encode(authKey), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: 100_000 }, material, 256);
  return b64url(await hmac(pepper, b64url(bits)));
}

export async function verifyAuthKey(authKey: string, salt: string, expected: string, pepper: string) {
  return safeEqual(await hashAuthKey(authKey, salt, pepper), expected);
}

/** Signed, expiring token: payload.exp.sig */
export async function signToken(secret: string, payload: string, ttlMs: number): Promise<string> {
  const exp = Date.now() + ttlMs;
  const body = `${b64url(te.encode(payload))}.${exp}`;
  return `${body}.${b64url(await hmac(secret, body))}`;
}

export async function verifyToken(secret: string, token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const body = `${parts[0]}.${parts[1]}`;
  if (!safeEqual(b64url(await hmac(secret, body)), parts[2])) return null;
  if (Number(parts[1]) < Date.now()) return null;
  return new TextDecoder().decode(fromB64url(parts[0]));
}

export function clampStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function isB64url(v: unknown, min = 1, max = 4096): v is string {
  return typeof v === 'string' && v.length >= min && v.length <= max && /^[A-Za-z0-9_-]+$/.test(v);
}

/** Sealed blobs and wrapped keys are JSON strings produced by public/js/crypto.js. */
export function isSealed(v: unknown, max = 200_000): v is string {
  if (typeof v !== 'string' || v.length < 20 || v.length > max) return false;
  try { const o = JSON.parse(v); return typeof o === 'object' && o !== null && o.v === 1; } catch { return false; }
}

export function isPublicJwk(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false;
  try {
    const o = JSON.parse(v);
    return o.kty === 'EC' && o.crv === 'P-256' && typeof o.x === 'string' && typeof o.y === 'string' && !('d' in o);
  } catch { return false; }
}

export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
