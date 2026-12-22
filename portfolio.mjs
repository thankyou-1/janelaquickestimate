const el=id=>document.getElementById(id);
const zip=el("workZip"),kind=el("workKind"),box=el("workMap");
let photos=[],rows=[],map,markers,requested="",last,loading=false;
window.addEventListener("public-feedback",()=>{if(rows.length)render()});
function render(){
  const reviews=new Map((window.janelaPublicReviews||[]).map(r=>[r.id,r.text]));
  const gallery=el("workPhotos");
  gallery.replaceChildren();
  for(const p of photos.filter(p=>(!zip.value||p.zip===zip.value)&&(!kind.value||p.type===kind.value))){
    if(!/^[a-f0-9-]{36}$/.test(p.id))continue;
    const figure=document.createElement("figure"),img=new Image(),caption=document.createElement("figcaption");
    figure.style.margin="0";
    img.alt="Before and after "+p.service;
    img.loading="lazy";img.style.cssText="width:100%;border-radius:14px";
    img.onerror=()=>figure.remove();
    img.src="https://janelacrm.netlify.app/.netlify/functions/work-photo?id="+p.id;
    caption.textContent=p.service+(p.type==="Subcontracted"?" · Subcontracted":"");
    figure.append(img,caption);gallery.append(figure);
  }
  const visible=rows.filter(v=>(!zip.value||v.zip===zip.value)&&(!kind.value||v.type===kind.value));
  const points=new Map(),services=new Set();
  for(const v of visible){
    services.add(v.service);
    if(!v.point)continue;
    const key=[v.property,...v.point].join(",");
    const group=points.get(key)||{...v,count:0,quotes:[]};
    if(v.property&&reviews.has(v.reviewId))group.quotes.push(reviews.get(v.reviewId));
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
  for(const {point,count,property,quotes} of points.values()){
    bounds.extend(point);
    const marker=L.marker(point,{interactive:!!quotes.length,keyboard:!!quotes.length,title:quotes.length?"Read customer feedback":"",icon:L.divIcon({className:property?"visit":"visit area",html:String(count)+(quotes.length?" ★":""),iconSize:[34,34]})}).addTo(markers);
    if(quotes.length){
      const note=document.createElement("div");
      note.style.cssText="white-space:pre-line;max-height:180px;overflow:auto;overflow-wrap:anywhere";
      note.textContent=quotes.join("\n\n");
      marker.bindPopup(note);
    }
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
window.addEventListener("quote-ready",e=>{
  requested=e.detail?.zip||"";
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
    if(last===JSON.stringify([data.visits,data.photos||[]])&&el("workIntro").textContent===(data.bio||""))return;
    rows=data.visits;
    window.janelaReviewAreas=new Map(rows.filter(r=>r.reviewId&&r.property&&r.zip).map(r=>[r.reviewId,r.zip]));
    window.dispatchEvent(new Event("review-areas"));
    photos=data.photos||[];last=JSON.stringify([rows,photos]);
    el("workIntro").textContent=data.bio||"";
    el("workDetails").hidden=!rows.length;
    filter();
  }catch{
    last=undefined;rows=[];photos=[];el("workIntro").textContent="";
    el("workDetails").hidden=true;filter();
  }finally{loading=false}
}
// The map is heavy, so it loads only when someone scrolls near it.
let started=false;
async function start(){
  if(started)return;
  started=true;
  const css=document.createElement("link");css.rel="stylesheet";css.href="/leaflet.css";document.head.append(css);
  await new Promise(done=>{const js=document.createElement("script");js.src="/leaflet.js";js.onload=js.onerror=done;document.head.append(js)});
  refresh();
  document.addEventListener("visibilitychange",refresh);
  setInterval(refresh,120000);
}
new IntersectionObserver(([seen])=>{if(seen.isIntersecting)start()},{rootMargin:"0px"}).observe(el("work"));
