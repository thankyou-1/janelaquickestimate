import {readCard,contactFields} from "./card-fields.mjs";
const el=id=>document.getElementById(id);
const form=el("exchange"),code=new URLSearchParams(location.search).get("c")||"main",id=crypto.randomUUID();
const endpoint="https://janelacrm.netlify.app/.netlify/functions/connect";
async function post(action,data={}){
 const r=await fetch(endpoint,{method:"POST",body:JSON.stringify({...data,action,code,id}),credentials:"omit",signal:AbortSignal.timeout?.(15000)});
 const v=await r.json();
 if(!r.ok)throw Error(v.error||"Please try again.");
 return v;
}
const escapeCard=s=>String(s||"").replace(/[\\,;]/g,m=>"\\"+m).replace(/[\r\n]+/g," ");
function show(profile){
 const {person,business,phone,email}=profile;
 const first=person.split(" ")[0];
 el("brand").textContent=business;
 el("person").textContent=person+" · "+phone;
 el("send").textContent="Save "+first+" to Contacts & connect";
 el("save").textContent="Save "+first+" to Contacts";
 const v=["BEGIN:VCARD","VERSION:3.0","FN:"+escapeCard(person),"N:"+escapeCard(person.split(" ").slice(1).join(" "))+";"+escapeCard(first)+";;;",
   "ORG:"+escapeCard(business),"TEL;TYPE=CELL:"+escapeCard(phone),email&&"EMAIL:"+escapeCard(email),
   "URL:https://janelaquickestimate.netlify.app/","END:VCARD",""].filter(x=>x!==false).join("\r\n");
 el("save").href=URL.createObjectURL(new Blob([v],{type:"text/vcard;charset=utf-8"}));
 el("loading").hidden=true;form.hidden=false;el("card").hidden=false;el("save").hidden=true;
}
function fill(card){
 const v=contactFields(card);
 for(const [k,value] of Object.entries({...v,name:v.contactPerson||v.name,company:v.business?v.name:""})){
   if(value&&form.elements.namedItem(k))form.elements.namedItem(k).value=value;
 }
 el("address").open=true;
 el("cardStatus").textContent="Check the details below. Only the displayed fields will be shared.";
}
el("upload").onclick=()=>el("file").click();
el("file").onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{
   if(f.size>5000000)throw Error("Choose a smaller card or enter your information below.");
   fill(readCard(await f.text()));
 }catch(err){el("cardStatus").textContent=err.message}
 e.target.value="";
};
if(navigator.contacts?.select){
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
   await post("submit",{...fields,services:data.getAll("services"),consent:fields.consent==="on"});
   form.hidden=true;el("success").hidden=false;
   el("thanks").textContent="Thanks, "+fields.name.trim().split(" ")[0]+"! I’ll be in touch. If the contact card didn’t open, tap below to save my number.";
   el("save").hidden=false;el("save").classList.add("primary");
   el("estimate").onclick=()=>{try{sessionStorage.setItem("exchangePrefill",JSON.stringify({name:fields.name,phone:fields.phone,address:[fields.street,fields.city,fields.state,fields.zip].filter(Boolean).join(", "),at:Date.now()}))}catch{}};
   window.scrollTo(0,0);
   el("save").click();
 }catch(err){el("error").textContent=err.message+" Your details have not been confirmed. Please retry.";el("send").disabled=false}
};
post("view").then(v=>show(v.profile)).catch(e=>{el("loading").hidden=true;el("error").textContent=e.message});

const reminder=el("reminder");
let destination,allowOnce=false;
for(const link of document.querySelectorAll('#card a, #onlySave, footer a[href="/"]')){
 link.addEventListener("click",event=>{
   if(allowOnce||form.hidden)return;
   event.preventDefault();
   destination=link.id==="onlySave"?el("save"):link;
   reminder.showModal();
 });
}
el("back").onclick=()=>{
 reminder.close();
 (form.querySelector(":invalid")||el("send")).focus();
};
el("skip").onclick=()=>{
 reminder.close();
 allowOnce=true;
 try{destination.click()}finally{allowOnce=false}
};
form.addEventListener("invalid",()=>{
 el("missing").textContent=!form.elements.namedItem("name").value.trim()||!form.elements.namedItem("phone").value.trim()
  ?"Please leave your name and phone number so I can reach you. You can still save my card below without sharing anything."
  :"Please check the highlighted field and confirm it’s okay to contact you.";
},true);
form.oninput=()=>{el("missing").textContent=""};
