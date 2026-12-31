import {offerFor,hangerOffer} from "./offers.mjs";
import {typicalRange,JOBS,PHONE,SIDINGS,SIZES,estimate,leadPayload,milesAway,money,openDays,phoneOk,rangeText,sizeFacts,sizeOf,textLink,textToKyle,withStories} from "./estimate.mjs";
import {addressHere,findPlace,searchAddresses,startsLikeHouse} from "./home/address.mjs";
import {homeFacts,lookupHome} from "./home/lookup.mjs";
import {measurePaving} from "./home/measure.mjs";
import {readReviews} from "./public-reviews.mjs";
import {leadKeeper} from "./lead.mjs";
import {keepProgress,readProgress} from "./progress.mjs";

const el=id=>document.getElementById(id),pause=ms=>new Promise(r=>setTimeout(r,ms));
const make=(tag,set={},...kids)=>{const n=Object.assign(document.createElement(tag),set);n.append(...kids);return n};
// Count the furthest step once per browser tab per Eastern day. No visitor ID leaves the browser.
const via=new URLSearchParams(location.search).get("via");
const channel=via==="hanger"?"h":via==="card"?"c":"";
const ownerText=document.getElementById("ownerText");
if(ownerText&&/iPhone|iPad|Macintosh/.test(navigator.userAgent))ownerText.href=ownerText.href.replace("?body=","&body=");
const funnel=new Set();
function track(stage){
  if(location.hostname!=="janelaquickestimate.netlify.app")return;
  const day=new Date().toLocaleDateString("sv-SE",{timeZone:"America/New_York"});
  for(let i=1;i<=stage;i++)for(const source of channel?["",channel]:[""]){
    const key="janela-"+day+"-"+source+i;
    if(funnel.has(key))continue;
    try{if(sessionStorage.getItem(key))continue}catch{}
    funnel.add(key);
    fetch("https://janelacrm.netlify.app/.netlify/functions/website-stats",{method:"POST",body:source+String(i),referrerPolicy:"no-referrer",credentials:"omit",keepalive:true})
     .then(r=>{if(r.ok)sessionStorage.setItem(key,"1");else funnel.delete(key)}).catch(()=>funnel.delete(key));
  }
}
track(1);
const STEPS=["find","home","you","price"];

const fresh=()=>({place:null,home:null,facts:null,on:["windows"],inside:false,siding:"Vinyl",windows:undefined,stories:undefined,driveway:0});
let state=fresh(),asked=false,step="find",run=0,stop=null;
let approved="";
const currentOffer=()=>via==="hanger"&&state.territoryOffer||offerFor()
el("hangerIntro").hidden=via!=="hanger"
el("savingsText").href=ownerText.href.split("body=")[0]+"body="+encodeURIComponent("Hi Kyle, I received my estimate. Are there any other savings available?")
let areaVersion=0
async function checkArea(place,old){
 const version=++areaVersion
 const status=el("hangerStatus")
 status.hidden=false
 status.textContent="Checking your neighborhood offer…"
 let result
 try{
  if(!place.rough){
   const r=await fetch("https://janelacrm.netlify.app/.netlify/functions/neighborhood",{method:"POST",body:JSON.stringify({lat:place.lat,lng:place.lng}),signal:AbortSignal.timeout(5500)})
   if(r.ok)result=await r.json()
  }
 }catch{}
 if(old()||version!==areaVersion)return
 state.territoryOffer=hangerOffer(result?.remaining)
 state.full=result?.matched&&result.remaining===0
 status.textContent=state.territoryOffer?.label||(state.full?"All 10 offers have been claimed. Get your estimate, then text Kyle to ask about other savings.":result?"This address is outside our participating areas. Regular offers apply.":"We couldn’t verify this area. Regular offers are shown.")
 displayOffer(currentOffer())
}
const identityKey=()=>JSON.stringify([el("phone").value,currentOffer().code,state.place?.label||el("where").value]);
const quote=()=>estimate(state.facts,{...state,verified:approved===identityKey()});
// What the maps say, then anything the customer corrected.
function workOut(){
  const {home,sqft,stories,size,trace}=state;
  state.facts=home?homeFacts({...home,sqft:sqft||home.sqft},trace,stories):withStories(sizeFacts(size,sqft),stories);
}
const tab=(()=>{try{return sessionStorage}catch{return null}})();

// ---- Moving between steps. The phone's back button goes back a step instead of leaving. ----
function show(next,{record=true,jump=true}={}){
  if(record&&next!==step)history.pushState({step:next},"",location.pathname+location.search);
  step=document.body.dataset.step=next;
  for(const id of STEPS)el(id).hidden=id!==next;
  if(next==="price"){tellKyle();showPrice()}
  if(next==="home")showHome();
  if(next==="you")showYou();
  remember();
  if(!jump)return;
  const card=el("quote"),top=card.getBoundingClientRect().top;
  if(top<70||top>innerHeight*.4)scrollTo({top:scrollY+top-80,behavior:"instant"});
  if(next!=="find")el(next).querySelector("h2")?.focus({preventScroll:true});
}
document.body.dataset.step="find";
addEventListener("popstate",e=>{
  const to=e.state?.step;
  if(!to||to===step)return;
  show(to!=="find"&&!state.facts?"find":to,{record:false});
});
for(const b of document.querySelectorAll("[data-to]"))b.onclick=()=>show(b.dataset.to);

