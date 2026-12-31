import {offerFor,qualifies} from './offers.mjs';
// Turns the size of a home into a price range, a full price, the text to Kyle and the lead for the CRM.
const WINDOW=6,FRENCH=10,UPSTAIRS=5,INSIDE_TOO=1.85,MINIMUM=150,HOUSE_MINIMUM=150,MISCOUNT=.15;
const HOUSE={
  "Vinyl":[.12,.15,.18],"Painted Vinyl":[.15,.18,.22],"Stucco":[.18,.22,.25],"Painted Stucco":[.20,.24,.28],
  "Brick":[.10,.12,.25],"Painted Brick":[.22,.26,.30],"Stone Veneer":[.20,.25,.30],"Wood":[.20,.28,.35]
};
const CONCRETE=[.12,.14,.16],SHINGLES=[.15,.20,.25],PITCH=1.15,STORIES={1:1,2:1.25,3:1.5};
export const SIDINGS=Object.keys(HOUSE);

export const JOBS=[
  {id:"windows",name:"Windows",service:"Window Cleaning",unit:"windows"},
  {id:"house",name:"House wash",service:"House Softwash",unit:"sq ft"},
  {id:"driveway",name:"Driveway",service:"Surface Cleaning",unit:"sq ft"},
  {id:"patio",name:"Patio",service:"Surface Cleaning",unit:"sq ft"},
  {id:"walks",name:"Walkways",service:"Surface Cleaning",unit:"sq ft"},
  {id:"roof",name:"Roof",service:"Roof Cleaning",unit:"sq ft"}
];

// How many windows are French panes: [fewest, usual, most]. "Some" is nobody's count, so it is half, give or take.
const PANES={some:[.25,.5,.75],all:[1,1,1]},panes=(count,french)=>(PANES[french]||[0,0,0]).map(share=>Math.round(count*share));
const upstairs=(count,stories)=>Math.round(count*(stories-1)/stories)||0;
// [lowest, usual, highest] for one job.
function prices(id,size,{inside,french,siding="Vinyl",stories=1}){
  if(id==="windows")return [1-MISCOUNT,1,1+MISCOUNT].map((k,i)=>k*((size*WINDOW+panes(size,french)[i]*(FRENCH-WINDOW))*(inside?INSIDE_TOO:1)+upstairs(size,stories)*UPSTAIRS));
  if(id==="house")return HOUSE[siding].map(r=>Math.max(HOUSE_MINIMUM,size*r*(STORIES[stories]||1)));
  if(id==="roof")return SHINGLES.map(r=>size*r*PITCH);
  return CONCRETE.map(r=>size*r);
}
export function estimate(facts,{on=[],windows,stories,driveway,...how}={}){
  const guesses=facts.guessed||[],tall=stories||facts.stories;
  const sized=(id,f)=>({...f,windows:windows??f.windows,driveway:driveway||f.driveway,house:f.sqft,roof:f.footprint})[id]||0;
  // Until someone says how many stories, the range covers a one story home and a taller one.
  const open=!stories&&guesses.includes("stories")?[1,Math.max(2,tall)].map(n=>withStories(facts,n)):[];
  const offered=JOBS.map(j=>{
    const sure=sized(j.id,facts),size=sure||(j.id==="driveway"&&Math.min(1200,facts.offer?.driveway||0))||0;
    const [low,usual,high]=prices(j.id,size,{...how,stories:tall}),also=sure?open.map(f=>prices(j.id,sized(j.id,f),{...how,stories:f.stories})):[];
    return {...j,size,low:Math.min(low,...also.map(p=>p[0])),high:Math.max(high,...also.map(p=>p[2])),price:Math.round(usual),on:on.includes(j.id),
      guess:!sure||guesses.includes(j.id)&&!(j.id==="windows"&&windows),...(j.id==="windows"?{upstairs:upstairs(size,tall),french:panes(size,how.french)[1]}:{})};
  }).filter(j=>j.size>0||j.id==="windows");
  const jobs=offered.filter(j=>j.on),sum=k=>jobs.reduce((n,j)=>n+j[k],0),floor=jobs.length?MINIMUM:0;
  const base=Math.max(floor,sum("price"));
  const walls=jobs.some(j=>j.id==="windows"||j.id==="house"),guessed=[walls&&(guesses.includes("sqft")||guesses.includes("house"))&&"home size",walls&&!stories&&guesses.includes("stories")&&"stories",
    ...["windows","driveway"].map(id=>jobs.find(j=>j.id===id)?.guess&&(id==="windows"?"window count":id)),jobs.some(j=>j.id==="windows")&&({some:"French pane count",none:"",all:""}[how.french]??"window type")].filter(Boolean);
  const offer=how.territoryOffer||offerFor(),eligible=qualifies(base,jobs.some(j=>j.id==="windows"),offer);
  const applied=eligible&&how.firstJob===true&&how.verified===true,discount=applied?offer.amount:0;
  return {offered,jobs,guessed,base,offer,eligible,applied,discount,total:base-discount,
    low:Math.max(floor,Math.floor(sum("low")/10)*10),high:Math.max(floor,Math.ceil(sum("high")/10)*10)};
}

