import {FIX,GOOD,STARTS,startWith,toggleWords} from "./review-words.mjs";
const el=id=>document.getElementById(id),make=(tag,set={},...kids)=>{const n=Object.assign(document.createElement(tag),set);n.append(...kids);return n};
const text=el("text"),SAY=["","Poor","Not great","Okay","Good","Great"];
let rating=0;

for(let n=1;n<=5;n++){
  const pick=make("input",{type:"radio",name:"rating",value:n});
  pick.setAttribute("aria-label",n+(n===1?" star, ":" stars, ")+SAY[n]);
  pick.onchange=()=>rate(n);
  el("stars").append(make("label",{},pick,make("span",{textContent:"★"})));
}
function rate(n){
  const happy=n>=4,changed=!rating||happy!==rating>=4;
  rating=n;
  [...el("stars").querySelectorAll("label")].forEach((l,i)=>l.classList.toggle("on",i<n));
  el("words").hidden=false;
  if(!changed)return;
  // Words tapped for the other kind of review go. Anything the customer typed stays.
  for(const [,s] of [...GOOD,...FIX])text.value=toggleWords(text.value,s,false);
  el("tapTitle").textContent=happy?"Tap anything that’s true":"What went wrong?";
  el("textTitle").textContent=happy?"Your review. Change anything so it sounds like you.":"What should Kyle make right?";
  el("startBox").hidden=el("publicOnly").hidden=!happy;
  el("send").textContent=happy?"Post my review":"Send to Kyle privately";
  el("where").textContent=happy?"Your name and review will show on our website.":"This goes to Kyle and is not posted on the website.";
  el("taps").replaceChildren(...(happy?GOOD:FIX).map(([label,sentence])=>{
    const box=make("input",{type:"checkbox"});
    box.onchange=()=>{text.value=toggleWords(text.value,sentence,box.checked);grow();el("problem").textContent=""};
    return make("label",{},box,label);
  }));
  grow();
}
const grow=()=>{text.style.height="auto";text.style.height=text.scrollHeight+4+"px"};
text.oninput=()=>{grow();el("problem").textContent=""};
el("starts").append(...STARTS.map(s=>{
  const b=make("button",{type:"button",textContent:s.trim().replace(/,$/,"")+"…"});
  b.onclick=()=>{text.value=startWith(text.value,s);grow();text.focus();text.setSelectionRange(text.value.length,text.value.length)};
  return b;
}));

// A link from a receipt says which visit this is about.
const link=new URLSearchParams(location.search),visit=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(link.get("visit")||"")?link.get("visit"):"";
el("pinBox").hidden=!visit;
if(/^\d{5}$/.test(link.get("zip")||"")){
  const use=make("button",{type:"button",className:"link",textContent:"Use my ZIP, "+link.get("zip")});
  use.onclick=()=>{el("zip").value=link.get("zip");use.remove()};
  el("zip").after(use);
}
const tellCRM=pin=>visit&&fetch("https://janelacrm.netlify.app/.netlify/functions/visit-feedback",{method:"POST",keepalive:true,credentials:"omit",referrerPolicy:"origin",body:JSON.stringify({action:"done",id:visit,pin})}).catch(()=>{});

async function save(review){
  const at="https://www.gstatic.com/firebasejs/10.12.5/firebase-";
  const [{initializeApp},{getFirestore,collection,doc,setDoc,addDoc,serverTimestamp}]=await Promise.all([import(at+"app.js"),import(at+"firestore.js")]);
  const db=getFirestore(initializeApp({authDomain:"janela-reviews.firebaseapp.com",projectId:"janela-reviews",storageBucket:"janela-reviews.firebasestorage.app",messagingSenderId:"252514685388",appId:"1:252514685388:web:ae58d7830fe847f09c0d69"}));
  const row={...review,createdAt:serverTimestamp()};
  if(rating<4){await addDoc(collection(db,"privateFeedback"),row);return}
  const zip=el("zip").value.trim();
  Object.assign(row,{avatar:""},/^\d{5}$/.test(zip)?{serviceZip:zip}:{});
  if(!visit||!el("pin").checked){await addDoc(collection(db,"publicReviews"),row);return}
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("pin:"+visit));
  const pin=Array.from(new Uint8Array(hash).slice(0,10),n=>n.toString(16).padStart(2,"0")).join("");
  await setDoc(doc(db,"publicReviews",pin),row);
  return pin;
}
el("review").onsubmit=async e=>{
  e.preventDefault();
  const words=text.value.trim(),name=el("name").value.trim(),b=el("send"),label=b.textContent;
  if(!words){el("problem").textContent="Tap a few words above, or write one line.";return text.focus()}
  b.disabled=true;b.textContent="Sending";
  try{
    tellCRM(await save({name:name||"Anonymous",rating,text:words}));
    el("review").hidden=true;el("done").hidden=false;
    el("thanks").textContent="Thank you"+(name?", "+name.split(/\s+/)[0]:"")+".";
    el("next").textContent=rating>=4?"Your review helps neighbors decide. Know someone whose house could use a cleaning?":"Kyle will read this. If you’d like to talk now, call 229-507-2689.";
    el("share").hidden=rating<4;
    el("thanks").focus();scrollTo(0,0);
  }catch{el("problem").textContent="That didn’t send. Your words are still here. Check your connection and try again."}
  b.disabled=false;b.textContent=label;
};
el("share").onclick=async()=>{
  const url="https://janelaquickestimate.netlify.app/",say="Type your address and see what it costs to clean your house:";
  if(navigator.share)return navigator.share({text:say,url}).catch(()=>{});
  await navigator.clipboard?.writeText(say+" "+url).catch(()=>{});el("share").textContent="Link copied";
};
