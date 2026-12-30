import {readCard,contactFields} from "./card-fields.mjs";
import {textLink,textMessage,wording} from "./connect-steps.mjs";
const el=id=>document.getElementById(id);
const form=el("exchange"),code=new URLSearchParams(location.search).get("c")||"main",id=crypto.randomUUID();
const door=new URLSearchParams(location.hash.slice(1)).get("door");
if(door!==null){
 form.querySelectorAll("details,#pick,#toggleCompany,#companyFields,input[name=email],input[name=street],textarea").forEach(node=>{
   const box=node.closest("fieldset")||node.closest("label")||node;
   box.hidden=true;
   box.style.display="none";
   box.querySelectorAll("input,textarea").forEach(field=>field.disabled=true);
 });
 form.querySelector("p").textContent="We’ll link your request to the home we’re visiting. You can save our contact next.";
 el("noShare").textContent="Just save your contact";
}
const endpoint="https://janelacrm.netlify.app/.netlify/functions/connect";
async function post(action,data={}){
 const r=await fetch(endpoint,{method:"POST",body:JSON.stringify({...data,action,code,id,...(door!==null?{door}:{})}),credentials:"omit",signal:AbortSignal.timeout?.(15000)});
 const v=await r.json();
 if(!r.ok)throw Error(v.error||"Please try again.");
 return v;
}
const escapeCard=s=>String(s||"").replace(/[\\,;]/g,m=>"\\"+m).replace(/[\r\n]+/g," ");
let profile,how="skipped",moved=false;
// One step on screen at a time.
function step(id){
 for(const s of ["exchange","text","keep"])el(s).hidden=s!==id;
 el("error").textContent="";
 if(id==="text"){
  const message=textMessage(profile,{name:form.elements.name.value,services:new FormData(form).getAll("services")});
  el("message").textContent=message;el("sendText").href=textLink(profile.phone,message);
 }
 if(id==="keep"){
  const {title,note}=wording(how,profile,form.elements.name.value);
  el("keepTitle").textContent=title;el("keepNote").textContent=note;el("share").hidden=how==="shared";
 }
 window.scrollTo(0,0);
 if(moved)el(id).querySelector("h1").focus({preventScroll:true});
 moved=true;
}
function show(details){
 profile=details;
 const {person,business,phone,email}=profile;
 const first=person.split(" ")[0];
 el("brand").textContent=business;
 el("person").textContent=person+" · "+phone;
 el("send").textContent="Share my info with "+first;
 el("sendText").textContent="Text "+first;
 el("save").textContent="Save "+first+" to Contacts";
 const v=["BEGIN:VCARD","VERSION:3.0","FN:"+escapeCard(person),"N:"+escapeCard(person.split(" ").slice(1).join(" "))+";"+escapeCard(first)+";;;",
   "ORG:"+escapeCard(business),"TEL;TYPE=CELL:"+escapeCard(phone),email&&"EMAIL:"+escapeCard(email),
   "URL:https://janelaquickestimate.netlify.app/","END:VCARD",""].filter(x=>x!==false).join("\r\n");
 el("save").href=URL.createObjectURL(new Blob([v],{type:"text/vcard;charset=utf-8"}));
 el("loading").hidden=true;step("exchange");
}
function fill(card){
 const v=contactFields(card);
 for(const [k,value] of Object.entries({...v,name:v.contactPerson||v.name,company:v.business?v.name:""})){
   if(value&&form.elements.namedItem(k))form.elements.namedItem(k).value=value;
 }
 if(v.business)setCompany(true);
 el("cardStatus").textContent="Check the details below. Only the displayed fields will be shared.";
}
function setCompany(open){
 const group=el("companyFields"),button=el("toggleCompany");
 group.hidden=group.disabled=!open;
 form.elements.company.required=open;
 button.setAttribute("aria-expanded",String(open));
 button.textContent=open?"Remove company":"Add company";
}
el("toggleCompany").onclick=()=>{
 const open=el("companyFields").hidden;
 setCompany(open);
 if(open)form.elements.company.focus();
};
el("upload").onclick=()=>el("file").click();
el("file").onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
   if(f.size>5000000)throw Error("Choose a smaller card or enter your information below.");
   fill(readCard(await f.text()));
 }catch(err){el("cardStatus").textContent=err.message}
 e.target.value="";
};
if(door===null&&navigator.contacts?.select){
 el("pick").hidden=false;
 el("pick").onclick=async()=>{
   try{
     const supported=await navigator.contacts.getProperties();
     const [c]=await navigator.contacts.select(["name","tel","email","address"].filter(v=>supported.includes(v)),{multiple:false});
     if(c)fill(c);
   }catch{el("cardStatus").textContent="Use autofill or choose a .vcf file."}
 };
}
for(const s of ["Window cleaning","House softwash","Gutter cleaning","Surface cleaning","Roof cleaning","Other","Just looking for information"]){
 const label=document.createElement("label"),box=document.createElement("input");
 box.type="checkbox";box.name="services";box.value=s;label.className="check";label.append(box,s);el("services").append(label);
}
form.onsubmit=async e=>{
 e.preventDefault();
 if(el("send").disabled)return;
 el("send").disabled=true;el("error").textContent="";
 const data=new FormData(form),fields=Object.fromEntries(data);
 try{
   await post("submit",{...fields,marketing:fields.marketing==="on",choiceText:el("offerCopy").dataset.copy,services:data.getAll("services"),consent:fields.consent==="on"});
   how="shared";step("keep");
   el("estimate").onclick=()=>{try{sessionStorage.setItem("exchangePrefill",JSON.stringify({name:fields.name,phone:fields.phone,address:[fields.street,fields.city,fields.state,fields.zip].filter(Boolean).join(", "),at:Date.now()}))}catch{}};
   el("save").click();
 }catch(err){el("error").textContent=err.message+" Your details may not have been sent. Please try again.";el("send").disabled=false}
};
// A submission gets its own ID. Only a stable browser key counts toward opens.
const preview=location.hash==="#owner-preview";
function visitorKey(){
 try{
   if(preview){localStorage.setItem("janela:ownerPreview","1");return}
   if(localStorage.getItem("janela:ownerPreview"))return;
   const key="janela:visit:"+code;
   const value=localStorage.getItem(key)||crypto.randomUUID();
   localStorage.setItem(key,value);
   return value;
 }catch{return undefined}
}
if(preview){
 el("send").disabled=true;
 form.onsubmit=e=>e.preventDefault();
 const banner=document.createElement("p");
 banner.textContent="Preview only · Opens in this browser are excluded from reports.";
 form.prepend(banner);
}
post("view",{visitor:visitorKey()}).then(v=>{if(door!==null&&!v.door)throw Error("Ask for a fresh door code.");if(v.offerChoice?.text){
  const copy=el("offerCopy"),detail=document.createElement("small");
  const [title,...details]=v.offerChoice.text.split(". ");
  copy.dataset.copy=v.offerChoice.text;
  copy.textContent=title;
  detail.style.display="block";detail.style.fontSize="14px";
  detail.textContent=details.join(". ");
  copy.append(detail);
  form.elements.marketing.checked=false;
  el("offerChoice").hidden=false;
 }
 show(v.profile)}).catch(e=>{el("loading").hidden=true;el("error").textContent=e.message});

el("noShare").onclick=()=>step(door!==null?"keep":"text");
// Waits a moment so the phone can open Messages before this page moves on.
el("sendText").onclick=()=>{how="texted";setTimeout(()=>step("keep"),900)};
el("noText").onclick=()=>{how="skipped";step("keep")};
el("share").onclick=()=>{how="skipped";step("exchange")};
form.addEventListener("invalid",()=>{
 el("missing").textContent=!form.elements.namedItem("name").value.trim()||!form.elements.namedItem("phone").value.trim()
  ?"Add your name and phone number so I can reach you, or tap No thanks."
  :"Please check the highlighted field and confirm it’s okay to contact you.";
},true);
form.oninput=e=>{if(e.target.name==="phone")form.elements.marketing.checked=false;el("missing").textContent=""};
