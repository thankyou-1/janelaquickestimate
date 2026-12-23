import crypto from 'crypto';
import { requireOwner } from './utils/auth.js';
import { phone, setStatus, table } from './utils/texts.js';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (statusCode, data) => ({ statusCode, headers, body: JSON.stringify(data) });

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const authErr = await requireOwner(event, headers);
  if (authErr) return authErr;
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });

  try {
    const { to, body, clientId, clientName, key: given } = JSON.parse(event.body || '{}');
    if (!to || !String(body || '').trim()) return reply(400, { error: 'to and body are required' });
    const number = phone(to);
    if (!number) return reply(400, { error: 'Invalid phone number' });
    if (body.length > 1600) return reply(400, { error: 'That text is too long. Keep it under 1,600 letters.' });

    // TEXT_SENDER=mac leaves the text for the MacBook to pick up. Twilio requires an explicit opt-in.
    const { TWILIO_ACCOUNT_SID: account, TWILIO_AUTH_TOKEN: secret, TWILIO_PHONE_NUMBER: business, MY_PHONE_NUMBER: own } = process.env;
    const mac = process.env.TEXT_SENDER === 'mac';
    if (!mac && process.env.TWILIO_SMS_ENABLED !== 'on') return reply(503, { error: 'Twilio texting is paused. Open your phone’s Messages app to send manually.' });
    if (!mac && !(account && secret && business)) return reply(503, { error: 'Texting is not connected yet, so this was not sent.' });

    // Save first. A text that goes out is always on record, and the same key never sends twice.
    const db = table(), key = /^[a-z0-9-]{8,64}$/i.test(given || '') ? given : crypto.randomUUID();
    const first = given ? await db.from('messages').select('id, status').like('twilio_sid', '%' + key).limit(1) : { data: [] };
    const before = first.data?.[0];
    if (before && !/^(failed|undelivered)/.test(before.status)) return reply(200, { success: true, messageId: before.id, status: before.status });
    const fresh = { status: mac ? 'queued' : 'sending', twilio_sid: key };
    const saved = first.error ? first : before
      ? await db.from('messages').update({ ...fresh, created_at: new Date().toISOString() }).eq('id', before.id).select('id').single()
      : await db.from('messages').insert({
        ...fresh, client_id: String(clientId ?? ''), client_name: clientName || '', direction: 'outbound', body,
        from_number: (mac ? own : business) || '', to_number: number,
      }).select('id').single();
    if (saved.error) {
      console.warn('Text not saved:', saved.error.message);
      return reply(500, { error: 'The text could not be saved, so it was not sent. Try again.' });
    }
    const id = saved.data.id;
    if (mac) return reply(200, { success: true, messageId: id, status: 'queued' });

    let res, data;
    try {
      res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: 'Basic ' + Buffer.from(`${account}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
        // The row id travels with the text, so news about it finds the right row even if it beats our own save.
        body: new URLSearchParams({
          From: business, To: number, Body: body,
          StatusCallback: `${process.env.URL || 'https://janelaquickestimate.netlify.app'}/.netlify/functions/sms-status?id=${id}`,
        }).toString(),
      });
      data = await res.json();
    } catch (err) {
      console.warn('Twilio not reached:', err.message);
      await setStatus(db, ['id', id], 'failed', 'offline');
      return reply(502, { error: 'The phone company did not answer.', code: 'offline', messageId: id });
    }
    if (!res.ok) {
      await setStatus(db, ['id', id], 'failed', data.code);
      return reply(400, { error: data.message || 'Twilio error', code: data.code, messageId: id });
    }
    await db.from('messages').update({ twilio_sid: `${data.sid}.${key}` }).eq('id', id);
    await setStatus(db, ['id', id], 'sent');
    return reply(200, { success: true, sid: data.sid, messageId: id, status: 'sent' });
  } catch (err) {
    return reply(500, { error: err.message });
  }
}
