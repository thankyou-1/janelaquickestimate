// Phase 6: the CRM owns follow-up reminders. Never drain old scheduled_messages,
// even if an existing Netlify schedule still invokes this endpoint.
export const config = { schedule: '0 14,18,22 * * *' };
export async function handler(event) {
  if (event?.type !== 'schedule') return {statusCode:405,body:'Method Not Allowed'};
  return {statusCode:200,body:JSON.stringify({sent:0,skipped:'manual follow-ups'})};
}
