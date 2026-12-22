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
