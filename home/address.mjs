// Finds any US address while it is being typed. Same search as the CRM (janela-crm/src/addressSearch.mjs).
// Only the typed address is ever sent.
const nation="https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/";
const points="https://services6.arcgis.com/Do88DoK2xjTUCXd1/arcgis/rest/services/USA_NAD_Addresses/FeatureServer/0/query?";
// The county lists know the exact spot of homes the nationwide search only places along the street.
const counties=[
  {bounds:[-83.50,30.60,-83.00,31.05],url:"https://services3.arcgis.com/fYt1jp3hqamxgSvI/ArcGIS/rest/services/Address_Public/FeatureServer/5/query?",fields:"HOUSE_NUM,ADD_ST",where:n=>`HOUSE_NUM='${n}'`,street:a=>a.ADD_ST},
  {bounds:[-84.14,30.64,-83.72,31.10],url:"https://www.thomascountymaps.org/arcgis/rest/services/parcels_addresses/MapServer/0/query?",fields:"ADDR1",where:n=>`ADDR1 LIKE '${n} %'`,street:a=>a.ADDR1}
];
const VALDOSTA="-83.28,30.84";
const quiet={credentials:"omit",referrerPolicy:"no-referrer"};
const wait=(signal,ms)=>signal&&AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(ms)]):signal||AbortSignal.timeout(ms);

export function addressParts(label){
  const list=String(label||"").split(",").map(s=>s.trim()).filter(s=>s&&!/^(usa|united states)$/i.test(s));
  const zip=list.at(-1)?.match(/(?:^|\s)(\d{5})(?:-\d{4})?$/)?.[1]||"";
  if(zip&&list.length>1){
    const rest=list.pop().replace(/\s*\d{5}(?:-\d{4})?$/,"");
    if(rest)list.push(rest);
  }
  const state=list.length>1&&/^[a-z]{2}$/i.test(list.at(-1))?list.pop().toUpperCase():"";
  const city=list.length>1?list.pop():"";
  return {street:list.join(", "),city,state,zip:list.length||city?zip:""};
}
export const addressLabel=p=>[p.street,p.city,[p.state,p.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
const row=(label,more)=>{const p=addressParts(label);return {...p,label:addressLabel(p),...more}};
export const startsLikeHouse=text=>/^\d[\da-z-]*\s+\S/i.test(String(text||"").trim());

export async function searchAddresses(text,{signal,request=(...a)=>fetch(...a)}={}){
  text=String(text||"").trim();
  if(!startsLikeHouse(text)||text.length>200)return [];
  const query=new URLSearchParams({f:"json",text,countryCode:"USA",category:"Address",maxSuggestions:"8",location:VALDOSTA});
  const res=await request(nation+"suggest?"+query,{...quiet,signal:wait(signal,6000)}),data=await res.json();
  if(!res.ok||!Array.isArray(data.suggestions))throw Error("The address search did not answer.");
  return data.suggestions.filter(s=>!s.isCollection&&startsLikeHouse(s.text)).slice(0,5).map(s=>row(s.text,{key:s.magicKey}));
}

const nameOf=street=>String(street||"").toUpperCase().split(/[^A-Z0-9]+/).slice(1).find(w=>w.length>1&&!/^(NE|NW|SE|SW|NORTH|SOUTH|EAST|WEST)$/.test(w));
async function exactSpot(place,at,signal,request){
  const number=parseInt(place.street,10),name=nameOf(place.street);
  if(!number||!name)return null;
  const near={f:"json",geometry:at.lng+","+at.lat,geometryType:"esriGeometryPoint",inSR:"4326",outSR:"4326",distance:"400",units:"esriSRUnit_Meter",resultRecordCount:"20"};
  const local=counties.find(({bounds:[w,s,e,n]})=>at.lng>=w&&at.lng<=e&&at.lat>=s&&at.lat<=n);
  const from=local||{url:points,fields:"addr_street",where:n=>`addr_housenumber='${n}'`,street:a=>a.addr_street};
  const res=await request(from.url+new URLSearchParams({...near,where:from.where(number),outFields:from.fields}),{...quiet,signal:wait(signal,3500)}),data=await res.json();
  const hit=(data.features||[]).find(f=>f.geometry&&String(from.street(f.attributes||{})||"").toUpperCase().split(/[^A-Z0-9]+/).includes(name));
  return hit?{lat:hit.geometry.y,lng:hit.geometry.x}:null;
}
// Turns a picked row into the house and the side that faces the street. Null when the address isn't a real house.
export async function findPlace(picked,{signal,request=(...a)=>fetch(...a)}={}){
  const query=new URLSearchParams({f:"json",SingleLine:picked.label,countryCode:"USA",maxLocations:"1",outFields:"Addr_type,StAddr,City,RegionAbbr,Postal,X,Y,DisplayX,DisplayY",...(picked.key?{magicKey:picked.key}:{})});
  const res=await request(nation+"findAddressCandidates?"+query,{...quiet,signal:wait(signal,7000)}),data=await res.json();
  if(!res.ok||!Array.isArray(data.candidates))throw Error("The address search did not answer.");
  const found=data.candidates[0]?.attributes;
  const exact=/^(PointAddress|Subaddress)$/.test(found?.Addr_type);
  if(!exact&&!/^StreetAddress/.test(found?.Addr_type))return null;
  const parts=found.StAddr?row(addressLabel({street:found.StAddr,city:found.City,state:found.RegionAbbr,zip:found.Postal})):row(picked.label);
  const roof={lat:found.DisplayY,lng:found.DisplayX},spot=exact?null:await exactSpot(parts,roof,signal,request).catch(()=>null);
  return {...parts,...(spot||roof),front:{lat:found.Y,lng:found.X},rough:!spot&&!exact};
}
// The address of the house someone is standing at.
export async function addressHere({lat,lng},{signal,request=(...a)=>fetch(...a)}={}){
  const query=new URLSearchParams({f:"json",location:lng+","+lat,featureTypes:"PointAddress,StreetAddress",outFields:"StAddr,City,RegionAbbr,Postal"});
  const res=await request(nation+"reverseGeocode?"+query,{...quiet,signal:wait(signal,7000)}),data=await res.json(),a=data.address;
  return a?.StAddr||a?.Address?row(addressLabel({street:a.StAddr||a.Address,city:a.City,state:a.RegionAbbr,zip:a.Postal})):null;
}
