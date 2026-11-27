// node:crypto for the browser build - just the calls the Vault server uses, synchronous (via @noble).
import { sha256 } from '@noble/hashes/sha2.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { gcm } from '@noble/ciphers/aes.js';
import { Buffer } from 'buffer';
const B = d => (typeof d === 'string' ? Buffer.from(d, 'utf8') : Buffer.from(d));
export function randomBytes(n) { const u = new Uint8Array(n); globalThis.crypto.getRandomValues(u); return Buffer.from(u); }
export function createHash() { const parts = []; return { update(d) { parts.push(B(d)); return this; }, digest(enc) { const o = Buffer.from(sha256(Buffer.concat(parts))); return enc ? o.toString(enc) : o; } }; }
export function scryptSync(pw, salt, dkLen, o = {}) { return Buffer.from(scrypt(B(pw), B(salt), { N: o.N || 16384, r: o.r || 8, p: o.p || 1, dkLen })); }
export function createCipheriv(alg, key, iv) { const parts = []; let tag; return { update(d) { parts.push(B(d)); return Buffer.alloc(0); }, final() { const ct = gcm(B(key), B(iv)).encrypt(Buffer.concat(parts)); tag = Buffer.from(ct.subarray(ct.length - 16)); return Buffer.from(ct.subarray(0, ct.length - 16)); }, getAuthTag() { return tag; } }; }
export function createDecipheriv(alg, key, iv) { const parts = []; let tag; return { setAuthTag(t) { tag = B(t); }, update(d) { parts.push(B(d)); return Buffer.alloc(0); }, final() { return Buffer.from(gcm(B(key), B(iv)).decrypt(Buffer.concat([...parts, tag]))); } }; }
export function timingSafeEqual(a, b) { if (a.length !== b.length) throw new RangeError('Input buffers must have the same byte length'); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
export default { randomBytes, createHash, scryptSync, createCipheriv, createDecipheriv, timingSafeEqual };
