import crypto from 'crypto';

// Only the business owner may text, call, read messages or create documents.
// The CRM sends the owner's Firebase sign-in with each request. Set CRM_OWNER_UID in
// Netlify to turn the check on. Until then requests are let in, so a deploy can't stop texting.
const PROJECT = 'janela-crm';
const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certs = { keys: {}, until: 0 };

async function googleKey(id) {
  if (Date.now() > certs.until || !certs.keys[id]) {
    const res = await fetch(CERTS);
    if (!res.ok) throw new Error('Could not load the sign-in keys');
    const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1]) || 300;
    certs = { keys: await res.json(), until: Date.now() + age * 1000 };
  }
  return certs.keys[id];
}

async function signedInUser(token) {
  try {
    const [head, body, signature] = token.split('.');
    const read = part => JSON.parse(Buffer.from(part, 'base64url').toString());
    const { alg, kid } = read(head), claims = read(body);
    if (alg !== 'RS256' || claims.aud !== PROJECT || claims.iss !== 'https://securetoken.google.com/' + PROJECT ||
      !(claims.exp * 1000 > Date.now())) return null;
    const key = await googleKey(kid);
    return key && crypto.verify('RSA-SHA256', Buffer.from(head + '.' + body), key, Buffer.from(signature, 'base64url')) ? claims.sub : null;
  } catch {
    return null;
  }
}

// Pass signedIn for anything that must have a sign-in even before the owner is set.
export async function requireOwner(event, headers, { signedIn = false } = {}) {
  const owner = process.env.CRM_OWNER_UID, key = process.env.CRM_API_KEY;
  const provided = event.headers['x-api-key'] || event.headers['X-Api-Key'] || '';
  if (!owner && !key && !signedIn) {
    console.warn('CRM_OWNER_UID not set: endpoint is unprotected');
    return null;
  }
  const user = provided && (owner || !key) ? await signedInUser(provided) : null;
  if (owner ? user === owner : key ? provided === key : user) return null;
  return { statusCode: 401, headers, body: JSON.stringify({ error: 'Sign in to the CRM with the owner account.' }) };
}

// Twilio webhook signature validation (X-Twilio-Signature).
// Set TWILIO_SIG_VALIDATION=off in Netlify env to disable if webhooks
// stop logging (e.g. URL mismatch behind a proxy).
export function validateTwilioSignature(event) {
  if (process.env.TWILIO_SIG_VALIDATION === 'off') return true;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return true;

  const signature = event.headers['x-twilio-signature'] || '';
  if (!signature) return false;

  const url = event.rawUrl || '';
  const params = new URLSearchParams(event.body || '');
  const sorted = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const data = url + sorted.map(([k, v]) => k + v).join('');
  const expected = crypto.createHmac('sha1', token).update(Buffer.from(data, 'utf-8')).digest('base64');

  try {
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}