// A usual home of each size, for when the map can't see the house or the address stays private.
export const SIZES={small:["Under 1,500 sq ft",1200],medium:["1,500 to 2,500",2000],large:["2,500 to 3,500",3000],huge:["Over 3,500",4200]};
export function sizeFacts(size,sqft=SIZES[size][1]){
  return {sqft,stories:1,windows:Math.round(sqft/110),footprint:Math.round(sqft*1.3),driveway:0,patio:0,walks:0,offer:{driveway:600},guessed:["stories","windows","house","roof"]};
}

// The same home with the number of stories known. A size or a roof that was only guessed follows it.
export function withStories(facts,stories){
  if(!stories)return facts;
  const has=id=>facts.guessed.includes(id),sqft=has("sqft")?Math.round(facts.footprint*.75*stories):facts.sqft;
  return {...facts,stories,sqft,windows:Math.round(sqft/110),footprint:has("roof")?Math.round(sqft*1.3/stories):facts.footprint,guessed:facts.guessed.filter(g=>g!=="stories")};
}
export const sizeOf=sqft=>sqft<1500?"small":sqft<2500?"medium":sqft<3500?"large":"huge";

export const money=n=>"$"+Math.round(n).toLocaleString("en-US");
export const rangeText=({low,high})=>low===high?money(low):money(low)+" to "+money(high);
const list=words=>words.length>1?words.slice(0,-1).join(", ")+" and "+words.at(-1):words[0]||"";
export function textToKyle({name,address,jobs=[],total,low,high,day}){
  const cost=total!==undefined?money(total):low!==undefined?rangeText({low,high}):"",work=list(jobs.map(j=>j.name.toLowerCase()));
  const what=[work,cost&&"about "+cost].filter(Boolean).join(", ");
  const did=address?"just priced "+address+" on your site":"just looked up a price on your site";
  return `Hi Kyle, ${name?.trim()?"this is "+name.trim()+". I":"I"} ${did}${what?": "+what:""}. ${day?"Could you do "+day+"?":"Can you help me with that?"}`;
}
// The ?& pair is what lets the same link fill in the message on both iPhone and Android.
export const PHONE="2295072689";
export const textLink=message=>"sms:+1"+PHONE+"?&body="+encodeURIComponent(message);

export function leadPayload({name="",phone="",address="",when="",note="",estimate:e,choices={}}){
  const has=id=>e.jobs.find(j=>j.id===id),size=id=>String(has(id)?.size||""),yes=v=>v?"Yes":"No";
  const flat=["driveway","patio","walks"].reduce((n,id)=>n+(has(id)?.size||0),0),dollars=n=>"$"+n.toFixed(2);
  return {
    Name:name.trim(),Phone:phone.trim(),Address:address.trim(),Timeline:when,
    Notes:[note.trim(),e.jobs.length?"Website prices: "+e.jobs.map(j=>j.name+" "+money(j.price)+(j.french?` (${j.french} French ${j.french===1?"pane":"panes"})`:"")).join(", ")+(e.guessed.length?". Guessed: "+e.guessed.join(", "):""):""].filter(Boolean).join("\n"),
    "Selected Services":[...new Set(e.jobs.map(j=>j.service))].join(", "),
    "Estimated Price":e.jobs.length?dollars(e.total):"","Base Estimate Before Discount":e.jobs.length?dollars(e.base):"",
    "Discount Code":e.applied?e.offer.code:"","Services Requiring In Person Quote":e.jobs.length?"":"Asked for a price by phone",
    "Window Cleaning Type":has("windows")?"maintenance":"","Standard Windows":String(has("windows")?.size-has("windows")?.french||""),"French Pane Windows":String(has("windows")?.french||""),"Ladder Work Windows Count":String(has("windows")?.upstairs||""),"Interior and Exterior":yes(has("windows")&&choices.inside),
    "House Square Footage":size("house"),"House Stories":has("house")?String(choices.stories||1):"","House Surface Type":has("house")?choices.siding||"Vinyl":"","House Condition":has("house")?"medium":"",
    "Surface Square Footage":String(flat||""),"Surface Type":flat?"concrete":"","Surface Condition":flat?"medium":"",
    "Roof Square Footage":size("roof"),"Roof Type":has("roof")?"asphalt":"","Roof Condition":has("roof")?"medium":"","Roof Pitch":has("roof")?"medium":""
  };
}

const CLOSED=["12-25"];
export function openDays(from=new Date(),count=6){
  const days=[];
  for(let i=1;days.length<count;i++){
    const d=new Date(from.getFullYear(),from.getMonth(),from.getDate()+i,12);
    if(d.getDay()===0||CLOSED.includes((d.getMonth()+1)+"-"+d.getDate()))continue;
    const say=o=>d.toLocaleDateString("en-US",o);
    days.push({short:say({weekday:"short"})+" "+d.getDate(),long:say({weekday:"long",month:"long",day:"numeric"})});
  }
  return days;
}
export const phoneOk=text=>/^1?[2-9]\d{2}[2-9]\d{6}$/.test(String(text||"").replace(/\D/g,""));
const TOWNS=[[30.8327,-83.2785],[30.8366,-83.9788],[30.9913,-83.3729],[30.7849,-83.5599]];
export const milesAway=({lat,lng})=>Math.min(...TOWNS.map(([a,b])=>Math.hypot((lat-a)*69,(lng-b)*69*Math.cos(a*Math.PI/180))));

// Planning band for the selected scope. Keep the full scenario range and quote intact.
export function typicalRange({base,low,high}){
  const margin=Math.round(base/100)*10;
  return {low:Math.max(low,base-margin),high:Math.min(high,base+margin)};
}
