import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { pretend, run, OURS } from './pretend.mjs';

let phone;
const start = options => { process.env.TWILIO_SMS_ENABLED = 'on'; return phone = pretend(options); };
afterEach(() => { phone?.stop(); for (const k of ['TWILIO_SMS_ENABLED', 'TEXT_SENDER', 'MAC_TEXT_KEY']) delete process.env[k]; });
const DEE = '+12295550111', send = (body, more = {}) => run('send-sms', { body: { to: '(229) 555-0111', body, clientId: 'dee', clientName: 'Dee', ...more } });
const thread = query => run('get-messages', { query }).then(r => r.messages);

test('a sent text is saved once, with who, what and how it went', async () => {
  start();
  const out = await send('See you at 9');
  assert.equal(out.success, true);
  assert.deepEqual(phone.rows.map(r => [r.direction, r.body, r.status, r.client_id, r.to_number]), [['outbound', 'See you at 9', 'sent', 'dee', DEE]]);
  await phone.news(phone.sent[0], 'delivered');
  assert.equal((await thread({ clientId: 'dee' }))[0].status, 'delivered');
});
test('delivery news that beats the save is not lost', async () => {
  start({ twilio: (text, p) => p.news(text, 'delivered').then(() => ({})) });
  await send('Quick one');
  assert.equal(phone.rows[0].status, 'delivered');
});
test('late news never moves a text backwards', async () => {
  start(); await send('Hi');
  await phone.news(phone.sent[0], 'delivered'); await phone.news(phone.sent[0], 'sent');
  assert.equal(phone.rows[0].status, 'delivered');
  await phone.news(phone.sent[0], 'undelivered', { ErrorCode: '30005' });
  assert.equal(phone.rows[0].status, 'delivered');
});
test('a text the phone company blocked shows as failed, with the reason', async () => {
  start(); await send('Hi');
  await phone.news(phone.sent[0], 'undelivered', { ErrorCode: '30034' });
  const [m] = await thread({ clientId: 'dee' });
  assert.equal(m.status, 'failed'); assert.equal(m.code, '30034');
});
test('a text refused right away is kept as failed', async () => {
  start({ twilio: () => ({ error: 'unverified', code: 21608 }) });
  const out = await send('Hi');
  assert.equal(out.code, 21608); assert.equal(out.success, undefined);
  const [m] = await thread({ clientId: 'dee' });
  assert.equal(m?.status, 'failed'); assert.equal(m.code, '21608');
});
test('tapping send twice, or trying again after a lost answer, sends one text', async () => {
  start(); const key = crypto.randomUUID();
  await send('On my way', { key }); const again = await send('On my way', { key });
  assert.equal(again.success, true); assert.equal(phone.sent.length, 1); assert.equal(phone.rows.length, 1);
  await send('On my way', { key: crypto.randomUUID() });
  assert.equal(phone.sent.length, 2);
});
test('trying a failed text again reuses it instead of adding another', async () => {
  let down = true; start({ twilio: () => down ? { error: 'busy', code: 20429 } : {} });
  const key = crypto.randomUUID();
  await send('Hello', { key }); down = false; await send('Hello', { key });
  assert.deepEqual(phone.rows.map(r => r.status), ['sent']);
  assert.equal((await thread({ clientId: 'dee' }))[0].key, key);
});
test('a text that cannot be saved is not sent', async () => {
  start({ broken: method => method === 'POST' });
  assert.equal((await send('Hi')).http, 500); assert.equal(phone.sent.length, 0);
});
test('before texting is connected it says so', async () => {
  start(); const sid = process.env.TWILIO_ACCOUNT_SID; delete process.env.TWILIO_ACCOUNT_SID;
  try { const out = await send('Hi'); assert.equal(out.http, 503); assert.match(out.error, /not connected/); } finally { process.env.TWILIO_ACCOUNT_SID = sid; }
  assert.equal(phone.rows.length, 0);
});
test('a long conversation shows its newest texts', async () => {
  start(); for (let i = 1; i <= 230; i++) phone.add({ client_id: 'dee', body: 'Text ' + i });
  const all = await thread({ clientId: 'dee', limit: '200' });
  assert.equal(all.length, 200); assert.equal(all.at(-1).body, 'Text 230'); assert.equal(all[0].body, 'Text 31');
});
test('a conversation follows the phone number, whatever contact it was saved under', async () => {
  start();
  phone.add({ body: 'Do you clean gutters?' });
  phone.add({ client_id: 'tmp_1', direction: 'outbound', from_number: OURS, to_number: DEE, body: 'We do' });
  phone.add({ client_id: 'someone', from_number: '+12295550199', body: 'Not this one' });
  assert.deepEqual((await thread({ clientId: 'dee', phone: '229-555-0111' })).map(m => m.body), ['Do you clean gutters?', 'We do']);
});
test('one request lists every conversation, new numbers too', async () => {
  start();
  for (let i = 0; i < 1200; i++) phone.add({ client_id: 'dee', body: 'Old ' + i });
  phone.add({ from_number: '+12295550177', body: 'Is this Janela?' });
  const mark = phone.add({ direction: 'outbound', from_number: OURS, to_number: DEE, body: 'Thanks Dee' }).created_at;
  phone.asked.length = 0;
  const { threads } = await run('get-messages', { query: { threads: '1' } });
  assert.deepEqual(threads.map(t => [t.number, t.last.body, t.lastIn?.body]), [[DEE, 'Thanks Dee', 'Old 1199'], ['+12295550177', 'Is this Janela?', 'Is this Janela?']]);
  assert.ok(phone.asked.length <= 2);
  phone.add({ client_id: 'dee', body: 'Newest' });
  assert.deepEqual((await run('get-messages', { query: { threads: '1', after: mark } })).threads.map(t => t.last.body), ['Newest']);
});
const incoming = (more = {}) => run('receive-sms', { form: { From: DEE, To: OURS, Body: 'Yes please', MessageSid: 'SMin1', ...more } });
test('a reply is saved once, even when the phone company sends it twice', async () => {
  start(); await incoming(); await incoming();
  assert.equal(phone.rows.length, 1);
});
test('a photo with no words is kept, with its link', async () => {
  start(); await incoming({ Body: '', NumMedia: '1', MediaUrl0: 'https://api.twilio.com/photo1' });
  assert.match(phone.rows[0]?.body || '', /Photo: https:\/\/api\.twilio\.com\/photo1/);
});
test('a reply that could not be saved is reported, not swallowed', async () => {
  start({ broken: method => method === 'POST' });
  assert.equal((await incoming()).http, 500);
});
test('news for a text still needs the phone company signature', async () => {
  start(); process.env.TWILIO_SIG_VALIDATION = 'on';
  try {
    await send('Hi'); await phone.news(phone.sent[0], 'delivered');
    assert.equal(phone.rows[0].status, 'sent');
  } finally { process.env.TWILIO_SIG_VALIDATION = 'off'; }
});

