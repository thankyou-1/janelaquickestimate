// Share details first. If not, offer a text that is already written. If not that, the card to keep.
const first=person=>String(person||"").trim().split(/\s+/)[0];
const vague=["Other","Just looking for information"];
const list=words=>words.length>1?words.slice(0,-1).join(", ")+" and "+words.at(-1):words[0];
export function textMessage(profile,{name="",services=[]}={}){
  const wants=services.filter(s=>!vague.includes(s)).map(s=>s.toLowerCase());
  return ["Hi "+first(profile.person)+", "+(name.trim()?"this is "+name.trim()+". I":"I")+" just scanned your card.",
    wants.length?"I'd like a price on "+list(wants)+".":"I'd like to ask about your services."].join(" ");
}
// The ?& pair is what lets the same link fill in the message on both iPhone and Android.
export const textLink=(phone,message)=>"sms:+1"+String(phone).replace(/\D/g,"").slice(-10)+"?&body="+encodeURIComponent(message);
export const wording=(how,profile,name="")=>({
  shared:{title:"Thanks, "+first(name)+"!",note:"I'll be in touch soon. Save my number so you know it's me."},
  texted:{title:"Save my number too",note:"That way you know it's me when I text you back."},
  skipped:{title:"Keep my number for later",note:"Save my card so you have it when you need it."}
}[how]);
