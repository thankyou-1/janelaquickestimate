// Same lookup as the CRM (janela-crm/netlify/functions/home-record.mjs). Change both together.
// Looks up the living space of a home from the National Structure Inventory, for towns the county map does not cover.
// It is a free public list kept by the US Army Corps of Engineers. Its site does not answer web pages directly, so this passes it along.
// Only a map point goes out, and only sizes come back. Never people or values.
// Its number of stories and its heights are left out on purpose. Checked from the street, they were wrong for most two story answers.
// Sizes it worked out from averages are left out too. Only ones from property records are used.
export const config={rateLimit:{windowSize:60,windowLimit:120,aggregateBy:["ip","domain"]}};
const REACH=.0006;
export async function homeRecord(req,{request=fetch}={}){
  const q=new URL(req.url).searchParams,[lat,lng]=["lat","lng"].map(k=>Math.round(Number(q.get(k)||NaN)*1e5)/1e5);
  if(!(lat>17&&lat<72&&lng>-180&&lng<-64))return Response.json({},{status:400});
  const [w,e,s,n]=[lng-REACH,lng+REACH,lat-REACH,lat+REACH].map(v=>v.toFixed(5));
  try{
    const res=await request(`https://nsi.sec.usace.army.mil/nsiapi/structures?fmt=fc&bbox=${[w,n,e,n,e,s,w,s,w,n].join(",")}`,{signal:AbortSignal.timeout(6000)});
    if(!res.ok)throw Error();
    const homes=((await res.json()).features||[]).filter(h=>h.properties.source==="P"&&h.properties.sqft>300&&h.properties.sqft<30000).slice(0,60)
      .map(({geometry,properties:p})=>({lng:geometry.coordinates[0],lat:geometry.coordinates[1],sqft:Math.round(p.sqft)}));
    return Response.json({homes},{headers:{"Cache-Control":"public, max-age=86400","Netlify-CDN-Cache-Control":"public, max-age=2592000, durable"}});
  }catch{return Response.json({},{status:502,headers:{"Cache-Control":"no-store"}})}
}
export default req=>homeRecord(req);