// ---- 1. Address ----
const address=el("address"),choices=el("choices");
for(const link of document.querySelectorAll('a[href="#estimator"]')){
  link.addEventListener("click",event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    if(step!=="find")show("find",{jump:false});
    address.focus({preventScroll:true});
    address.select();
    window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  });
}
const compare=el("compareGlass");
function reveal(){
  const value=compare.valueAsNumber,frame=compare.closest("figure");
  frame.style.setProperty("--cut",value+"%");
  compare.setAttribute("aria-valuetext",value+"% before, "+(100-value)+"% after");
  const [left,right]=frame.querySelectorAll("span");
  left.hidden=value<30;right.hidden=value>70;
}
compare.addEventListener("input",reveal);
reveal();
let options=[],at=-1,asking=null,timer;
function listOptions(rows){
  options=rows;at=-1;
  choices.replaceChildren(...rows.map((r,i)=>{
    const li=make("li",{id:"choice"+i},r.street,make("span",{textContent:[r.city,r.state,r.zip].filter(Boolean).join(", ").replace(/, (\d{5})$/," $1")}));
    li.setAttribute("role","option");li.setAttribute("aria-selected","false");
    li.onclick=()=>pick(r);
    return li;
  }));
  choices.hidden=!rows.length;address.setAttribute("aria-expanded",String(!!rows.length));address.removeAttribute("aria-activedescendant");
}
address.oninput=()=>{
  el("findProblem").textContent="";clearTimeout(timer);asking?.abort();
  if(!startsLikeHouse(address.value))return listOptions([]);
  timer=setTimeout(async()=>{
    const mine=asking=new AbortController();
    const rows=await searchAddresses(address.value,{signal:mine.signal}).catch(()=>[]);
    if(!mine.signal.aborted&&step==="find")listOptions(rows);
  },110);
};
address.onkeydown=e=>{
  if(e.key==="Escape")return listOptions([]);
  if(!options.length||!/^Arrow(Up|Down)$/.test(e.key))return;
  e.preventDefault();at=(at+(e.key==="ArrowDown"?1:-1)+options.length)%options.length;
  [...choices.children].forEach((li,i)=>li.setAttribute("aria-selected",String(i===at)));address.setAttribute("aria-activedescendant","choice"+at);
};
address.onblur=()=>setTimeout(()=>{if(document.activeElement!==address)choices.hidden=true},200);
address.onfocus=()=>{if(options.length)choices.hidden=false};
function pick(row){address.value=row.label;listOptions([]);address.blur();openHome(row)}
el("find").onsubmit=async e=>{
  e.preventDefault();clearTimeout(timer);
  const text=address.value.trim();
  if(at>=0)return pick(options[at]);
  if(!startsLikeHouse(text)){el("findProblem").textContent="Start with your house number and street.";return address.focus()}
  const rows=options.length?options:await searchAddresses(text).catch(()=>[]);
  pick(rows[0]||{label:text});
};
el("here").onclick=()=>{
  const b=el("here"),label=b.textContent,done=problem=>{b.disabled=false;b.textContent=label;el("findProblem").textContent=problem};
  if(!navigator.geolocation)return done("Your phone didn’t share a location. Type your address instead.");
  b.disabled=true;b.textContent="Finding you";
  navigator.geolocation.getCurrentPosition(async({coords})=>{
    const row=await addressHere({lat:coords.latitude,lng:coords.longitude}).catch(()=>null);
    if(!row||!startsLikeHouse(row.label))return done("We couldn’t tell which house is yours. Type your address instead.");
    done("");pick(row);
  },()=>done("Your phone didn’t share a location. Type your address instead."),{enableHighAccuracy:true,timeout:9000,maximumAge:60000});
};
el("noAddress").onclick=()=>{++run;stop?.abort();state=fresh();el("hangerStatus").hidden=true;show("home")};

