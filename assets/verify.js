// The verifier page: checks the pasted text's seal in the browser. Only a domain's name ever leaves, to DNS.
import { findLink, fingerprint, fromBase64URL, lookUp, verify } from './seal.js';

const text = document.getElementById('seal-text');
const result = document.getElementById('seal-result');

function say(message, state) {
  result.textContent = message;
  result.classList.toggle('error', state === 'broken');
}

async function check() {
  const link = findLink(text.value);
  if (!link) return say('There’s no Keyseal seal in this text. Paste the text together with the link that followed it.', 'none');
  if (!crypto.subtle) return say('This browser can’t check seals. Try a current Safari, Chrome or Firefox.', 'none');
  if (link.publicKey) {
    if (!(await verify(text.value, link, link.publicKey))) return say('Broken seal: this isn’t the text that was sealed.', 'broken');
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
    if (await verify(text.value, link, key)) return say(`Genuine: sealed by ${link.domain}, and nothing has been changed.`, 'genuine');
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
    text.value = new TextDecoder().decode(bytes);
    check();
  }
} else if (fragment.startsWith('v1.')) {
  say('This link is a seal. Paste the text it came with above, link included, to check it.', 'none');
}
