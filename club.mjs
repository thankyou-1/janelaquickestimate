const $=id=>document.getElementById(id)
const form=$('join'), parts=[...form.elements.part]
const preview=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&location.port==='5174'
if(preview){
 const banner=document.createElement('p')
 banner.textContent='Local preview · Nothing will be sent or booked.'
 banner.style.cssText='margin-top:12px;padding:10px;background:#fff1cb;border-radius:9px'
 form.before(banner)
 $('review').querySelector('button').textContent='Preview confirmation'
}
let chosen, busy=false, flexible=false, version=0
const dateOf=s=>new Date(s+'T12:00:00')
const label=s=>dateOf(s).toLocaleDateString('en-US',{dateStyle:'full'})
async function openings(){
 const r=await fetch('https://janelacrm.netlify.app/.netlify/functions/open-times',{cache:'no-store',signal:AbortSignal.timeout(6500)})
 if(!r.ok)throw Error()
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date())
 return (await r.json()).filter(d=>d.date>=today&&(d.am||d.pm)).sort((a,b)=>a.date.localeCompare(b.date))
}
function select(day){
 chosen=day
 for(const b of $('grid').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.date===day.date))
 for(const [i,p] of parts.entries()){
  p.disabled=!(i?day.pm:day.am)
  p.checked=!p.disabled&&!(day.am&&day.pm)
 }
 $('choice').textContent=label(day.date)
 $('send').disabled=!form.elements.part.value
}
for(const p of parts)p.onchange=()=>{$('send').disabled=false}
async function calendar(){
 const current=++version
 chosen=null;flexible=false
 $('send').disabled=true
 $('send').textContent='Review request →'
 $('hint').textContent='Checking availability…'
 $('grid').replaceChildren()
 $('choice').textContent=''
 $('parts').hidden=true
 for(const p of parts){p.checked=false;p.disabled=true}
 const days=await openings().catch(()=>[])
 if(current!==version)return
 if(!days.length){
  flexible=true
  $('hint').textContent='No openings are showing right now. Register and we’ll text you to arrange a quote.'
  $('send').textContent='Review request →'
  $('send').disabled=false
  return
 }
 $('parts').hidden=false
 $('hint').textContent='Choose a highlighted day.'
 const cell=(tag,text)=>{
  const node=document.createElement(tag)
  node.textContent=text;$('grid').append(node);return node
 }
 for(const month of new Set(days.map(d=>d.date.slice(0,7)))){
  const date=dateOf(month+'-01')
  cell('b',date.toLocaleDateString('en-US',{month:'long',year:'numeric'}))
  for(const weekday of 'Su Mo Tu We Th Fr Sa'.split(' '))cell('span',weekday)
  for(let i=0;i<date.getDay();i++)cell('span','')
  for(let n=1;n<=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();n++){
   const d=days.find(d=>d.date===month+'-'+String(n).padStart(2,'0'))
   if(!d){cell('span',n);continue}
   const b=cell('button',n)
   b.type='button';b.dataset.date=d.date;b.setAttribute('aria-label',label(d.date))
   b.setAttribute('aria-pressed','false');b.onclick=()=>select(d)
  }
 }
}
function step(i){
 const section=['details','schedule','review']
 section.forEach((id,n)=>$(id).hidden=n!==i)
 $('status').textContent=''
 $('progress').textContent='Step '+(i+1)+' of 3 · '+['Your details','Quote visit','Review'][i]
 document.querySelector('progress').value=i+1
 const heading=$(section[i]).querySelector('h1')
 heading.tabIndex=-1;heading.focus();window.scrollTo(0,0)
}
$('change').onclick=()=>step(1)
$('edit').onclick=()=>{
 version++;step(0)
}
form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 const {name,phone,address,service,part}=Object.fromEntries(new FormData(form))
 const status=$('status')
 status.textContent=''
 if(!$('details').hidden){
  if(!name.trim()||!address.trim()||!/^1?\d{10}$/.test(phone.replace(/\D/g,''))){
   status.textContent='Please check your name, address and 10-digit mobile number.';return
  }
  step(1)
  return calendar()
 }
 if(!flexible&&(!chosen||!part))return
 if(!$('schedule').hidden){
  $('summary').textContent=[service,chosen?label(chosen.date)+' · '+part+' (Eastern)':'Text me to arrange a date','',name,phone,address].join('\n')
  step(2);return
 }
 busy=true;$('review').disabled=true
 try{
  if(chosen&&!(await openings()).some(d=>d.date===chosen.date&&d[part==='morning'?'am':'pm'])){
   step(1);status.textContent='That window is no longer available. Please choose again.'
   await calendar();return
  }
  const when=chosen?chosen.date+' '+part+' Eastern':'Flexible · contact to arrange'
  const body={Name:name.trim(),Phone:phone.trim(),Address:address.trim(),Timeline:when,
   Notes:'Janela Club registration · Quote visit requested · '+when+' · Pending approval. Send Club invitation after first cleaning. No recurring agreement yet.',
   'Selected Services':service,'Services Requiring In Person Quote':service}
  if(!preview){
   const r=await fetch('/.netlify/functions/lead-intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)})
   if(!r.ok||!(await r.json()).success)throw Error()
  }
  form.hidden=true;$('done').hidden=false
  $('receipt').textContent='We received your Janela Club registration and quote request'+(chosen?' for '+label(chosen.date)+' in the '+part:'')+'. Your visit is pending confirmation.'
  if(preview){
   $('done').querySelector('h1').textContent='Confirmation preview'
   $('receipt').textContent='Example only · '+$('receipt').textContent
   $('done').querySelector('h2').textContent='After a real request'
  }
  $('done').querySelector('h1').focus()
 }catch{status.textContent='We couldn’t confirm your request. Please check with Janela before submitting again.'}
 finally{busy=false;$('review').disabled=false}
}
