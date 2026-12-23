import crypto from 'crypto';
import { phone, saveInbound, setStatus, table } from './utils/texts.js';

// The MacBook's side of texting from the owner's own number. Off until MAC_TEXT_KEY is set.
// It asks for texts to send, reports how each one went, and passes on replies from customers.
const reply = (statusCode, data) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
const LATE = 2 * 3600000; // An old "on my way" is worse than none.
const same = (a, b) => crypto.timingSafeEqual(...[a, b].map(x => crypto.createHash('sha256').update(String(x)).digest()));
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const mark = guid => 'mac-' + String(guid).replace(/[^\w-]/g, '').slice(0, 80);

export async function handler(event) {
  const secret = process.env.MAC_TEXT_KEY || '';
  if (secret.length < 24) return reply(503, { error: 'The MacBook is not connected.' });
  if (!same(event.headers['x-mac-key'] || '', secret)) return reply(401, { error: 'Wrong key.' });
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });
  try {
    const { action, id, status, code, guid, texts } = JSON.parse(event.body || '{}'), db = table();
    // Only numbers the business has texted, so personal messages never leave the Mac.
    const customers = async () => [...new Set(must(await db.from('messages').select('to_number').eq('direction', 'outbound')
      .order('created_at', { ascending: false }).limit(1000)).map(r => r.to_number).filter(Boolean))];

    if (action === 'next') {
      const late = new Date(Date.now() - LATE).toISOString();
      must(await db.from('messages').update({ status: 'failed:late' }).eq('status', 'queued').lt('created_at', late));
      const waiting = must(await db.from('messages').select('id').eq('status', 'queued').order('created_at', { ascending: true }).limit(5));
      const mine = [];
      // Claiming only works while a text is still waiting, so two asks cannot both get it.
      for (const row of waiting) mine.push(...must(await db.from('messages').update({ status: 'sending' }).eq('id', row.id).eq('status', 'queued').select('id, to_number, body')));
      return reply(200, { texts: mine.map(r => ({ id: r.id, to: r.to_number, body: r.body })), numbers: await customers() });
    }
    if (action === 'done') {
      if (guid) {
        const [row] = must(await db.from('messages').select('twilio_sid').eq('id', id).limit(1));
        if (row && !row.twilio_sid.includes('.')) must(await db.from('messages').update({ twilio_sid: mark(guid) + '.' + row.twilio_sid }).eq('id', id));
      }
      await setStatus(db, ['id', id], status, code && String(code).replace(/\W/g, '').slice(0, 20));
      return reply(200, { ok: true });
    }
    if (action === 'seen') {
      const known = new Set(await customers());
      for (const text of (texts || []).slice(0, 50)) {
        const number = phone(text.number), sid = mark(text.guid), body = String(text.body || '').slice(0, 5000), at = new Date(text.at).toISOString();
        if (!text.guid || !body || !known.has(number)) continue;
        if (!text.mine) { await saveInbound(db, { from: number, to: process.env.MY_PHONE_NUMBER || '', body, sid, at }); continue; }
        if (must(await db.from('messages').select('id').like('twilio_sid', sid + '%').limit(1)).length) continue;
        must(await db.from('messages').insert({ client_id: '', client_name: '', direction: 'outbound', body, status: 'sent', twilio_sid: sid, from_number: process.env.MY_PHONE_NUMBER || '', to_number: number, created_at: at }));
      }
      return reply(200, { ok: true });
    }
    return reply(400, { error: 'Unknown action' });
  } catch (err) {
    console.warn('mac-texts error:', err.message);
    return reply(500, { error: 'Not saved. Try again.' });
  }
}
