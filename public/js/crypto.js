// Tellseal client-side cryptography. Everything uses the browser's Web Crypto API.
//
// - Secrets (passwords, case codes, recovery codes) -> PBKDF2-SHA256 -> 512 bits:
//     first half  = auth key sent to the server (server hashes it again)
//     second half = AES-256-GCM key that wraps a private key (never leaves the browser)
// - Asymmetric keys: ECDH P-256.
// - seal(): random AES-256-GCM content key; for each recipient an ephemeral ECDH
//   key agreement + HKDF-SHA256 derives a key-encryption key that wraps the content key.

const te = new TextEncoder();
const td = new TextDecoder();
const subtle = crypto.subtle;
const HKDF_INFO = te.encode('ombudly-seal-v1');

export function b64(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no 0/O/1/I

/** Random human code: groups of 4 symbols, 5 bits each. 20 symbols = 100 bits. */
export function randomCode(symbols = 20) {
  const bytes = randomBytes(symbols);
  let out = '';
  for (let i = 0; i < symbols; i++) {
    out += CODE_ALPHABET[bytes[i] & 31];
    if (i % 4 === 3 && i < symbols - 1) out += '-';
  }
  return out;
}

/** Canonical form used for key derivation: only the alphabet's symbols. */
export function canonicalCode(code) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function deriveFromSecret(secret, saltB64, iterations) {
  const material = await subtle.importKey('raw', te.encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations }, material, 512));
  const authKey = b64(bits.slice(0, 32));
  const wrapKey = await subtle.importKey('raw', bits.slice(32), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  bits.fill(0);
  return { authKey, wrapKey };
}

/** Case code -> lookup token + wrap key. Fixed salt: the code itself has 100 bits of entropy. */
export function deriveFromCaseCode(code) {
  return deriveFromSecret(canonicalCode(code), b64(te.encode('ombudly-case-code-v1')), 100000);
}

export const generateKeyPair = () => subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);

export async function exportPublicKey(key) {
  const { kty, crv, x, y } = await subtle.exportKey('jwk', key);
  return JSON.stringify({ kty, crv, x, y });
}

export const importPublicKey = (jwkStr) =>
  subtle.importKey('jwk', JSON.parse(jwkStr), { name: 'ECDH', namedCurve: 'P-256' }, false, []);

async function aesEncrypt(key, bytes) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { iv: b64(iv), ct: b64(ct) };
}

const aesDecrypt = (key, iv, ct) => subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct));

/** Wrap an ECDH private key with an AES key. Output is a JSON string. */
export async function wrapPrivateKey(privateKey, wrapKey) {
  const jwk = await subtle.exportKey('jwk', privateKey);
  const { iv, ct } = await aesEncrypt(wrapKey, te.encode(JSON.stringify(jwk)));
  return JSON.stringify({ v: 1, iv, ct });
}

export async function unwrapPrivateKey(wrapped, wrapKey, extractable = false) {
  const o = JSON.parse(wrapped);
  const jwk = JSON.parse(td.decode(await aesDecrypt(wrapKey, o.iv, o.ct)));
  return subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, extractable, ['deriveBits']);
}

async function kekFrom(privateKey, publicKey, saltBytes) {
  const shared = await subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const hk = await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: saltBytes, info: HKDF_INFO }, hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Seal bytes for several recipients: { name: CryptoKey(public) }. Returns { header (JSON-able), ct (Uint8Array) }. */
export async function sealBytes(bytes, recipients) {
  const contentKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const raw = new Uint8Array(await subtle.exportKey('raw', contentKey));
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, contentKey, bytes));
  const k = {};
  for (const [name, pub] of Object.entries(recipients)) {
    const eph = await generateKeyPair();
    const ephRaw = new Uint8Array(await subtle.exportKey('raw', eph.publicKey));
    const kek = await kekFrom(eph.privateKey, pub, ephRaw);
    const w = await aesEncrypt(kek, raw);
    k[name] = { e: b64(ephRaw), iv: w.iv, w: w.ct };
  }
  raw.fill(0);
  return { header: { v: 1, iv: b64(iv), k }, ct };
}

export async function openBytes(header, ct, name, privateKey) {
  const entry = header.k?.[name];
  if (!entry) throw new Error('Not a recipient');
  const ephRaw = unb64(entry.e);
  const ephPub = await subtle.importKey('raw', ephRaw, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const kek = await kekFrom(privateKey, ephPub, ephRaw);
  const raw = await aesDecrypt(kek, entry.iv, entry.w);
  const contentKey = await subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['decrypt']);
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: unb64(header.iv) }, contentKey, ct));
}

/** Seal a JSON value. Returns a JSON string suitable for *_ct columns. */
export async function seal(value, recipients) {
  const { header, ct } = await sealBytes(te.encode(JSON.stringify(value)), recipients);
  return JSON.stringify({ ...header, ct: b64(ct) });
}

export async function open(sealed, name, privateKey) {
  const o = typeof sealed === 'string' ? JSON.parse(sealed) : sealed;
  return JSON.parse(td.decode(await openBytes(o, unb64(o.ct), name, privateKey)));
}

/** Encrypt a file: bytes sealed to recipients; returns body (Uint8Array) + meta (sealed JSON with name/type). */
export async function sealFile(file, recipients) {
  const data = new Uint8Array(await file.arrayBuffer());
  const { header, ct } = await sealBytes(data, recipients);
  const meta = await seal({ name: file.name, type: file.type || 'application/octet-stream', size: file.size, h: header }, recipients);
  return { body: ct, meta };
}

export async function openFile(metaSealed, bytes, name, privateKey) {
  const meta = await open(metaSealed, name, privateKey);
  const data = await openBytes(meta.h, new Uint8Array(bytes), name, privateKey);
  return { name: meta.name, type: meta.type, blob: new Blob([data], { type: meta.type }) };
}

/* Session key store: the org private key lives in IndexedDB as a non-extractable CryptoKey. */
const DB_NAME = 'ombudly-keys';
function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// A random marker in a browser-session cookie ties the stored key to this browser
// session: all tabs share it, and closing the browser locks the key again.
function unlockMarker() {
  const m = document.cookie.match(/(?:^|; )ou=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

export async function storeOrgKey(userId, key) {
  const marker = b64(randomBytes(16));
  const db = await idb();
  await new Promise((res, rej) => {
    const tx = db.transaction('keys', 'readwrite');
    tx.objectStore('keys').put({ userId, key, marker, at: Date.now() }, 'org');
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
  document.cookie = `ou=${marker}; path=/; SameSite=Strict${location.protocol === 'https:' ? '; Secure' : ''}`;
}

export async function loadOrgKey(userId) {
  const marker = unlockMarker();
  if (!marker) return null;
  const db = await idb();
  const rec = await new Promise((res, rej) => {
    const r = db.transaction('keys').objectStore('keys').get('org');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return rec && rec.userId === userId && rec.marker === marker ? rec.key : null;
}

export async function clearKeys() {
  document.cookie = 'ou=; path=/; Max-Age=0; SameSite=Strict';
  try {
    const db = await idb();
    await new Promise((res) => { const tx = db.transaction('keys', 'readwrite'); tx.objectStore('keys').clear(); tx.oncomplete = res; tx.onerror = res; });
  } catch { /* ignore */ }
}
