import { validateTwilioSignature } from './utils/auth.js';
import { setStatus, table } from './utils/texts.js';

// Twilio says here what became of a text we sent: delivered, failed and so on.
export async function handler(event) {
  if (!validateTwilioSignature(event)) {
    console.warn('sms-status: invalid Twilio signature — rejected');
    return { statusCode: 403, body: 'Forbidden' };
  }
  const params = new URLSearchParams(event.body || ''), sid = params.get('MessageSid'), id = event.queryStringParameters?.id;
  if (!sid) return { statusCode: 200, body: '' };
  try {
    await setStatus(table(), id ? ['id', id] : ['twilio_sid', sid], params.get('MessageStatus'), params.get('ErrorCode'));
    return { statusCode: 200, body: '' };
  } catch (err) {
    console.warn('sms-status error:', err.message);
    return { statusCode: 500, body: '' };
  }
}
