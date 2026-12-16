const states="AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|");
function stateCode(value="") {
  const s=value.trim();
  return states.find(row=>row.slice(3).toLowerCase()===s.toLowerCase())?.slice(0,2) || (s.length===2?s.toUpperCase():s);
}
const split=value=>value.split(/(?<!\\);/).map(s=>s.replace(/\\([nN,;\\])/g,(_,c)=>/[nN]/.test(c)?"\n":c).trim());
export function readCard(text) {
  const lines=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").replace(/\n[ \t]/g,"").split("\n");
  if(lines.filter(l=>/^BEGIN:VCARD$/i.test(l)).length!==1 || !lines.some(l=>/^END:VCARD$/i.test(l)))
    throw Error("Choose a .vcf file containing one contact.");
  const card={tel:[],email:[],address:[]};
  let formatted="",person="";
  for(const line of lines){
    const colon=line.indexOf(":");
    if(colon<1) continue;
    const header=line.slice(0,colon).toUpperCase();
    const key=header.split(";")[0].split(".").pop();
    if(!["FN","N","ORG","NOTE","TEL","EMAIL","ADR"].includes(key)) continue;
    if(header.includes("QUOTED-PRINTABLE")) throw Error("Export this contact as a UTF-8 vCard and try again.");
    const values=split(line.slice(colon+1));
    const value=values.join(";");
    if(!value) continue;
    const add=(list,item)=>/\bPREF\b/.test(header)?list.unshift(item):list.push(item);
    if(key==="FN") formatted=value;
    if(key==="N") person=[values[3],values[1],values[2],values[0],values[4]].filter(Boolean).join(" ");
    if(key==="ORG") card.company=values[0];
    if(key==="NOTE") card.note=value;
    if(key==="TEL"&&!/\bFAX\b/.test(header)) add(card.tel,value.replace(/^tel:/i,""));
    if(key==="EMAIL") add(card.email,value.replace(/^mailto:/i,""));
    if(key==="ADR") {
      const [box,unit,street,city,region,postalCode]=values;
      add(card.address,{addressLine:[street,unit,box].filter(Boolean),city,region,postalCode});
    }
  }
  card.name=[person||formatted];
  return card;
}

export function contactFields(card,selection={}) {
  const address=card.address?.[selection.address||0]||{};
  const company=(card.company||address.organization||"").trim();
  const person=(card.name?.[0]||address.recipient||"").trim();
  const phone=(card.tel?.[selection.tel||0]||"").trim();
  const email=(card.email?.[selection.email||0]||"").trim();
  if(!company&&!person&&!phone&&!email) throw Error("This card has no name, phone or email. Share those fields and try again.");
  return {name:company||person,phone,email,
    contactPerson:company&&company!==person?person:"",
    street:(address.addressLine||[]).join(", ").replace(/\r?\n/g,", "),
    city:address.city||"",state:stateCode(address.region),zip:address.postalCode||"",
    dataNotes:card.note||"",business:!!company};
}