const KEY = 'k'.repeat(32), mac = (body, key = KEY) => run('mac-texts', { body, headers: { 'x-mac-key': key } });
const useMac = () => Object.assign(process.env, { TEXT_SENDER: 'mac', MAC_TEXT_KEY: KEY });
test('with the MacBook as sender, a text waits its turn and is handed over once', async () => {
  useMac(); start();
  assert.equal((await send('From my own number')).status, 'queued');
  assert.equal(phone.sent.length, 0); assert.equal(phone.rows[0].from_number, '+12295550101');
  phone.rows[0].created_at = new Date().toISOString();
  const { texts } = await mac({ action: 'next' });
  assert.deepEqual(texts.map(t => [t.to, t.body]), [[DEE, 'From my own number']]);
  assert.deepEqual((await mac({ action: 'next' })).texts, []);
  await mac({ action: 'done', id: texts[0].id, status: 'sent', guid: 'G-1' });
  await mac({ action: 'done', id: texts[0].id, status: 'delivered' });
  assert.equal((await thread({ clientId: 'dee' }))[0].status, 'delivered');
});
test('a text that waited too long for the MacBook is not sent late', async () => {
  useMac(); start(); await send('See you at 9 this morning');
  phone.rows[0].created_at = new Date(Date.now() - 3 * 3600000).toISOString();
  assert.deepEqual((await mac({ action: 'next' })).texts, []);
  assert.deepEqual((await thread({ clientId: 'dee' })).map(m => [m.status, m.code]), [['failed', 'late']]);
});
test('the MacBook adds replies and texts typed on the phone, for customers only', async () => {
  useMac(); start(); await send('Hi Dee');
  const { texts: [text] } = (phone.rows[0].created_at = new Date().toISOString(), await mac({ action: 'next' }));
  await mac({ action: 'done', id: text.id, status: 'sent', guid: 'G-1' });
  const at = new Date().toISOString(), seen = [
    { guid: 'G-1', number: DEE, body: 'Hi Dee', mine: true, at },
    { guid: 'G-2', number: DEE, body: 'Hi Kyle', at }, { guid: 'G-3', number: DEE, body: 'Be there soon', mine: true, at },
    { guid: 'G-4', number: '+12295550142', body: 'Dinner at 6?', at }];
  await mac({ action: 'seen', texts: seen }); await mac({ action: 'seen', texts: seen });
  assert.deepEqual(phone.rows.map(r => [r.direction, r.body]), [['outbound', 'Hi Dee'], ['inbound', 'Hi Kyle'], ['outbound', 'Be there soon']]);
  assert.deepEqual((await mac({ action: 'next' })).numbers, [DEE]);
});
test('STOP clears texts still waiting for the MacBook', async () => {
  useMac(); start(); await send('Hi'); await send('One more');
  await mac({ action: 'seen', texts: [{ guid: 'G-9', number: DEE, body: 'Stop', at: new Date().toISOString() }] });
  assert.deepEqual((await mac({ action: 'next' })).texts, []);
  assert.equal(phone.rows[0].status, 'failed:21610');
});
test('the MacBook door is shut without its key', async () => {
  start(); assert.equal((await mac({ action: 'next' })).http, 503);
  useMac(); for (const key of ['', 'x', 'k'.repeat(31)]) assert.equal((await mac({ action: 'next' }, key)).http, 401);
  process.env.MAC_TEXT_KEY = 'short'; assert.equal((await mac({ action: 'next' }, 'short')).http, 503);
});
test('a STOP is still passed on after they text again', async () => {
  start(); phone.add({ body: 'STOP' }); phone.add({ body: 'Sorry, wrong person' });
  const { threads: [t] } = await run('get-messages', { query: { threads: '1' } });
  assert.equal(t.lastIn.body, 'Sorry, wrong person'); assert.equal(t.consent.body, 'STOP');
});
test('the whole list is only for someone signed in, even before the owner is set', async () => {
  start(); phone.add({ body: 'Hi' });
  const key = process.env.CRM_API_KEY; delete process.env.CRM_API_KEY;
  try {
    const out = await run('get-messages', { query: { threads: '1' } });
    assert.equal(out.http, 401); assert.equal(out.threads, undefined);
    assert.equal((await run('get-messages', { query: { threads: '1' }, headers: { 'x-api-key': 'made.up.token' } })).http, 401);
  } finally { if (key) process.env.CRM_API_KEY = key; }
});

test('default pause blocks even an older client before saving or sending', async () => {
  start();
  delete process.env.TWILIO_SMS_ENABLED;
  const result = await send('Draft only');
  assert.equal(result.http, 503);
  assert.match(result.error, /paused/);
  assert.equal(phone.sent.length, 0);
  assert.equal(phone.rows.length, 0);
});
