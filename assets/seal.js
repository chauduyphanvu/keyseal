// Checks a Keyseal wax seal: an Ed25519 signature, carried in a link's fragment, over the text before it.
// The same rules as Sources/KeysealCore/WaxSeal.swift; Tests/KeysealCoreTests/Fixtures/seal-vectors.json holds both to it.

// The verifier's origin: a link to anywhere else isn't a seal. A test holds it to site.json.
export const SITE = 'https://keyseal.app';
const MARKER = '/verify/#v';

// The code points that separate words, spelled out so every browser splits as the app does. Only the white space mail
// and chat apps change on their own: any other character counts, seen or not.
const SEPARATORS = new Set([0x09, 0x0a, 0x0d, 0x20, 0xa0, 0x3000]);
// Version 1 took more characters for spaces.
const SEPARATORS1 = new Set([0x20, 0x85, 0xa0, 0x1680, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000, 0xfeff]);
for (let c = 0x09; c <= 0x0d; c++) SEPARATORS1.add(c);
for (let c = 0x2000; c <= 0x200d; c++) SEPARATORS1.add(c);

export function words(text, separators = SEPARATORS) {
  const found = [];
  let word = '';
  const end = () => {
    if (word) found.push(word);
    word = '';
  };
  for (const ch of text.normalize('NFC')) {
    if (separators.has(ch.codePointAt(0))) end();
    else word += ch;
  }
  end();
  return found;
}

const who = (link) => (link.domain ? `d.${link.domain}` : `k.${toBase64URL(link.publicKey)}`);

// What is signed: the version, whose seal it is (from version 2), and the words with a single space between them.
export function signed(list, link) {
  const text =
    link.version === 1
      ? `keyseal-seal-v1\n${list.flatMap((word) => words(word, SEPARATORS1)).join(' ')}`
      : `keyseal-seal-v${link.version}\n${who(link)}\n${list.join(' ')}`;
  return new TextEncoder().encode(text);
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

const bare = (word) => (word.startsWith('<') && word.endsWith('>') ? word.slice(1, -1) : word);

// The seal link a word is, all of it: { version, keyID, signature, domain } or { …, publicKey }, or null.
export function readLink(written) {
  const word = bare(written);
  if (!word.startsWith(SITE + MARKER)) return null;
  const [version, key, sig, kind, ...rest] = word.slice((SITE + MARKER).length).split('.');
  if (version !== '1' && version !== '2') return null;
  const signature = fromBase64URL(sig ?? '');
  if (!signature || signature.length !== 64) return null;
  const value = rest.join('.');
  const link = { version: Number(version), keyID: key, signature };
  if (kind === 'd') {
    const domain = value.toLowerCase();
    // Version 2 signs the domain as written, so it's written one way.
    return DOMAIN.test(domain) && (version === '1' || domain === value) ? { ...link, domain } : null;
  }
  if (kind === 'k') {
    const publicKey = fromBase64URL(value);
    return publicKey && publicKey.length === 32 ? { ...link, publicKey } : null;
  }
  return null;
}

// Takes a sealed text apart: { link, words }, 'broken' when it mentions a seal link but not as a sealed text does
// (once, at the end: nothing may hide around a link), or null when it has no seal.
export function readSeal(text) {
  const list = words(text);
  const mentions = (word) => word.includes(MARKER);
  if (!list.some(mentions)) return null;
  const last = list.at(-1);
  const link = readLink(last);
  if (!link) return 'broken';
  // Some mail apps write a link twice, the second time in angle brackets.
  while (list.length && bare(list.at(-1)) === bare(last)) list.pop();
  return list.some(mentions) ? 'broken' : { link, words: list };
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

// 'genuine', 'broken', or 'ambiguous': a version 1 seal over text with characters that version took for spaces (the
// joiners in emoji and in Persian and Indic text among them), so two different texts could have the same seal.
export async function verify(seal, publicKey, subtle = crypto.subtle) {
  const { link } = seal;
  if ((await keyID(publicKey, subtle)) !== link.keyID) return 'broken';
  let good = false;
  try {
    const key = await subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify']);
    good = await subtle.verify('Ed25519', key, link.signature, signed(seal.words, link));
  } catch {
    good = false;
  }
  if (!good) return 'broken';
  if (link.version === 1 && seal.words.some((word) => [...word].some((ch) => SEPARATORS1.has(ch.codePointAt(0))))) {
    return 'ambiguous';
  }
  return 'genuine';
}

// The domain's keys, read from DNS over HTTPS. Throws when the lookup itself fails.
export async function lookUp(domain, fetcher = fetch) {
  const url = `https://cloudflare-dns.com/dns-query?name=_keyseal.${encodeURIComponent(domain)}&type=TXT`;
  const response = await fetcher(url, { headers: { accept: 'application/dns-json' } });
  if (!response.ok) throw new Error('lookup failed');
  const answer = (await response.json()).Answer || [];
  return keysInRecords(answer.filter((a) => a.type === 16).map((a) => a.data));
}