// ---- 2. The home and its price range ----
async function openHome(row){
  const mine=++run;stop?.abort();stop=new AbortController();
  const {signal}=stop,old=()=>mine!==run;
  state={...fresh(),on:state.on,inside:state.inside,loading:true,title:row.street||row.label};
  el("hangerStatus").hidden=true;
  show("home");
  // A slow map never leaves someone stuck. They can pick a size and carry on.
  const slow=setTimeout(()=>{if(!old()&&!state.facts){state.slow=true;showHome()}},5000);
  try{
    const place=await findPlace(row,{signal});
    if(old())return;
    if(!place)throw Error("unknown");
    state.place=place;state.title=place.street;
    const [home]=await Promise.all([lookupHome(place),via==="hanger"?checkArea(place,old):null]);
    if(old())return;
    await measure(home,{signal,old});
  }catch{if(!old()&&!state.facts){state.loading=false;state.place??={...row,label:row.label};state.lost=true;showHome()}}
  finally{clearTimeout(slow)}
}
async function measure(home,{signal,old}){
  state.home=home;
  if(!home.house&&!home.sqft)throw Error("no roof");
  const paving=measurePaving(home,signal).catch(()=>null).then(t=>{if(!old()&&state.home){state.trace=t&&{by:t.by,sizes:t.sizes,offer:t.offer,from:t.from};workOut();state.measured=true;if(!state.loading)refresh()}});
  await Promise.race([paving,pause(2500)]);
  if(old())return;
  if(!state.facts)workOut();
  state.loading=false;state.slow=false;
  refresh();
  dispatchEvent(new CustomEvent("quote-ready",{detail:{zip:state.place?.zip||""}}));
}
const refresh=()=>{if(step==="price"){tellKyle();showPrice()}else if(step==="home")showHome()};

