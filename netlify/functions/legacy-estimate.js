import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';

const reply = (statusCode, body) => ({
  statusCode, headers: {'Content-Type':'application/json','Cache-Control':'no-store'},
  body: JSON.stringify(body)
});

// Old signing links only captured the client ID, not the job ID.
// Route these replies to that client's existing CRM conversation.
export async function handler(event) {
  if (event.httpMethod !== 'POST') return reply(405,{error:'POST required'});
  let input;
  try { input = JSON.parse(event.body); } catch { return reply(400,{error:'Invalid request'}); }
  const {token, action, question} = input || {};
  const text = typeof question === 'string' ? question.trim() : '';
  if (typeof token !== 'string' || !token || !['check','approved','declined','asked'].includes(action)
      || (action === 'asked' && (!text || text.length > 1000))) return reply(400,{error:'Invalid response'});
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  const {data:doc,error} = await db.from('signature_requests')
    .select('client_id,client_name,document_type,status').eq('token',token).single();
  if (error || !doc?.client_id || doc.status==='signed' || !/^(estimate|draft|quote|quoted|sent)$/i.test(doc.document_type?.trim()))
    return reply(404,{error:'Estimate unavailable'});
  const digest = value => createHash('sha256').update(value).digest('hex').slice(0,32);
  const decisionId = 'ER'+digest(token);
  const problem = () => reply(503,{error:'Unable to save a response. Please try again.'});
  const {data:prior,error:readError} = await db.from('messages').select('body').eq('twilio_sid',decisionId).maybeSingle();
  if (readError) return problem();
  if (prior) return reply(200,{status:prior.body.startsWith('Estimate approved')?'approved':'declined'});
  if (action==='check') return reply(200,{status:'pending'});
  const asked = action==='asked';
  const {error:writeError} = await db.from('messages').insert({
    client_id:doc.client_id, client_name:doc.client_name || '',
    direction:'inbound', status:'received',
    body:asked ? 'Estimate question: '+text : 'Estimate '+action+' via review link.',
    twilio_sid:asked ? 'EQ'+digest(token+':'+text) : decisionId,
    from_number:'Estimate review',to_number:process.env.TWILIO_PHONE_NUMBER || 'Janela'
  });
  if (writeError && !(asked && writeError.code==='23505')) return problem();
  return reply(200,{status:action});
}
