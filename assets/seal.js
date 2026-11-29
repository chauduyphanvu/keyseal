// Checks a Keyseal wax seal: an Ed25519 signature, carried in a link's fragment, over the text before it.
// The same rules as Sources/SigilCore/WaxSeal.swift; Tests/SigilCoreTests/Fixtures/seal-vectors.json holds both to it.

const MARKER = '/verify/#v1.';

// The code points that separate words, spelled out so every browser splits as the app does.
const SEPARATORS = new Set([0x20, 0x85, 0xa0, 0x1680, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff]);
for (let c = 0x09; c <= 0x0d; c++) SEPARATORS.add(c);
for (let c = 0x2000; c <= 0x200d; c++) SEPARATORS.add(c);

export function canonical(text) {
  const words = [];
  let word = '';
  const end = () => {
    if (word && !word.includes(MARKER)) words.push(word);
    word = '';
  };
  for (const ch of text.normalize('NFC')) {
    if (SEPARATORS.has(ch.codePointAt(0))) end();
    else word += ch;
  }
  end();
  return new TextEncoder().encode('keyseal-seal-v1\n' + words.join(' '));
}

export function fromBase64URL(s) {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  // A length no base64 has: atob would throw.
  if (s.length % 4 === 1) return null;
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export function toBase64URL(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

// The seal link in `text`: { keyID, signature, domain } or { keyID, signature, publicKey }, or null.
export function findLink(text) {
  const at = text.indexOf(MARKER);
  if (at < 0) return null;
  const token = text.slice(at + MARKER.length).split(/\s/)[0];
  const i = token.indexOf('.');
  const j = token.indexOf('.', i + 1);
  const k = token.indexOf('.', j + 1);
  if (i < 0 || j < 0 || k < 0) return null;
  const keyID = token.slice(0, i);
  const signature = fromBase64URL(token.slice(i + 1, j));
  const kind = token.slice(j + 1, k);
  const value = token.slice(k + 1);
  if (!signature || signature.length !== 64) return null;
  if (kind === 'd') {
    const domain = value.toLowerCase();
    return DOMAIN.test(domain) ? { keyID, signature, domain } : null;
  }
  if (kind === 'k') {
    const publicKey = fromBase64URL(value);
    return publicKey && publicKey.length === 32 ? { keyID, signature, publicKey } : null;
  }
  return null;
}

export async function keyID(publicKey, subtle = crypto.subtle) {
  return toBase64URL(new Uint8Array(await subtle.digest('SHA-256', publicKey)).slice(0, 8));
}

export async function fingerprint(publicKey, subtle = crypto.subtle) {
  const hash = new Uint8Array(await subtle.digest('SHA-256', publicKey)).slice(0, 10);
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex.match(/.{4}/g).join(' ');
}

// The keys in a domain's _keyseal TXT records.
export function keysInRecords(records) {
  const keys = [];
  for (const record of records) {
    const fields = record.replace(/"/g, '').split(';').map((f) => f.trim());
    const k = fields.find((f) => f.startsWith('k='));
    if (!fields.includes('v=keyseal1') || !k) continue;
    const key = fromBase64URL(k.slice(2));
    if (key && key.length === 32) keys.push(key);
  }
  return keys;
}

export async function verify(text, link, publicKey, subtle = crypto.subtle) {
  if ((await keyID(publicKey, subtle)) !== link.keyID) return false;
  try {
    const key = await subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify']);
    return await subtle.verify('Ed25519', key, link.signature, canonical(text));
  } catch {
    return false;
  }
}

// The domain's keys, read from DNS over HTTPS. Throws when the lookup itself fails.
export async function lookUp(domain, fetcher = fetch) {
  const url = `https://cloudflare-dns.com/dns-query?name=_keyseal.${encodeURIComponent(domain)}&type=TXT`;
  const response = await fetcher(url, { headers: { accept: 'application/dns-json' } });
  if (!response.ok) throw new Error('lookup failed');
  const answer = (await response.json()).Answer || [];
  return keysInRecords(answer.filter((a) => a.type === 16).map((a) => a.data));
}