let windowStep=0;
function windowOptions(){
 const panel=make("div",{className:"window-options"});
 function draw(focus=false){
  const nav=make("div",{className:"window-nav"});
  const go=(title,step)=>{const b=make("button",{type:"button",textContent:title});b.onclick=()=>{windowStep=step;draw(true)};return b};
  if(windowStep===2){
   nav.append(make("span",{textContent:(state.inside?"Inside & outside":"Outside only")+" · "+({some:"Some French panes",all:"All French panes"}[state.french]||"No French panes")}),go("Edit",0));
   panel.replaceChildren(nav);
  }else{
   const second=windowStep===1;
   nav.append(make("strong",{textContent:second?"2 / 2   French panes?":"1 / 2   Which sides?"}),go(second?"Back":"Next →",second?0:1));
   const key=second?"french":"inside";
   const choices=second?[["No","none"],["Some","some"],["All","all"]]:[["Outside only",false],["Inside too",true]];
   const group=make("div",{className:"sides"+(second?" three":"")});
   for(const [title,value] of choices){
    const r=make("input",{type:"radio",name:key,checked:(state[key]??"none")===value});
    r.onchange=()=>{state[key]=value;totals()};
    group.append(make("label",{},r,title));
   }
   panel.replaceChildren(nav,group);
   if(second){
    const hint=make("details",{},make("summary",{textContent:"What are French panes?"}),make("p",{},el("paneArt").content.cloneNode(true),"Raised bars split the glass into small squares. Flat glass counts as No."));
    panel.append(make("div",{className:"window-nav"},hint,go("Done",2)));
   }
  }
  if(focus)panel.querySelector("input:checked,button")?.focus({preventScroll:true});
 }
 draw();return panel;
}
function showHome(){
  const f=state.facts,ask=!f&&(!state.loading||state.slow),unsure=f&&state.home&&(state.place?.rough||state.home.rough||!state.home.sqft&&!state.home.house);
  el("homeTitle").textContent=f||state.loading?state.title||"Your home":state.lost?"How big is this one?":"Your home";
  el("wait").hidden=!!f||!state.loading;
  el("sizes").hidden=!(ask||f&&!state.home||unsure);
  if(f)for(const [i,id] of Object.keys(SIZES).entries())el("sizeChips").children[i].setAttribute("aria-pressed",String(id===sizeOf(f.sqft)));
  el("priced").hidden=!f;
  const far=state.place?.lat&&milesAway(state.place)>40;
  const note=!f&&state.lost?"We couldn’t look up the size. Pick the closest and you’ll still get a price.":!f&&state.slow?"The lookup is slow today. Pick a size to keep going.":
    unsure?"Please check the home size. Tap the size that’s closest to yours.":far?"You’re a little outside our usual area. Send it anyway and we’ll let you know if we can make the trip.":"";
  el("homeNote").textContent=note;el("homeNote").hidden=!note;
  el("drawing").toggleAttribute("hidden",!f);
  if(!f)return;
  el("homeTitle").before(el("drawing"));
  const q=quote();
  el("jobs").replaceChildren(...q.offered.flatMap(j=>{
    const box=make("input",{type:"checkbox",checked:j.on});
    box.onchange=()=>flip(j.id,box.checked);
    const row=make("label",{className:"job"},box,make("span",{textContent:j.name}),make("small",{textContent:j.id==="windows"?(j.guess?"about ":"")+j.size:j.guess&&j.id==="driveway"?"typical size":""}));
    if(j.id!=="windows"||!j.on)return [row];
    return [row,windowOptions()];
  }));
  // Only asked when the maps can't tell, and it stays put once answered.
  state.asks||=f.guessed.includes("stories");
  el("tall").hidden=!state.asks||!state.on.some(id=>id==="windows"||id==="house");
  for(const [i,b] of [...el("tallChips").children].entries())b.setAttribute("aria-pressed",String(state.stories===i+1));
  el("used").textContent=`Sizes we used: ${f.sqft.toLocaleString("en-US")} sq ft`+(state.stories||!state.asks?`, ${f.stories} ${f.stories===1?"story":"stories"}`:"");
  el("sqft").value=f.sqft;el("windowCount").value=state.windows??f.windows;el("stories").value=state.stories||f.stories;el("siding").value=state.siding;
  el("drive").value=state.driveway;el("driveBox").hidden=!state.on.includes("driveway");el("drive").options[0].text=f.driveway?"As measured":"Typical size";
  totals();clean();
}
// The drawing goes from dull to clean as jobs are picked. Parts this home doesn't have stay clean.
function clean(){
  const offered=quote().offered.map(j=>j.id);
  for(const n of el("drawing").querySelectorAll("[data-part]")){
    const id=n.dataset.part,on=state.on.includes(id);
    n.classList.toggle("on",n.classList.contains("shine")?on&&offered.includes(id):on||!offered.includes(id));
  }
}
function displayOffer(offer){
  el("promotion").hidden=false;
  el("promotion").textContent=offer.label;
  el("offerTerms").textContent=offer.label;
}
displayOffer(via==="hanger"?{label:"Door hanger special · $50 off qualifying first cleanings over $200 in participating areas."}:offerFor());
el("firstJob").onchange=e=>{state.firstJob=e.target.checked;totals();remember()};
function totals(){
  const q=quote();
  el("range").textContent=q.jobs.length?rangeText(typicalRange(q)):"Pick at least one";
  displayOffer(q.offer);
  el("firstOffer").hidden=!q.eligible;
  el("firstJob").checked=!!state.firstJob;
  el("priceCopy").hidden=!q.jobs.length;
  el("rangeStatus").textContent="";
  if(q.jobs.length&&step==="home")track(2);
  el("variation").hidden=!q.jobs.length;
  el("variationText").textContent="The wider estimate is "+rangeText(q)+". Buildup, access and measurements can change the price."+(q.guessed.length?" Check these estimates for a closer price — "+q.guessed.join(", ")+".":"");
  el("off").textContent=q.eligible&&state.firstJob?"First-job eligibility checked with your details":"";
  el("toYou").disabled=!q.jobs.length;
}
function flip(id,on=!state.on.includes(id)){
  if(id==="windows")windowStep=0;
  state.on=on?JOBS.map(j=>j.id).filter(k=>k===id||state.on.includes(k)):state.on.filter(k=>k!==id);
  const focus=document.activeElement?.closest?.(".job"),n=focus?[...el("jobs").querySelectorAll(".job")].indexOf(focus):-1;
  showHome();
  if(n>=0)el("jobs").querySelectorAll(".job input")[n]?.focus({preventScroll:true});
}
const setWindows=n=>{state.windows=Math.min(300,Math.max(1,Math.round(n)||1));el("windowCount").value=state.windows;showHome()};
el("less").onclick=()=>setWindows(+el("windowCount").value-1);el("more").onclick=()=>setWindows(+el("windowCount").value+1);
el("windowCount").onchange=e=>setWindows(+e.target.value);
const setStories=n=>{state.stories=n;workOut();showHome()};
el("stories").onchange=e=>setStories(+e.target.value);
el("tallChips").append(...["1","2","3 or more"].map((t,i)=>{const b=make("button",{type:"button",textContent:t});b.onclick=()=>setStories(i+1);return b}));
el("siding").append(...SIDINGS.map(s=>new Option(s,s)));el("siding").onchange=e=>{state.siding=e.target.value;totals()};
el("sqft").onchange=e=>{const n=Math.min(20000,Math.max(300,Math.round(+e.target.value)||state.facts.sqft));state.sqft=n;state.windows=undefined;workOut();showHome()};
el("drive").onchange=e=>{state.driveway=+e.target.value;showHome()};
el("sizeChips").append(...Object.entries(SIZES).map(([id,[label]])=>{
  const b=make("button",{type:"button",textContent:label});
  b.onclick=()=>{++run;stop?.abort();state.loading=state.slow=false;state.home=state.trace=null;state.size=id;state.windows=state.sqft=undefined;workOut();showHome()};
  return b;
}));
el("toYou").onclick=()=>show(asked?"price":"you");

