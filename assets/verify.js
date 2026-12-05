// The verifier page: checks the pasted text's seal in the browser. Only a domain's name ever leaves, to DNS.
import { fingerprint, fromBase64URL, lookUp, readSeal, verify } from './seal.js';

const text = document.getElementById('seal-text');
const result = document.getElementById('seal-result');

const ambiguous =
  'This seal is of an older kind that can’t vouch for this text. Ask the sender to seal it again with a current Keyseal.';

function say(message, state) {
  result.textContent = message;
  result.classList.toggle('error', state === 'broken');
}

async function check() {
  const seal = readSeal(text.value);
  if (!seal) return say('There’s no Keyseal seal in this text. Paste the text together with the link that followed it.', 'none');
  if (seal === 'broken') {
    return say('Broken seal: this isn’t the text that was sealed. A seal’s link comes once, at the very end: paste the text and its link, and nothing after the link.', 'broken');
  }
  const { link } = seal;
  if (!crypto.subtle) return say('This browser can’t check seals. Try a current Safari, Chrome or Firefox.', 'none');
  if (link.publicKey) {
    const verdict = await verify(seal, link.publicKey);
    if (verdict === 'ambiguous') return say(ambiguous, 'broken');
    if (verdict !== 'genuine') return say('Broken seal: this isn’t the text that was sealed.', 'broken');
    return say(`Unchanged since it was sealed, by the key ${await fingerprint(link.publicKey)}. Check that fingerprint with the sender.`, 'key');
  }
  say(`Looking up ${link.domain}’s key…`, 'none');
  let keys;
  try {
    keys = await lookUp(link.domain);
  } catch {
    return say(`Couldn’t look up ${link.domain}’s key. Check the connection and try again.`, 'none');
  }
  for (const key of keys) {
    const verdict = await verify(seal, key);
    if (verdict === 'ambiguous') return say(ambiguous, 'broken');
    if (verdict !== 'genuine') continue;
    // Version 1 didn't sign the domain: anyone can publish someone else's key as their own and put their domain in.
    return link.version === 1
      ? say(`Unchanged since it was sealed, with a key ${link.domain} publishes. This is an older kind of seal, which doesn’t prove ${link.domain} sealed it.`, 'key')
      : say(`Genuine: sealed by ${link.domain}, and nothing has been changed.`, 'genuine');
  }
  if (keys.length === 0) return say(`Not vouched for: ${link.domain} publishes no Keyseal key.`, 'broken');
  say(`Broken seal: this isn’t what ${link.domain} sealed.`, 'broken');
}

document.querySelector('form.seal-check').addEventListener('submit', (event) => {
  event.preventDefault();
  check();
});

// Keyseal opens this page with the text in the fragment, which no server is sent.
const fragment = location.hash.slice(1);
if (fragment.startsWith('t=')) {
  const bytes = fromBase64URL(fragment.slice(2));
  if (bytes) {
    text.value = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    check();
  }
} else if (/^v\d+\./.test(fragment)) {
  say('This link is a seal. Paste the text it came with above, link included, to check it.', 'none');
}
