// Same measuring as the CRM (janela-crm/src/homeQuote.mjs). Change both together.
// Turns an address into the sizes a quote needs.

const county="https://services3.arcgis.com/fYt1jp3hqamxgSvI/ArcGIS/rest/services/TaxParcel/FeatureServer/0/query?";
const outlines="https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/MSBFP2/FeatureServer/0/query?";
const scale=lat=>[365221*Math.cos(lat*Math.PI/180),364000]; // feet per degree
export const feet=(ring,at)=>{const [x,y]=scale(at.lat);return ring.map(([lng,lat])=>[(lng-at.lng)*x,(lat-at.lat)*y])};
const area=p=>p.length<3?0:Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0))/2;
const length=p=>p.slice(1).reduce((s,b,i)=>s+Math.hypot(b[0]-p[i][0],b[1]-p[i][1]),0);
const middle=p=>{const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2]};
// How far the address sits from the nearest wall.
const edge=p=>Math.min(...p.map(([x,y],i)=>{
  const [a,b]=p[(i+1)%p.length],l=(a-x)**2+(b-y)**2,t=l?Math.max(0,Math.min(1,-(x*(a-x)+y*(b-y))/l)):0;
  return Math.hypot(x+t*(a-x),y+t*(b-y));
}));
function inside([x,y],ring){
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
export function ringSize(ring){
  const p=feet(ring,{lng:ring[0][0],lat:ring[0][1]});
  return {area:area(p),length:length(p)};
}

// Ask the county for house size and year only. Never owner names, values or notes.
export async function lookupHome({lat,lng,front,rough},request=(...a)=>fetch(...a)){
  const read=async(url,query)=>{
    const res=await request(url+new URLSearchParams({f:"json",inSR:"4326",outSR:"4326",spatialRel:"esriSpatialRelIntersects",...query}),{signal:AbortSignal.timeout(8000)});
    if(!res.ok)throw Error("Map unavailable");
    return (await res.json()).features||[];
  };
  // A map that is down is not a home without a record, so try twice and say so.
  let down=false;
  const ask=(url,query)=>read(url,query).catch(()=>read(url,query)).catch(()=>{down=true;return []});
  const d=.0008;
  const [parcel,buildings]=await Promise.all([
    ask(county,{geometry:lng+","+lat,geometryType:"esriGeometryPoint",outFields:"HEATEDAREA,YR_BUILT"}),
    ask(outlines,{geometry:[lng-d,lat-d,lng+d,lat+d].join(","),geometryType:"esriGeometryEnvelope",outFields:"OBJECTID"})
  ]);
  const at={lat,lng},lot=parcel[0]?.geometry?.rings?.[0]||null,lotFeet=lot&&feet(lot,at);
  const all=buildings.map(b=>b.geometry?.rings?.[0]).filter(r=>r?.length>3).map(ring=>{
    const p=feet(ring,at),c=middle(p),[x,y]=scale(lat);
    return {ring,area:area(p),length:length(p),away:inside([0,0],p)?0:edge(p),onLot:!!lotFeet&&inside(c,lotFeet),center:{lat:lat+c[1]/y,lng:lng+c[0]/x}};
  });
  const near=all.filter(b=>b.away<150).sort((a,b)=>a.away-b.away);
  const mine=all.filter(b=>b.onLot).sort((a,b)=>b.area-a.area)[0]||near.find(b=>b.area>=600)||near[0]||null;
  const unsure=rough||!lot&&mine?.away>45; // Feet. Past this it is often the neighbor's house.
  return {lat,lng,sqft:Number(parcel[0]?.attributes?.HEATEDAREA)||0,built:Number(parcel[0]?.attributes?.YR_BUILT)||0,lot,house:mine,buildings:all,down,...(front?{front}:{}),...(unsure?{rough:true}:{})};
}

export function homeFacts(home,trace){
  const footprint=Math.round(home.house?.area||0),guessed=["stories","windows"];
  const stories=footprint&&home.sqft/footprint>.85?2:1;
  // Outlines include garages and porches, so about three quarters is living space.
  const sqft=home.sqft||Math.round(footprint*.75);
  if(!home.sqft)guessed.push("sqft");
  if(!footprint)guessed.push("footprint");
  return {sqft,built:home.built,stories,windows:Math.round(sqft/110),footprint:footprint||sqft,gutters:Math.round(home.house?.length||0),
    driveway:0,walks:0,patio:0,fence:0,shed:0,...trace?.sizes,offer:trace?.offer||{},from:trace?.from||{},guessed:trace?.by==="guess"?[...guessed,"driveway"]:guessed};
}

// A square photo that holds the lot and is still sharp enough to read.
export function photoBox(home){
  const center=home.house?.center||{lat:home.lat,lng:home.lng};
  const reach=home.lot?Math.max(...feet(home.lot,center).flat().map(Math.abs)):0;
  return {center,feet:Math.round(Math.min(640,Math.max(320,reach*2.1)))};
}
