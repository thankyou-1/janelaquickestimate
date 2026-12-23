// A pretend database and phone company, so the real text functions can run with nothing sent.
import { handler as status } from '../netlify/functions/sms-status.js';

export const DB = 'https://pretend.supabase.co', OURS = '+12295550100';
const like = (value, pattern) => new RegExp('^' + pattern.split('%').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(value);
const list = text => text.slice(1, -1).split(',').map(v => v.replace(/^"|"$/g, ''));
function check(row, column, rule) {
  const value = row[column] == null ? '' : String(row[column]);
  const [, not, op, want] = rule.match(/^(not\.)?(\w+)\.([\s\S]*)$/);
  const yes = { eq: () => value === want.replace(/^"|"$/g, ''), neq: () => value !== want, gt: () => value > want, lt: () => value < want, like: () => like(value, want), in: () => list(want).includes(value) }[op]();
  return not ? !yes : yes;
}
export function pretend({ twilio = () => ({}), broken = () => false, stamp } = {}) {
  const rows = { messages: [], scheduled_messages: [], calls: [] }, sent = [], asked = [], real = globalThis.fetch;
  let n = 0, clock = Date.now() - 5000000;
  stamp ??= () => new Date(clock += 1000).toISOString();
  async function tables(url, { method = 'GET', body, headers }) {
    const table = url.pathname.split('/').pop(), all = rows[table], q = url.searchParams, get = name => new Headers(headers).get(name) || '';
    asked.push(method + ' ' + table);
    if (broken(method, table)) return Response.json({ message: 'The database is down' }, { status: 500 });
    const fits = row => [...q].every(([k, v]) => ['select', 'order', 'limit', 'offset', 'columns'].includes(k) ||
      (k === 'or' ? v.slice(1, -1).split(',').some(p => check(row, p.split('.')[0], p.slice(p.indexOf('.') + 1))) : check(row, k, v)));
    let out;
    if (method === 'POST') all.push(...(out = [].concat(JSON.parse(body)).map(r => ({ id: String(++n), created_at: stamp(), ...r }))));
    else if (method === 'PATCH') (out = all.filter(fits)).forEach(r => Object.assign(r, JSON.parse(body)));
    else {
      const [by, way] = (q.get('order') || 'created_at.asc').split('.'), from = Number(q.get('offset') || 0);
      out = all.filter(fits).sort((a, b) => (a[by] < b[by] ? -1 : 1) * (way === 'desc' ? -1 : 1)).slice(from, from + Math.min(1000, Number(q.get('limit') || 1000)));
    }
    if (get('accept').includes('pgrst.object')) return Response.json(out[0]);
    return method === 'GET' || get('prefer').includes('representation') ? Response.json(out.map(r => ({ ...r }))) : new Response(null, { status: 204 });
  }
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input?.url || input);
    if (url.origin === DB) return tables(url, options);
    if (url.hostname !== 'api.twilio.com') return real(input, options);
    const form = Object.fromEntries(new URLSearchParams(String(options.body)));
    const text = { sid: 'SM' + String(sent.length + 1).padStart(32, '0'), ...form };
    const answer = await twilio(text, phone);
    if (answer?.error) return Response.json({ message: answer.error, code: answer.code }, { status: 400 });
    sent.push(text);
    return Response.json({ sid: text.sid, status: 'queued' }, { status: 201 });
  };
  const phone = {
    rows: rows.messages, sent, asked, stamp,
    // What the phone company says later about a text.
    news: (text, word, more = {}) => {
      const rawUrl = text.StatusCallback;
      return status({ httpMethod: 'POST', headers: {}, rawUrl, queryStringParameters: Object.fromEntries(new URL(rawUrl).searchParams), body: new URLSearchParams({ MessageSid: text.sid, MessageStatus: word, ...more }).toString() });
    },
    add: row => { const full = { id: String(++n), created_at: stamp(), client_id: '', client_name: '', direction: 'inbound', status: 'received', body: 'Hi', twilio_sid: 'SM' + n, from_number: '+12295550111', to_number: OURS, ...row }; rows.messages.push(full); return full; },
    stop: () => { globalThis.fetch = real; },
  };
  return phone;
}
Object.assign(process.env, { SUPABASE_URL: DB, SUPABASE_SERVICE_KEY: 'test', TWILIO_ACCOUNT_SID: 'AC_test', TWILIO_AUTH_TOKEN: 'test', TWILIO_PHONE_NUMBER: OURS, MY_PHONE_NUMBER: '+12295550101', TWILIO_SIG_VALIDATION: 'off', CRM_API_KEY: 'test' });
export const run = async (name, { body, query = {}, method = body ? 'POST' : 'GET', headers = {}, form } = {}) => {
  const { handler } = await import('../netlify/functions/' + name + '.js');
  const out = await handler({ httpMethod: form ? 'POST' : method, headers: { 'x-api-key': 'test', ...headers }, queryStringParameters: query, body: form ? new URLSearchParams(form).toString() : JSON.stringify(body || {}), rawUrl: 'https://x.test/' });
  let data = null; try { data = JSON.parse(out.body); } catch {}
  return { http: out.statusCode, ...data };
};