// ---- 3. Who it's for ----
const form=el("you"),when=()=>form.elements.when.value;
const work=()=>({jobs:quote().jobs,address:state.place?[state.place.street,state.place.city].filter(Boolean).join(", ")||state.place.label:el("where").value.trim(),name:el("name").value});
function showYou(){
  el("whereBox").hidden=!!state.place;
  const {low,high}=typicalRange(quote());
  el("textInstead").hidden=!phoneFirst;
  el("textInstead").href=textLink(textToKyle({...work(),low,high}));
}
form.oninput=()=>{el("youProblem").textContent="";showYou()};
el("textInstead").onclick=()=>setTimeout(()=>show("price"),900);
const rangeForm=el("rangeForm");
rangeForm.onsubmit=async e=>{
  e.preventDefault();
  const q=quote(),fields=rangeForm.elements,status=el("rangeStatus"),button=rangeForm.querySelector("button");
  if(!q.jobs.length||button.disabled)return;
  if(!fields.first.value.trim()||!phoneOk(fields.mobile.value)){status.textContent="Check your name and mobile number.";return}
  const range=rangeText(typicalRange(q));
  const body={Name:fields.first.value.trim(),Phone:fields.mobile.value.trim(),"Selected Services":q.jobs.map(j=>j.service).join(", "),priceRequest:range};
  button.disabled=true;
  try{
    if(["localhost","127.0.0.1"].includes(location.hostname)&&location.port==="5174"){
      status.textContent="Preview only · "+range+". No text requested.";return;
    }
    const r=await fetch("/.netlify/functions/lead-intake",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(channel?{...body,via}:body),signal:AbortSignal.timeout(20000)});
    if(!r.ok||!(await r.json()).success)throw Error();
    track(3);
    status.textContent="Request received. Our team will text you the "+range+" range before discounts.";
    rangeForm.reset();
  }catch{status.textContent="We couldn’t confirm your request. Call 229-507-2689 to check."}
  finally{button.disabled=false}
};
const originalRequest=()=>{
 const q=quote();
 return {firstJob:!!state.firstJob&&q.eligible,season:q.offer.code,...leadPayload({name:el("name").value,phone:el("phone").value,address:state.place?.label||el("where").value,when:when()||"",note:el("note").value,estimate:{...q,total:q.base,applied:false},choices:{inside:state.inside,siding:state.siding,stories:state.stories||state.facts.stories}})};
};
let kyle=null;
const keeper=kept=>leadKeeper(async body=>{
  const key=identityKey();
  const r=await fetch("/.netlify/functions/lead-intake",{method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify(channel?{...body,via}:body)});
  if(r.status===409&&body.bookOffer){
    approved="";showPrice();
    throw Error("Offer needs review");
  }
  if(!r.ok)throw Error();
  const result=await r.json();
  if(!result.success)throw Error();
  if(key===identityKey()&&body.Phone===el("phone").value)approved=result.promotion===currentOffer().code?key:"";
  track(3);return result;
},kept);
// Once they have asked for it, Kyle always gets the quote that is on their screen, including changes made later.
async function tellKyle(){
  if(!asked||!state.facts||!quote().jobs.length)return;
  el("sendProblem").textContent="";
  const ok=await kyle.send(request());
  if(!ok)el("sendProblem").textContent=(kyle.kept().lead?"Your latest changes":"Your details")+" didn’t reach us. Tap the green button to text them instead.";
  remember();
  if(step==="price")showPrice();
}
form.noValidate=true;
form.onsubmit=async e=>{
  e.preventDefault();
  const name=el("name"),phone=el("phone"),bad=!name.value.trim()?[name,"Add your name."]:!phoneOk(phone.value)?[phone,"Check your mobile number. It needs 10 digits."]:null;
  if(bad){el("youProblem").textContent=bad[1];return bad[0].focus()}
  el("show").disabled=true;el("show").textContent="One moment";asked=true;
  // The price never waits long on the connection.
  await Promise.race([tellKyle(),pause(2500)]);
  el("show").disabled=false;el("show").textContent="Show my detailed estimate";
  show("price");
};

