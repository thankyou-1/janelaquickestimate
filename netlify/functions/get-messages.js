import { requireOwner } from './utils/auth.js';
import { phone as normal, shown, table } from './utils/texts.js';

const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, X-Api-Key',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const reply = (statusCode, data) => ({ statusCode, headers, body: JSON.stringify(data) });
const CONSENT = /^\s*(stop|stopall|unsubscribe|cancel|end|quit|start|unstop|yes)\s*$/i;
const COLUMNS = 'id, created_at, direction, body, status, from_number, to_number, client_id, client_name, twilio_sid';

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  const authErr = await requireOwner(event, headers, { signedIn: !!event.queryStringParameters?.threads });
  if (authErr) return authErr;

  const { clientId, phone, limit, order, threads, after } = event.queryStringParameters || {};
  const db = table(), newest = () => db.from('messages').select(COLUMNS).order('created_at', { ascending: false });

  // The whole list in one request: each phone number with its last text and the customer's last text.
  if (threads) {
    const found = new Map(), PAGE = 1000;
    for (let page = 0; page < 5; page++) {
      let query = newest().range(page * PAGE, (page + 1) * PAGE - 1);
      if (after) query = query.gt('created_at', after);
      const { data, error } = await query;
      if (error) return reply(500, { error: error.message });
      for (const row of data) {
        const inbound = row.direction === 'inbound', number = inbound ? row.from_number : row.to_number;
        if (!number) continue;
        const thread = found.get(number) || { number, last: shown(row) };
        if (inbound) thread.lastIn ??= shown(row);
        if (inbound && CONSENT.test(row.body || '')) thread.consent ??= shown(row);
        found.set(number, thread);
      }
      if (data.length < PAGE) break;
    }
    return reply(200, { threads: [...found.values()] });
  }

  // A conversation belongs to a phone number. The contact id also finds texts from an earlier number.
  const number = normal(phone), id = /^[\w-]{1,64}$/.test(clientId || '') && clientId;
  if (!id && !number) return reply(400, { error: 'clientId or phone required' });
  const { data, error } = await newest().limit(Math.min(500, parseInt(limit, 10) || 100))
    .or([id && `client_id.eq.${id}`, number && `from_number.eq.${number}`, number && `to_number.eq.${number}`].filter(Boolean).join(','));
  if (error) return reply(500, { error: error.message });
  return reply(200, { messages: (order === 'desc' ? data : data.reverse()).map(shown) });
}
