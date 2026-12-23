import { createClient } from '@supabase/supabase-js';

// Every text is one row in "messages", whichever phone sends it. Rows only change through this file.
// twilio_sid holds "<sender's id>.<our key>", so a retry finds the first try instead of sending twice.
export const table = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

export function phone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length === 10 ? '+1' + digits : digits.length > 10 ? '+' + digits : null;
}

// News can arrive late or out of order, so a text only ever moves forward.
const STEPS = ['queued', 'accepted', 'scheduled', 'sending', 'sent', 'delivered', 'read'];
export async function setStatus(db, [column, value], status, code) {
  const bad = ['failed', 'undelivered', 'canceled'].includes(status), at = STEPS.indexOf(status);
  if (!bad && at < 0) return;
  const save = word => {
    const change = db.from('messages').update({ status: word }).eq(column, value);
    return bad ? change.not('status', 'in', '(delivered,read)') : status === 'delivered' ? change.neq('status', 'read') : change.in('status', STEPS.slice(0, at));
  };
  const { error } = await save(bad ? 'failed' + (code ? ':' + code : '') : status);
  if (error) throw new Error(error.message);
}

// What the CRM sees. The reason for a failure is kept behind the word "failed".
export function shown({ twilio_sid, status, ...row }) {
  const [word, code] = String(status || '').split(':');
  return { ...row, status: word === 'undelivered' ? 'failed' : word, ...(code ? { code } : {}), key: String(twilio_sid || '').split('.').pop() };
}

export async function saveInbound(db, { from, to, body, sid, at }) {
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  if (sid && must(await db.from('messages').select('id').eq('twilio_sid', sid).limit(1)).length) return;
  // Any earlier text with a contact on it tells us who this number is.
  const [who] = must(await db.from('messages').select('client_id, client_name')
    .or(`to_number.eq.${from},from_number.eq.${from}`).neq('client_id', '')
    .order('created_at', { ascending: false }).limit(1));
  must(await db.from('messages').insert({
    client_id: who?.client_id || '', client_name: who?.client_name || '', direction: 'inbound',
    body, status: 'received', twilio_sid: sid, from_number: from, to_number: to, ...(at ? { created_at: at } : {}),
  }));
  // The phone company blocks texts after STOP. This also clears anything still waiting to go out.
  if (/^\s*(stop|stopall|unsubscribe|cancel|end|quit)\s*$/i.test(body)) {
    const off = () => db.from('scheduled_messages').update({ status: 'cancelled', note: 'client texted STOP' }).eq('status', 'pending');
    await off().eq('to_number', from);
    if (who?.client_id) await off().eq('client_id', who.client_id);
    await db.from('messages').update({ status: 'failed:21610' }).eq('status', 'queued').eq('to_number', from);
  }
}
