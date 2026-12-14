const el=id=>document.getElementById(id);
const zip=el("workZip"),kind=el("workKind"),box=el("workMap");
let rows=[],map,markers,requested="",last,loading=false;
function render(){
  const visible=rows.filter(v=>(!zip.value||v.zip===zip.value)&&(!kind.value||v.type===kind.value));
  const points=new Map(),services=new Set();
  for(const v of visible){
    services.add(v.service);
    if(!v.point)continue;
    const key=[v.property,...v.point].join(",");
    const group=points.get(key)||{...v,count:0};
    group.count++;
    points.set(key,group);
  }
  el("workCount").textContent=visible.length?visible.length+" completed visit"+(visible.length===1?"":"s"):"No visits match these filters.";
  el("workServices").replaceChildren(...Array.from(services,s=>{
    const tag=document.createElement("span");tag.textContent=s;return tag;
  }));
  markers?.clearLayers();
  box.hidden=!window.L;
  el("workLegend").hidden=!points.size||box.hidden;
  if(box.hidden)return;
  if(!map){
    map=L.map(box,{scrollWheelZoom:false,dragging:!L.Browser.mobile});
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
    markers=L.layerGroup().addTo(map);
  }
  map.invalidateSize();
  const bounds=L.latLngBounds();
  if(!zip.value||!points.size){
    // Include all service towns even before the first portfolio is published.
    for(const point of [[30.8327,-83.2785],[30.8366,-83.9788],[30.9913,-83.3729],[30.7849,-83.5599]])bounds.extend(point);
  }
  for(const {point,count,property} of points.values()){
    bounds.extend(point);
    L.marker(point,{interactive:false,keyboard:false,icon:L.divIcon({className:property?"visit":"visit area",html:String(count),iconSize:[34,34]})}).addTo(markers);
  }
  map.fitBounds(bounds,{padding:[28,28],maxZoom:14,animate:false});
}
function filter(){
  const options=[...new Set(rows.map(v=>v.zip).filter(Boolean))].sort();
  zip.replaceChildren(new Option("All areas",""),...options.map(z=>new Option(z,z)));
  zip.value=options.includes(requested)?requested:"";
  render();
}
zip.onchange=()=>{requested=zip.value;render()};
kind.onchange=render;
window.addEventListener("quote-ready",()=>{
  requested=el("quoteZip")?.value.trim()||el("customerAddress")?.value.match(/\b\d{5}\b(?=(-\d{4})?\s*$)/)?.[0]||"";
  kind.value="";filter();
});
async function refresh(){
  if(loading||document.hidden)return;
  loading=true;
  try{
    const res=await fetch("https://janelacrm.netlify.app/.netlify/functions/website-portfolio",{cache:"no-store",credentials:"omit"});
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!Array.isArray(data.visits))throw Error();
    if(last===JSON.stringify(data.visits)&&el("workIntro").textContent===(data.bio||""))return;
    rows=data.visits;
    last=JSON.stringify(rows);
    el("workIntro").textContent=data.bio||"";
    el("workLink").hidden=el("workDetails").hidden=!rows.length;
    filter();
  }catch{
    last=undefined;rows=[];el("workIntro").textContent="";
    el("workLink").hidden=el("workDetails").hidden=true;filter();
  }finally{loading=false}
}
refresh();
document.addEventListener("visibilitychange",refresh);
setInterval(refresh,120000);
