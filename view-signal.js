export async function viewId(kind,token){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(kind+":"+token));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
let running=false;
export function trackView(kind,token,endpoint="/.netlify/functions/document-views"){
 if(running||!token||!globalThis.crypto?.randomUUID||/bot|crawler|preview|spider|facebookexternalhit/i.test(navigator.userAgent))return;
 running=true;
 const session=crypto.randomUUID(),key=viewId(kind,token);
 let start,timer,active=false;
 async function signal(hidden){
  try{
   const id=await key;
   if(!hidden&&document.hidden)return;
   await fetch(endpoint,{method:"POST",credentials:"omit",referrerPolicy:"no-referrer",keepalive:true,body:JSON.stringify({id,session,hidden})});
  }catch{}
 }
 function hide(){
  clearTimeout(start);clearInterval(timer);
  if(active)signal(true);
  active=false;
 }
 function show(){
  if(document.hidden||document.prerendering)return hide();
  if(active)return;
  clearTimeout(start);
  start=setTimeout(()=>{
   if(document.hidden)return;
   active=true;signal(false);
   timer=setInterval(()=>signal(false),20000);
  },2000);
 }
 document.addEventListener("visibilitychange",show);
 document.addEventListener("prerenderingchange",show);
 window.addEventListener("pageshow",show);
 window.addEventListener("pagehide",hide);
 window.addEventListener("document-finished",()=>{
  hide();
  document.removeEventListener("visibilitychange",show);
  document.removeEventListener("prerenderingchange",show);
  window.removeEventListener("pageshow",show);
 },{once:true});
 show();
}