// ---- 4. The pre-qualified quote and a day ----
// Phones and Macs can open a text that is already written. Anything else gets it to copy.
const phoneFirst=/Android|iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent),days=openDays(new Date(new Date().toLocaleString("en-US",{timeZone:"America/New_York"})),21);
const availability="https://janelacrm.netlify.app/.netlify/functions/open-times";
let slotChoices=[],accepted="",sending=false;
function request(){
 const payload=originalRequest();
 if(accepted===JSON.stringify(payload))return {...payload,bookOffer:quote().applied?quote().offer.code:null,Notes:acceptedNote+"\n"+payload.Notes};
 return payload;
}
let acceptedNote="";
async function available(){
 const res=await fetch(availability,{cache:"no-store",signal:AbortSignal.timeout(6000)});
 if(!res.ok)throw Error();
 return res.json();
}
const label=d=>new Date(d.date+"T12:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
function drawDays(rows){
 slotChoices=rows.filter(d=>days.some(day=>day.long===label(d))).slice(0,6);
 el("days").replaceChildren(...slotChoices.map(d=>{
  const r=make("input",{type:"radio",name:"day",value:label(d)});
  r.onchange=booking;
  return make("label",{},r,label(d).split(",")[0].slice(0,3)+" "+Number(d.date.slice(-2)));
 }));
 el("dayBox").hidden=!slotChoices.length;
 if(!slotChoices.length)el("reserveStatus").textContent="No recent openings to show. Text us to arrange a time.";
}
available().then(drawDays).catch(()=>drawDays([]));
for(const r of el("part").querySelectorAll("input"))r.onchange=booking;
function booking(){
 const day=document.querySelector("[name=day]:checked")?.value,choice=slotChoices.find(d=>label(d)===day);
 const [am,pm]=el("part").querySelectorAll("input");
 am.disabled=!choice?.am;pm.disabled=!choice?.pm;
 if(choice&&!choice.am)pm.checked=true;
 if(choice&&!choice.pm)am.checked=true;
 const part=document.querySelector("[name=part]:checked").value,q=quote();
 el("reserve").hidden=!choice||!q.total||(state.firstJob&&q.eligible&&!kyle.has(request()));
 if(choice)el("reserveStatus").textContent="Subject to approval and on-site inspection. Times are Eastern.";
 el("reserve").onclick=async()=>{
  if(sending||!choice)return;
  sending=true;el("reserve").disabled=true;
  const payload=originalRequest();
  try{
   if(via==="hanger"&&state.place){
    const place=state.place
    await checkArea(place,()=>place!==state.place)
    if(place!==state.place||q.offer.code!==currentOffer().code){
     approved="";showPrice()
     el("reserveStatus").textContent="Your area’s offer changed. Please review your updated price before booking."
     return
    }
   }
   const fresh=await available();
   if(!fresh.some(d=>d.date===choice.date&&d[part==="morning"?"am":"pm"])||JSON.stringify(payload)!==JSON.stringify(originalRequest()))throw Error();
   const note="Booking request · "+choice.date+" "+part+" Eastern · "+money(q.total)+" pre-inspection estimate accepted, pending approval";
   if(q.offer.code!==currentOffer().code||q.applied!==quote().applied)throw Error();
   if(!await kyle.send({...payload,bookOffer:q.applied?q.offer.code:null,Notes:note+"\n"+payload.Notes}))throw Error();
   accepted=JSON.stringify(payload);acceptedNote=note;remember();
   el("reserveStatus").textContent="Request received for "+day+" "+part+". We’ll confirm by text. No need to send another message.";
  }catch{el("reserveStatus").textContent="Couldn’t confirm the request. Text us to check availability."}
  finally{sending=false;el("reserve").disabled=false}
 };
  const message=textToKyle({...work(),total:q.total,day:day&&day+" in the "+part}),b=el("book");
  el("part").hidden=!day;
  b.href=textLink(message);
  b.textContent=phoneFirst?day?`Text us for ${day.split(",")[0]} ${part}`:"Text us to set it up":"Copy my message";
  b.onclick=phoneFirst?null:async e=>{e.preventDefault();await navigator.clipboard?.writeText(message).catch(()=>{});b.textContent="Copied. Send it to 229-507-2689"};
}
function showPrice(){
  el("hangerFull").hidden=!state.full;
  if(!state.facts)return;
  const q=quote(),first=el("name").value.trim().split(/\s+/)[0];
  el("priceTitle").textContent=first?first+", here’s your detailed estimate":"Here’s your detailed estimate";
  el("total").textContent=money(q.total);
  el("totalNote").textContent=(q.applied?q.offer.label:state.firstJob&&q.eligible?"Regular price shown. First-job offer not confirmed.":"Before inspection.")+(asked&&kyle.has(request())?" We’ve received your estimate.":"");
  const row=(name,price,less)=>make("li",{className:less?"less":""},make("span",{textContent:name}),make("span",{textContent:price})),sum=q.jobs.reduce((n,j)=>n+j.price,0);
  el("lines").replaceChildren(...q.jobs.map(j=>row(j.name+(j.id==="windows"?(state.inside?", inside and out":", outside")+({some:", some French panes",all:", French panes"}[state.french]||"")+(j.upstairs?`, ${j.upstairs} upstairs`:""):j.id==="house"&&state.facts.stories>1?`, ${state.facts.stories} stories`:""),money(j.price))),...(sum<q.base?[row("Small job minimum",money(q.base-sum))]:[]),...(q.applied?[row(q.offer.name,q.discount?"-"+money(q.discount):"3 screens included",true)]:[]));
  document.querySelector("#price .total").before(el("drawing"));el("drawing").removeAttribute("hidden");clean();
  booking();
}
el("save").href=URL.createObjectURL(new Blob([["BEGIN:VCARD","VERSION:3.0","FN:Kyle, Janela Enterprise","N:;Kyle;;;","ORG:Janela Enterprise","TEL;TYPE=CELL:+1"+PHONE,"URL:https://janelaquickestimate.netlify.app/","END:VCARD",""].join("\r\n")],{type:"text/vcard;charset=utf-8"}));

// Coming from the QR page with details already given.
let arriving=false;
try{
  const d=JSON.parse(sessionStorage.getItem("exchangePrefill")||"null");sessionStorage.removeItem("exchangePrefill");
  if(d&&Date.now()-d.at<300000){
    arriving=true;
    el("name").value=d.name||"";el("phone").value=d.phone||"";
    if(d.address){address.value=d.address;if(startsLikeHouse(d.address))searchAddresses(d.address).catch(()=>[]).then(rows=>{if(step==="find")pick(rows[0]||{label:d.address})})}
  }
}catch{}

// Only reviews customers really sent in.
readReviews().then(rows=>{
  window.janelaPublicReviews=rows;dispatchEvent(new CustomEvent("public-feedback",{detail:rows}));
  if(rows.length){
    const avg=rows.reduce((sum,r)=>sum+r.rating,0)/rows.length;
    el("rating").textContent=(avg<5?Math.min(4.9,avg):5).toFixed(1)+" out of 5 · "+rows.length+(rows.length===1?" review":" reviews");
  }
  quotes(rows.map(review=>({review})));
}).catch(()=>{});
function quotes(list){
  const pages=[];
  for(let i=0;i<list.length;i+=3){
    // Keep the last page full even when the total isn't a multiple of three.
    const start=Math.min(i,Math.max(0,list.length-3));
    const page=make("div",{className:"review-page"});
    page.dataset.start=start;
    for(const {review:r,label} of list.slice(start,start+3)){
      const stars=make("b",{textContent:"★".repeat(r.rating)});stars.setAttribute("role","img");stars.setAttribute("aria-label",r.rating+" out of 5 stars");
      page.append(make("blockquote",{},stars,r.text,make("cite",{textContent:r.name+(label&&label!=="Janela customer"?" · "+label:"")})));
    }
    pages.push(page);
  }
  el("quotes").replaceChildren(...pages);
  el("said").hidden=!list.length;
  const track=el("quotes");
  track.scrollLeft=0;
  track.onscroll=null;
  if(!pages.length)return;
  const position=()=>Math.round(track.scrollLeft/track.clientWidth)||0;
  const move=step=>{
    const index=(position()+step+pages.length)%pages.length;
    track.scrollTo({left:index*track.clientWidth,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  };
  el("prevReview").onclick=()=>move(-1);
  el("nextReview").onclick=()=>move(1);
  track.onkeydown=e=>{
    if(["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();move(e.key==="ArrowRight"?1:-1)}
  };
  el("reviewPosition").parentElement.hidden=pages.length<2;
  track.onscroll=()=>{
    const page=pages[position()];
    if(!page)return;
    const first=Number(page.dataset.start)+1;
    el("reviewPosition").textContent=first+"–"+(first+page.childElementCount-1)+" of "+list.length;
  };
  track.onscroll();
}
// Once the address is known, reviews from the closest neighbors go first.
async function closest(){
  const rows=(window.janelaPublicReviews||[]).map(r=>r.serviceZip?r:{...r,serviceZip:window.janelaReviewAreas?.get(r.id)}),zip=state.place?.zip;
  if(!zip||!rows.some(r=>r.serviceZip))return;
  const [{recommendations},centers]=await Promise.all([import("./nearby.mjs"),fetch("/zip-centers.json").then(r=>r.json())]);
  const nearby=recommendations(rows,zip,centers);
  quotes([...nearby,...rows.filter(r=>!nearby.some(n=>n.review.id===r.id)).map(review=>({review}))]);
}
for(const e of ["quote-ready","review-areas"])addEventListener(e,()=>closest().catch(()=>{}));

// ---- Coming back to the same quote after a reload or a look at another page ----
function remember(){
  const part=document.querySelector("[name=part]:checked")?.value,day=document.querySelector("[name=day]:checked")?.value;
  keepProgress(tab,{channel,step,state,asked,approved,kyle:kyle.kept(),day,part,form:{name:el("name").value,phone:el("phone").value,where:el("where").value,note:el("note").value,when:when()}});
}
let currentSeason=offerFor().code;
async function refreshArea(){
 if(document.hidden||via!=="hanger"||!state.place||!state.facts||sending||accepted||step==="find")return
 const previous=currentOffer().code,place=state.place
 await checkArea(place,()=>place!==state.place)
 if(place!==state.place||sending||accepted)return
 if(previous!==currentOffer().code){
  approved=""
  if(step==="price")el("sendProblem").textContent="Availability changed. Review your estimate before requesting a visit."
 }
 if(step==="home")totals()
 if(step==="price")showPrice()
 remember()
}
document.addEventListener("visibilitychange",refreshArea)
window.addEventListener("pageshow",refreshArea)
function checkSeason(){
 if(currentSeason===offerFor().code)return;
 currentSeason=offerFor().code;approved="";accepted="";state.firstJob=false;
 displayOffer(offerFor());
 if(step==="home"&&state.facts)totals();
 if(step==="price"){showPrice();el("sendProblem").textContent="The seasonal offer changed. Review the new terms before booking."}
}
window.addEventListener("pageshow",checkSeason);
document.addEventListener("visibilitychange",checkSeason);
setInterval(checkSeason,30000);
const savedProgress=arriving?null:readProgress(tab);
const last=savedProgress?.channel===channel?savedProgress:null;
kyle=keeper(last?.kyle);
if(last){
  state={...fresh(),...last.state,loading:false,slow:false};asked=last.asked;approved=last.approved||"";
  for(const id of ["name","phone","where","note"])el(id).value=last.form[id]||"";
  if(last.form.when)form.elements.when.value=last.form.when;
  for(const [name,value] of [["day",last.day],["part",last.part]])for(const r of document.getElementsByName(name))if(r.value===value)r.checked=true;
  address.value=state.place?.label||"";
  const back=STEPS.includes(history.state?.step)?history.state.step:last.step;
  history.replaceState({step:back},"");
  show(back,{record:false,jump:false});
  if(state.home&&!state.measured){const mine=++run;stop=new AbortController();measure(state.home,{signal:stop.signal,old:()=>mine!==run}).catch(()=>{})}
  else if(state.home)dispatchEvent(new CustomEvent("quote-ready",{detail:{zip:state.place?.zip||""}}));
}else history.replaceState({step:"find"},"");
addEventListener("pagehide",remember);
document.addEventListener("visibilitychange",()=>{if(document.hidden)remember()});

// Each service can show one comparison image or a before/after pair.
const examples=[
 ["House wash","Look just below the vent. The dark streaks on the left are gone on the right after a gentle soft wash.",[["/house-wash.png","Comparison of the same siding before washing on the left and after washing on the right."]]],
 ["Window cleaning","Notice how much clearer the leaves look through the clean window on the right.",[["/windows.png","Two adjacent windows with hazy glass on the left and a clearer view on the right."]]],
 ["Driveway cleaning","Follow the line down this walkway. We’ve cleaned the concrete on the right, while the darker strip on the left still shows the buildup. We use the same process on driveways and patios.",[["/driveway.jpg","Concrete walkway midway through cleaning, with dark buildup on the left and freshly cleaned concrete on the right."]]],
 ["Gutter cleaning","Clearing leaves and pine straw lets rainwater reach the open downspout.",[["/gutter-example.png","A partially cleared gutter with leaves at one end and an open drain at the other."]]]
];
const viewer=el("serviceView");
document.querySelectorAll(".service-strip button").forEach((button,i)=>{
 button.setAttribute("aria-haspopup","dialog");
 button.onclick=()=>{
  const [title,description,photos]=examples[i];
  el("serviceTitle").textContent=title;
  viewer.querySelector("p").textContent=description;
  el("servicePhotos").replaceChildren(...photos.map(([src,alt])=>make("img",{src,alt,decoding:"async"})));
  serviceOrigin=button;
  viewer.showModal();
  viewer.querySelector(".service-face").scrollTop=0;
  flipService(false);
 };
});
let serviceOrigin,serviceMotion,closingService=false;
function flipService(closing){
 serviceMotion?.cancel();
 const finish=()=>{
  if(closing)viewer.close();
  closingService=false;
 };
 if(!viewer.animate||matchMedia("(prefers-reduced-motion: reduce)").matches)return finish();
 const a=serviceOrigin.getBoundingClientRect(),b=viewer.getBoundingClientRect();
 const x=a.left+a.width/2-b.left-b.width/2,y=a.top+a.height/2-b.top-b.height/2;
 const turn=x<0?-1:1;
 const frames=[
  {opacity:0,transform:`translate(${x}px,${y}px) perspective(950px) rotateY(${turn*87}deg) rotateZ(${turn*8}deg) scale(${a.width/b.width},${a.height/b.height})`},
  {opacity:1,transform:`translate(0px,0px) perspective(950px) rotateY(${-turn*3}deg) rotateZ(0deg) scale(1.015)`,offset:.8},
  {opacity:1,transform:"none"}
 ];
 serviceMotion=viewer.animate(frames,{duration:closing?185:320,direction:closing?"reverse":"normal",easing:"cubic-bezier(.22,.65,.35,1)"});
 serviceMotion.onfinish=finish;
}
function dismissService(event){
 event.preventDefault();
 if(closingService)return;
 closingService=true;
 flipService(true);
}
viewer.addEventListener("cancel",dismissService);
el("serviceClose").onclick=dismissService;
viewer.addEventListener("click",e=>{if(e.target===viewer)dismissService(e)});

// One staggered ripple per scroll gesture. Never loop while idle.
const strip=document.querySelector(".service-strip");
const ripple=matchMedia("(pointer: coarse) and (prefers-reduced-motion: no-preference)");
let lastRipple=-Infinity;
addEventListener("scroll",()=>{
 if(!ripple.matches||viewer.open||performance.now()-lastRipple<950)return;
 const {top,bottom}=strip.getBoundingClientRect();
 if(top>innerHeight-50||bottom<50)return;
 lastRipple=performance.now();
 strip.querySelectorAll("span").forEach((tile,i)=>tile.animate(
  ["translateY(0)","translateY(-3px)","translateY(1px)","translateY(0)"].map(transform=>({transform})),
  {duration:480,delay:i*65,easing:"ease-in-out"}
 ));
},{passive:true});
