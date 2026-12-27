import {required} from '../lib/signoff.mjs';
import { createClient } from '@supabase/supabase-js';

export async function handler(event) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    const { token, signatureDataUrl, signerName, acknowledgements } = JSON.parse(event.body || '{}');

    if (!token || !signatureDataUrl) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'token and signatureDataUrl are required' }),
      };
    }

    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );

    // Verify it exists and is still pending
    const { data: existing, error: fetchErr } = await supabase
      .from('signature_requests')
      .select('status, client_name, document_type, document_html')
      .eq('token', token)
      .single();

    if (fetchErr || !existing) {
      return { statusCode: 404, headers, body: JSON.stringify({ error: 'Request not found' }) };
    }

    if (/^(estimate|draft|quote|quoted|sent)$/i.test(existing.document_type?.trim())) {
      return { statusCode:409, headers, body:JSON.stringify({error:'Please refresh this estimate to approve, decline, or ask a question.'}) };
    }
    if (existing.status === 'signed') {
      return { statusCode: 409, headers, body: JSON.stringify({ error: 'Already signed' }) };
    }

    const risks=required(existing.document_html);
    if(risks.length&&(!Array.isArray(acknowledgements)||!risks.every(k=>acknowledgements.includes(k))||typeof signerName!=='string'||!signerName.trim())){
      return {statusCode:400,headers,body:JSON.stringify({error:'Review and acknowledge each service risk and provide your name.'})};
    }
    const signedAt = new Date().toISOString();
    const resolvedName = signerName || existing.client_name || '';

    const { error: saveErr } = await supabase
      .from('signature_requests')
      .update({
        status: 'signed',
        ...(risks.length?{document_html:existing.document_html+'<!-- acknowledged '+risks.join(',')+' at '+signedAt+' -->'}:{}),
        signature_data_url: signatureDataUrl,
        signer_name: resolvedName,
        signed_at: signedAt,
      })
      .eq('token', token).eq('status','pending').select('status').single();

    // Never mark a document signed without its signature.
    if (saveErr) {
      console.error('Signature not saved:', saveErr.message);
      return { statusCode: 500, headers, body: JSON.stringify({ error: 'Your signature could not be saved. Please try again or call us.' }) };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true }),
    };
  } catch (err) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: err.message }) };
  }
}
