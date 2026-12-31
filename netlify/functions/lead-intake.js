import {findPlace} from '../../home/address.mjs';
import {offerFor,qualifies,hangerOffer} from '../../offers.mjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

// Only the page that made a request gets its key back, so nobody can change another customer's request by guessing its number.
const leadKey = id => createHmac('sha256', process.env.SUPABASE_SERVICE_KEY).update('lead:' + id).digest('base64url');
const owns = lead => {
  const given = Buffer.from(String(lead?.key || '')), real = Buffer.from(leadKey(lead?.id));
  return given.length === real.length && timingSafeEqual(given, real);
};

// Sends the lead's id to the CRM, which looks it up and alerts the owner's phone.
async function alertOwner(id) {
  try {
    await fetch('https://janelacrm.netlify.app/.netlify/functions/owner-alerts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'lead', id: String(id) }),
      signal: AbortSignal.timeout(4000)
    });
  } catch (err) {
    console.warn('Lead alert not sent:', err.message);
  }
}

export async function handler(event) {
  try {
    const data = event.body ? JSON.parse(event.body) : null;

if (!data) {
  return {
    statusCode: 400,
    body: JSON.stringify({ error: 'No form data received' })
  };
}

    const supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );

    const now = new Date().toISOString();
    if(data.priceRequest!==undefined){
      const amount=/^\$[0-9,]+( to \$[0-9,]+)?$/;
      if(typeof data.priceRequest!=="string"||data.priceRequest.length>40||!amount.test(data.priceRequest)||typeof data.Phone!=="string"||!/^1?\d{10}$/.test(data.Phone.replace(/\D/g,""))||typeof data.Name!=="string"||!data.Name.trim()||data.Name.length>60||!/^([A-Za-z ,]){1,150}$/.test(data["Selected Services"]))return {statusCode:400,body:"{}"};
      const date=new Date().toLocaleDateString("en-US",{timeZone:"America/New_York",month:"short",day:"numeric",year:"numeric"});
      data.Notes="Price range text requested · "+date+" · "+data.priceRequest+" before discounts. One reply only.";
      delete data.Lead;
      data["Estimated Price"]="";
    }
    let offer=offerFor(new Date(now)),zone=null,point="";
    data.Notes=String(data.Notes||"").replace(/\[Janela:[^\]\n]*\]/gi,"");
    if(data.via==="hanger"&&data.season==="NEIGHBOR"&&data.firstJob===true&&data.Address){
      try{
        const p=await findPlace({label:data.Address},{signal:AbortSignal.timeout(4500)});
        if(p&&!p.rough&&p.label===data.Address){
          const r=await fetch("https://janelacrm.netlify.app/.netlify/functions/neighborhood",{method:"POST",body:JSON.stringify({lat:p.lat,lng:p.lng}),signal:AbortSignal.timeout(4000)});
          const result=r.ok&&await r.json();
          if(result.zone&&hangerOffer(result.remaining)){
            zone=result.zone;point="|"+p.lat+"|"+p.lng;
            offer=hangerOffer(result.remaining);
          }
        }
      }catch{}
      if(!zone&&data.bookOffer)return {statusCode:409,body:JSON.stringify({error:"Check neighborhood availability again."})};
    }
    const base=Number(String(data["Base Estimate Before Discount"]||"").replace(/^\$/,""));
    const wants=!data.priceRequest&&data.firstJob===true&&qualifies(base,String(data["Selected Services"]).split(", ").includes("Window Cleaning"),offer);
    const booking=String(data.Notes||"").startsWith("Booking request ·");
    const checkFirst=async id=>{
      try{
        const r=await fetch("https://janelacrm.netlify.app/.netlify/functions/first-visit",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,number:data.Phone}),signal:AbortSignal.timeout(6000)});
        return r.ok&&(await r.json()).eligible===true;
      }catch{return false}
    };
    let applied=false;
    if(base>0){
      data["Estimated Price"]="$"+base.toFixed(2);
      data["Discount Code"]="";
    }
    const apply=()=>{
      applied=true;
      data["Discount Code"]=offer.code;
      data["Estimated Price"]="$"+(base-offer.amount).toFixed(2);
      data.Notes+=(data.Notes?"\n":"")+offer.label;
    };
    if(booking&&data.bookOffer){
      if(!wants||data.bookOffer!==offer.code||!data.Lead||!owns(data.Lead)||!await checkFirst(data.Lead.id)||(!zone&&offerFor().code!==offer.code))
        return {statusCode:409,body:JSON.stringify({error:"Review the current offer before booking."})};
      apply();
    }
    // Keep the channel on both initial requests and revised bookings.
    const storedNotes=()=>String(data.Notes||'').replace(/\n\[Janela:(?:door-hanger|business-card)\]$/,'')+(booking&&applied&&zone?"\n[Janela:neighbor:"+zone+point+"]\n[Janela:door-hanger]":data.via==="card"?"\n[Janela:business-card]":data.via==="hanger"?"\n[Janela:door-hanger]":"");
    const row = {
          name: data.Name || '',
          phone: data.Phone || '',
          address: data.Address || '',
          timeline: data.Timeline || '',
          notes: storedNotes(),
          services: data["Selected Services"] || '',
          estimate: data["Estimated Price"] || '',
          submitted_at: now,

          window_cleaning_type: data["Window Cleaning Type"] || '',
          window_condition: data["Window Condition"] || '',
          standard_windows: data["Standard Windows"] || '',
          large_windows: data["Large Windows"] || '',
          french_pane_windows: data["French Pane Windows"] || '',
          interior_and_exterior: data["Interior and Exterior"] || '',
          ladder_work_windows_count: data["Ladder Work Windows Count"] || '',
          frames_tracks_sills: data["Frames Tracks Sills"] || '',
          screens_selected: data["Screens"] || '',
          hard_water: data["Hard Water"] || '',
          scrape_scrub: data["Scrape Scrub"] || '',

          house_square_footage: data["House Square Footage"] || '',
          house_stories: data["House Stories"] || '',
          house_surface_type: data["House Surface Type"] || '',
          house_condition: data["House Condition"] || '',

          surface_knows_square_footage: data["Surface Knows Square Footage"] || '',
          surface_square_footage: data["Surface Square Footage"] || '',
          surface_type: data["Surface Type"] || '',
          surface_condition: data["Surface Condition"] || '',
          surface_stain_fee: data["Surface Stain Fee"] || '',
          surface_access_fee: data["Surface Access Fee"] || '',

          roof_square_footage: data["Roof Square Footage"] || '',
          roof_type: data["Roof Type"] || '',
          roof_condition: data["Roof Condition"] || '',
          roof_pitch: data["Roof Pitch"] || '',

          other_service_description: data["Other Service Description"] || '',
          base_estimate: data["Base Estimate Before Discount"] || '',
          in_person_services: data["Services Requiring In Person Quote"] || ''
    };

    // A customer who changes their quote updates the request Kyle already has. The CRM picks the change up like a new one.
    let changed = null;
    if (data.Lead && owns(data.Lead)) {
      ({ data: changed } = await supabase.from('website_leads').update({ ...row, imported_to_crm: false }).eq('id', data.Lead.id).select('id').maybeSingle());
    }
    const { data: saved, error: dbError } = changed ? { data: changed } : await supabase
      .from('website_leads')
      .insert([{ ...row, created_at: now }])
      .select('id')
      .single();

    if (dbError) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: dbError.message })
      };
    }

    if(wants&&!booking){
      const ok=await checkFirst(saved.id);
      if(ok&&(zone||offerFor().code===offer.code))apply();
      else data.Notes+="\nFirst-job offer not applied. Verify eligibility before booking.";
      const {data:updated,error}=await supabase.from("website_leads").update({
        notes:storedNotes(),estimate:data["Estimated Price"],submitted_at:new Date().toISOString(),imported_to_crm:false
      }).eq("id",saved.id).eq("submitted_at",now).select("id").maybeSingle();
      if(error||!updated)return {statusCode:409,body:"{}"};
    }
    const promotion=applied?offer.code:null;
    // The alert and the email go out together so neither waits for the other.
    const alerted = changed && !String(row.notes).startsWith("Booking request ·") ? null : alertOwner(saved?.id);
    const lead = { id: saved?.id, key: leadKey(saved?.id) };

    const emailPayload = {
      _subject: changed ? 'Updated Janela Enterprise Estimate Request' : 'New Janela Enterprise Estimate Request',
      _captcha: 'false',
      _template: 'table',

      Name: data.Name || '',
      Phone: data.Phone || '',
      Address: data.Address || '',
      Timeline: data.Timeline || '',
      Notes: data.Notes || '',

      'Selected Services': data["Selected Services"] || '',
      'Estimated Price': data["Estimated Price"] || '',
      'Base Estimate Before Discount': data["Base Estimate Before Discount"] || '',
      'Discount Code': data["Discount Code"] || '',
      'Services Requiring In Person Quote': data["Services Requiring In Person Quote"] || '',

      'Window Cleaning Type': data["Window Cleaning Type"] || '',
      'Window Condition': data["Window Condition"] || '',
      'Standard Windows': data["Standard Windows"] || '',
      'Large Windows': data["Large Windows"] || '',
      'French Pane Windows': data["French Pane Windows"] || '',
      'Interior and Exterior': data["Interior and Exterior"] || '',
      'Ladder Work Windows Count': data["Ladder Work Windows Count"] || '',
      'Frames Tracks Sills': data["Frames Tracks Sills"] || '',
      'Screens': data["Screens"] || '',
      'Hard Water': data["Hard Water"] || '',
      'Scrape Scrub': data["Scrape Scrub"] || '',

      'House Square Footage': data["House Square Footage"] || '',
      'House Stories': data["House Stories"] || '',
      'House Surface Type': data["House Surface Type"] || '',
      'House Condition': data["House Condition"] || '',

      'Surface Knows Square Footage': data["Surface Knows Square Footage"] || '',
      'Surface Square Footage': data["Surface Square Footage"] || '',
      'Surface Type': data["Surface Type"] || '',
      'Surface Condition': data["Surface Condition"] || '',
      'Surface Stain Fee': data["Surface Stain Fee"] || '',
      'Surface Access Fee': data["Surface Access Fee"] || '',

      'Roof Square Footage': data["Roof Square Footage"] || '',
      'Roof Type': data["Roof Type"] || '',
      'Roof Condition': data["Roof Condition"] || '',
      'Roof Pitch': data["Roof Pitch"] || '',

      'Other Service Description': data["Other Service Description"] || ''
    };

    const emailed = fetch(
      'https://formsubmit.co/ajax/janelaenterpriseservices@gmail.com',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(emailPayload),
        signal: AbortSignal.timeout(6000)
      }
    ).then(async res => res.ok ? '' : (await res.text()) || 'no reason given').catch(err => err.message);

    // The lead is already saved, so a failed email never tells the customer it was lost.
    const [emailProblem] = await Promise.all([emailed, alerted]);

    if (emailProblem) {
      console.error('FormSubmit email failed:', emailProblem);

      return {
        statusCode: 200,
        body: JSON.stringify({
          success: true, promotion,
          lead,
          warning: 'Lead saved to database, but email copy failed'
        })
      };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true, promotion, lead })
    };

  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message })
    };
  }
}