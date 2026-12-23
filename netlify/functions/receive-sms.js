import { validateTwilioSignature } from './utils/auth.js';
import { saveInbound, table } from './utils/texts.js';

// Twilio posts inbound SMS here as application/x-www-form-urlencoded. No auto-reply.
export async function handler(event) {
  if (!validateTwilioSignature(event)) {
    console.warn('receive-sms: invalid Twilio signature — rejected');
    return { statusCode: 403, body: 'Forbidden' };
  }
  const params = new URLSearchParams(event.body || ''), from = params.get('From') || '';
  const photos = Array.from({ length: Math.min(10, Number(params.get('NumMedia')) || 0) }, (_, i) => params.get('MediaUrl' + i)).filter(Boolean);
  const body = [params.get('Body'), ...photos.map(url => 'Photo: ' + url)].filter(Boolean).join('\n');
  if (from && body) {
    try {
      await saveInbound(table(), { from, to: params.get('To') || '', body, sid: params.get('MessageSid') || '' });
    } catch (err) {
      // An error here shows up in Twilio's log, where the text can still be read.
      console.warn('receive-sms error:', err.message);
      return { statusCode: 500, body: '' };
    }
  }
  return { statusCode: 200, headers: { 'Content-Type': 'text/xml' }, body: '<?xml version="1.0" encoding="UTF-8"?><Response></Response>' };
}
