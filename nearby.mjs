// ZIP centroids derived from GeoNames US postal data (CC BY 4.0).
function distance([a,b],[x,y]){
  const rad=Math.PI/180;
  const h=Math.sin((a-x)*rad/2)**2+Math.cos(a*rad)*Math.cos(x*rad)*Math.sin((b-y)*rad/2)**2;
  return 7918*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function recommendations(reviews,zip,centers){
  const origin=centers[zip];
  const valid=reviews.filter(r=>typeof r.text==="string"&&r.text.trim()&&Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5);
  const local=valid.flatMap(r=>{
    const point=centers[r.serviceZip];
    if(!Array.isArray(origin)||!Array.isArray(point))return [];
    const miles=distance(origin,point);
    if(miles>50)return [];
    const label=zip===r.serviceZip?"In your ZIP area":miles>30?"In your area":
      miles<5?"Within about 5 miles":"About "+Math.round(miles/5)*5+" miles away";
    return [{review:r,label,miles}];
  }).sort((a,b)=>a.miles-b.miles);
  return local.length?local.slice(0,3):valid.slice(0,3).map(review=>({review,label:"Janela customer"}));
}

if(typeof document!=="undefined"){
  let rows=[],ready=false,lookup,version=0;
  const byId=id=>document.getElementById(id);
  const box=byId("nearbyReviews");
  async function render(){
    if(!ready||!rows.length){box.hidden=true;version++;return}
    const key=++version;
    box.hidden=true;
    const zip=byId("quoteZip").value.trim()||byId("customerAddress").value.trim().match(/\b(\d{5})(?:-\d{4})?$/)?.[1];
    let centers={};
    const located=rows.map(r=>r.serviceZip?r:{...r,serviceZip:window.janelaReviewAreas?.get(r.id)});
    if(zip&&located.some(r=>r.serviceZip)){
      try{
        lookup??=fetch("./zip-centers.json").then(res=>res.json());
        centers=await lookup;
      }catch{lookup=null}
    }
    if(key!==version)return;
    const picks=recommendations(located,zip,centers);
    if(!picks.length)return;
    const local=Number.isFinite(picks[0].miles);
    box.replaceChildren();
    function add(tag,txt,classes){
      const el=document.createElement(tag);
      el.textContent=txt;el.className=classes;box.append(el);
    }
    add("h4",local?"Reviews near you":"What customers say","text-xl font-black text-blue-900");
    for(const {review,label} of picks){
      add("p","★".repeat(review.rating)+"  ·  "+label,"mt-4 font-bold text-green-700");
      add("blockquote","“"+review.text+"”","mt-1 text-slate-700 break-words");
    }
    if(local)add("small","Approximate straight-line distances between ZIP centers. US postal data © GeoNames, rounded (CC BY 4.0, geonames.org).","mt-4 block text-slate-500");
    box.hidden=false;
  }
  window.addEventListener("review-areas",render);
  window.addEventListener("public-feedback",e=>{rows=e.detail;render()});
  window.addEventListener("quote-ready",()=>{ready=true;render()});
}
