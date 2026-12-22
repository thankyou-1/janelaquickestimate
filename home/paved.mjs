// Same measuring as the CRM (janela-crm/src/paved.mjs). Change both together.
// Measures the driveway, patio and walkways from a public map of paved ground, with no AI involved.
// NOAA maps every paved square meter near the coasts, which takes in South Georgia and North Florida.
import {feet} from "./lookup.mjs";

const source="https://coast.noaa.gov/arcgis/rest/services/Landcover/CCAP_High_Resolution_Impervious/ImageServer/exportImage?";
const SQFT=10.7639,FT=3.28084;
const HALF_ROAD=4,WALL=1.2,GAP=8,YARD=14,SCRAP=300; // Meters. Keeps the street and the roof edge out, steps over trees, and stops at a usual yard where there are no lot lines.
const local=(ring,at)=>feet(ring,at).map(p=>p.map(n=>n/FT));

export async function pavedGrid({center,feet:wide},signal,request=(...a)=>fetch(...a)){
  const turn=center.lat*Math.PI/180,R=6378137,x=center.lng*Math.PI/180*R,y=Math.log(Math.tan(Math.PI/4+turn/2))*R;
  const across=wide/FT/Math.cos(turn),n=Math.round(across),half=across/2;
  const res=await request(source+new URLSearchParams({f:"image",format:"bsq",bboxSR:"3857",imageSR:"3857",size:n+","+n,interpolation:"RSP_NearestNeighbor",bbox:[x-half,y-half,x+half,y+half].join(",")}),{signal,credentials:"omit",referrerPolicy:"no-referrer"});
  const bytes=new Uint8Array(await res.arrayBuffer());
  if(!res.ok||bytes.length<n*n||/json|html|text/.test(res.headers.get("content-type")||""))throw Error("No paved map");
  return {cells:bytes.slice(0,n*n),width:n,height:n,center,step:wide/FT/n};
}

// Where the streets run, from the Census. No lines means the street is cut off by the house's map point instead.
const census="https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer/";
export async function streets({center,feet:wide},signal,request=(...a)=>fetch(...a)){
  const [n,e]=[wide*.6/364000,wide*.6/(365221*Math.cos(center.lat*Math.PI/180))],box=[center.lng-e,center.lat-n,center.lng+e,center.lat+n].join(",");
  const ask=async(layer,where)=>{
    const res=await request(census+layer+"/query?"+new URLSearchParams({f:"json",where,geometry:box,geometryType:"esriGeometryEnvelope",inSR:"4326",outSR:"4326",outFields:"MTFCC"}),{signal,credentials:"omit",referrerPolicy:"no-referrer"});
    return ((await res.json()).features||[]).flatMap(f=>f.geometry?.paths||[]);
  };
  // Highways, state roads, then town streets, ramps and alleys. Private drives stay out of it.
  return Promise.all([ask(2,"1=1"),ask(6,"1=1"),ask(8,"MTFCC IN ('S1400','S1630','S1730')")]).then(all=>all.flat()).catch(()=>[]);
}
// A road line can sit a few meters off and never says how wide the road is, so each edge is read from the paved map.
const OFF_LINE=9,WIDEST=14,EVERY=2;
const low=(list,k)=>[...list].sort((a,b)=>a-b)[Math.floor((list.length-1)*k)];
function roadway({cells,width:w,height:h,center,step},lines){
  const paved=(x,y)=>{const c=Math.floor(x/step+w/2),r=Math.floor(h/2-y/step);return c>=0&&r>=0&&c<w&&r<h&&cells[r*w+c]===1},reach=w*step/2+WIDEST;
  const look=(x,y,nx,ny)=>{
    let t=0;
    while(t<=OFF_LINE&&!paved(x+nx*t,y+ny*t))t+=.5;
    if(t>OFF_LINE)return [0,0];
    const from=t;
    while(t<from+WIDEST&&paved(x+nx*t,y+ny*t))t+=.5;
    return [from,t];
  };
  return lines.map(line=>{
    const p=local(line,center),stops=[];
    for(let i=1;i<p.length;i++){
      const [a,b]=[p[i-1],p[i]],long=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(long/EVERY);
      for(let k=0;k<n;k++){
        const x=a[0]+(b[0]-a[0])*(k+.5)/n,y=a[1]+(b[1]-a[1])*(k+.5)/n,nx=-(b[1]-a[1])/long,ny=(b[0]-a[0])/long;
        if(Math.abs(x)<reach&&Math.abs(y)<reach)stops.push({x,y,nx,ny,seen:[look(x,y,nx,ny),look(x,y,-nx,-ny)]});
      }
    }
    // Driveways and parking only ever make a road look wider, so take the narrower readings nearby.
    for(const [i,s] of stops.entries()){const near=stops.slice(Math.max(0,i-10),i+11);s.sides=[0,1].map(k=>[0,1].map(e=>low(near.map(n=>n.seen[k][e]),.35)))}
    return {p,stops};
  });
}
const cross=(a,b,c,d)=>{const s=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return s(a,b,c)*s(a,b,d)<0&&s(c,d,a)*s(c,d,b)<0};
// True for the street itself and for anything across it from the house. The margin keeps the ragged edge of the street out.
function pastYard(roads,house){
  return (q,margin=1)=>roads.some(({p,stops})=>{
    let best=null,d=Infinity;
    for(const s of stops){const l=(s.x-q[0])**2+(s.y-q[1])**2;if(l<d){d=l;best=s}}
    if(!best)return false;
    d=Math.sqrt(d);
    const [from,to]=best.sides[(q[0]-best.x)*best.nx+(q[1]-best.y)*best.ny>=0?0:1];
    if(to&&d>=from-margin&&d<=to+margin)return true;
    return d>=from&&p.some((b,i)=>i&&cross(house,q,p[i-1],b));
  });
}

function within([x,y],ring){
  let hit=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
const gap=(p,ring)=>within(p,ring)?0:rim(p,ring);
function rim([x,y],ring){
  let best=Infinity;
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length],l=(c-a)**2+(d-b)**2,t=l?Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(d-b))/l)):0;
    best=Math.min(best,Math.hypot(x-a-t*(c-a),y-b-t*(d-b)));
  }
  return best;
}
// Which way the street is, and how far each point sits toward it, from the middle of the house.
function facing(home,at){
  const ring=local(home.house.ring,at),mid=[0,1].map(k=>(Math.min(...ring.map(p=>p[k]))+Math.max(...ring.map(p=>p[k])))/2);
  const front=home.front?local([[home.front.lng,home.front.lat]],at)[0]:null;
  const far=front&&gap(front,ring)>2?Math.hypot(front[0]-mid[0],front[1]-mid[1]):0,u=far?[(front[0]-mid[0])/far,(front[1]-mid[1])/far]:null;
  const ahead=p=>u?(p[0]-mid[0])*u[0]+(p[1]-mid[1])*u[1]:0,aside=p=>u?(p[1]-mid[1])*u[0]-(p[0]-mid[0])*u[1]:0;
  return {ring,mid,front:far?front:null,far,ahead,aside};
}
const groups=(set,w)=>{
  const left=new Set(set),out=[];
  for(const first of set){
    if(!left.delete(first))continue;
    const group=[first];
    for(let i=0;i<group.length;i++)for(const dy of [-w,0,w])for(const dx of [-1,0,1]){const n=group[i]+dy+dx;if(left.delete(n))group.push(n)}
    out.push(group);
  }
  return out;
};
// Every square within a distance. A circle reads a lane the same way whichever direction it runs, which a box of squares does not.
const circle=(r,step,w)=>{const n=Math.floor(r/step),out=[];for(let y=-n;y<=n;y++)for(let x=-n;x<=n;x++)if(Math.hypot(x,y)*step<=r)out.push(y*w+x);return out};
const around=(i,w)=>[-w-1,-w,-w+1,-1,0,1,w-1,w,w+1].map(d=>i+d);

// The outside edge of a patch of squares, with the stair steps smoothed.
function outline(group,w){
  const set=new Set(group),next=new Map(),W=w+1,key=(x,y)=>y*W+x;
  const edge=(a,b)=>{if(!next.has(a))next.set(a,[]);next.get(a).push(b)};
  for(const i of group){
    const x=i%w,y=(i-x)/w;
    if(!set.has(i-w))edge(key(x,y),key(x+1,y));
    if(!set.has(i+1))edge(key(x+1,y),key(x+1,y+1));
    if(!set.has(i+w))edge(key(x+1,y+1),key(x,y+1));
    if(!set.has(i-1))edge(key(x,y+1),key(x,y));
  }
  let best=[];
  while(next.size){
    const start=next.keys().next().value,loop=[];
    let at=start;
    do{loop.push([at%W,(at-at%W)/W]);const to=next.get(at),n=to.pop();if(!to.length)next.delete(at);at=n}while(at!==start&&next.has(at));
    if(loop.length>best.length)best=loop;
  }
  const smooth=(p,a,b)=>{
    let far=0,cut=0;
    for(let i=a+1;i<b;i++){const [x,y]=p[a],dx=p[b][0]-x,dy=p[b][1]-y,l=Math.hypot(dx,dy),d=l?Math.abs(dx*(p[i][1]-y)-dy*(p[i][0]-x))/l:Math.hypot(p[i][0]-x,p[i][1]-y);if(d>far){far=d;cut=i}}
    return far>.8?[...smooth(p,a,cut),...smooth(p,cut,b)]:[p[a]];
  };
  return smooth([...best,best[0]],0,best.length);
}

const sheds=(home,mine)=>(home.buildings||[]).filter(b=>b!==home.house&&b.area>=40&&b.area<Math.min(1500,(home.house?.area||0)*.7)&&mine(b))
  .map((b,i)=>({key:"shed"+(i+1),id:"shed",name:"Storage building",size:Math.round(b.area),at:[b.center.lng,b.center.lat],rings:[b.ring]}));
const sum=list=>list.reduce((n,s)=>n+s.size,0);
function fenceOffer(home){
  if(!home.lot||!home.house)return {};
  const at=home.house.center,{ahead,far}=facing(home,at),lot=local(home.lot,at);
  if(!far)return {};
  let run=0;
  for(let i=0;i<lot.length;i++){
    const [a,b]=[lot[i],lot[(i+1)%lot.length]],long=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(long));
    for(let k=0;k<n;k++){const t=(k+.5)/n;if(ahead([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])<0)run+=long/n}
  }
  const size=Math.round(run*FT);
  return size>40&&size<1500?{fence:size}:{};
}

export function readPaving(home,grid){
  const {cells,width:w,height:h,center,step}=grid;
  if(!home.house||!cells.some(Boolean))return null;
  const {ring,mid,front,far,ahead,aside}=facing(home,center),out=home.roads?.length?pastYard(roadway(grid,home.roads),mid):null,lot=home.lot&&local(home.lot,center);
  const others=(home.buildings||[]).filter(b=>b.ring!==home.house.ring).map(b=>({area:b.area,ring:local(b.ring,center)})),homes=others.filter(b=>b.area>=900);
  const spot=i=>[(i%w+.5-w/2)*step,(h/2-Math.floor(i/w)-.5)*step];
  const mine=p=>{
    if(lot)return within(p,lot);
    const own=gap(p,ring);
    return own<(ahead(p)>0?Math.max(YARD,far):YARD)&&(out||!front||ahead(p)<far-HALF_ROAD)&&homes.every(b=>gap(p,b.ring)>=own);
  };
  const open=new Set();
  for(let i=0;i<cells.length;i++){
    const x=i%w;
    if(cells[i]!==1||!x||x===w-1)continue;
    const p=spot(i);
    if(mine(p)&&gap(p,ring)>WALL&&others.every(b=>gap(p,b.ring)>.8)&&!out?.(p))open.add(i);
  }
  // Wide paving first. What is left over is too narrow to park on.
  const disc=circle(1.8,step,w),core=[...open].filter(i=>disc.reduce((n,d)=>n+open.has(i+d),0)>disc.length*.7),wide=new Set(core.flatMap(i=>around(i,w)).filter(i=>open.has(i)));
  const cell=step*step,reach=g=>Math.max(...g.map(i=>ahead(spot(i)))),backWall=Math.min(...ring.map(ahead)),sides=ring.map(aside);
  const wideParts=groups(wide,w).filter(g=>g.length*cell>=8),used=new Set(wideParts.flat()),rest=groups([...open].filter(i=>!used.has(i)),w),thin=rest.filter(g=>g.length*cell>=4);
  // The ragged edge of a lane that runs at an angle belongs to the lane.
  for(const g of rest)if(!thin.includes(g))wideParts.find(b=>{const s=new Set(b);return g.some(i=>around(i,w).some(n=>s.has(n)))})?.push(...g);
  // Trees hide pieces of a lane. Follow it back from the street across short gaps to find what it leads to.
  const mean=g=>g.reduce((s,i)=>s+ahead(spot(i)),0)/g.length,behind=g=>!!front&&mean(g)<backWall+1;
  const parts=[...wideParts.map(g=>({g,wide:true})),...thin.map(g=>({g}))].map(p=>({...p,to:reach(p.g),rim:p.g.filter(i=>around(i,w).some(n=>!open.has(n))).map(spot)}));
  const runs=p=>p.to-Math.min(...p.g.map(i=>ahead(spot(i)))); // How far a narrow piece heads toward the street.
  const close=(a,b)=>a.rim.some(p=>b.rim.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<=GAP));
  const farthest=Math.max(-Infinity,...parts.map(p=>p.to)),there=parts.filter(p=>front&&p.to>0&&p.to>=farthest-6&&!behind(p.g)),lane=new Set(there.some(p=>p.wide)?there.filter(p=>p.wide):there);
  for(const at of lane)for(const p of parts)if(!lane.has(p)&&!behind(p.g)&&(p.wide||at.to-p.to>2&&(runs(p)>4||parts.some(o=>o.wide&&!behind(o.g)&&o.to<p.to&&close(o,p))))&&close(at,p))lane.add(p);
  // A narrower stretch in line with the lane is still the lane.
  const span=p=>{const a=p.g.map(i=>aside(spot(i)));return [Math.min(...a),Math.max(...a)]};
  for(const at of lane)for(const p of parts)if(!lane.has(p)&&!behind(p.g)&&close(at,p)){const [l,r]=span(at),[a,b]=span(p);if(a>=l-1&&b<=r+1)lane.add(p)}
  // A path from the street to the door is narrower than the lane beside it.
  const frontWall=Math.max(...ring.map(ahead)),bodies=groups(open,w).map(g=>({set:new Set(g),run:g.map(i=>ahead(spot(i))).filter(a=>a>frontWall)})).filter(b=>b.run.length&&there.some(p=>b.set.has(p.g[0])))
    .map(b=>({...b,wide:b.run.length*cell/(Math.max(...b.run)-Math.min(...b.run)+step)})),widest=Math.max(0,...bodies.map(b=>b.wide));
  for(const b of bodies)if(b.wide<1.9&&widest>b.wide*1.4)for(const p of [...lane])if(b.set.has(p.g[0])){lane.delete(p);p.path=true}
  // Without lot lines, only paving that leads to this house counts.
  const ours=new Set(lot?parts:parts.filter(p=>p.rim.some(q=>gap(q,ring)<4)));
  if(!lot)for(const at of ours)for(const p of parts)if(!ours.has(p)&&p.to>at.to&&close(at,p))ours.add(p);
  const drive=[],patio=[],walks=[];
  for(const p of ours){
    const size=p.g.length*cell;
    if(!front)(p.wide?drive:walks).push(...p.g);
    else if(!p.wide||p.path)(lane.has(p)?drive:walks).push(...(lane.has(p)||size>=6?p.g:[]));
    else if(behind(p.g)||!lane.has(p)&&mean(p.g)<0)patio.push(...p.g);
    else if(!lane.has(p)&&size<25)walks.push(...p.g);
    else for(const i of p.g){const q=spot(i),a=aside(q);(ahead(q)<backWall+1&&a>Math.min(...sides)-2&&a<Math.max(...sides)+2&&gap(q,ring)<15?patio:drive).push(i)}
  }
  // Paving runs right up to the garage and out to the street, so follow each piece over the edges that were held back above.
  const taken=new Set([...drive,...patio,...walks]);
  const grow=(list,ok,far)=>{
    const added=[];
    for(let k=0,edge=list;k<far/step&&edge.length;k++)edge=edge.flatMap(i=>[i-1,i+1,i-w,i+w]).filter(i=>cells[i]===1&&!taken.has(i)&&ok(spot(i))&&taken.add(i)),added.push(...edge);
    return added;
  };
  const edges=p=>mine(p)&&!within(p,ring)&&others.every(b=>gap(p,b.ring)>.8)&&!out?.(p,0);
  for(const list of [drive,patio,walks])list.push(...grow(list,p=>edges(p)&&(gap(p,ring)<=WALL||!!out?.(p)),WALL));
  // A lot line usually stops short of the street. The driveway does not.
  if(lot&&out&&front&&drive.length){
    const end=drive.map(spot).filter(p=>ahead(p)>0&&rim(p,lot)<1.5),sideways=end.map(aside);
    const [lo,hi]=[Math.min(...sideways)-1,Math.max(...sideways)+1];
    if(end.length&&hi-lo<14){ // A lane, not a shared parking lot.
      let met=false;
      const apron=grow(drive,p=>{if(within(p,lot)||ahead(p)<=0||aside(p)<lo||aside(p)>hi)return false;if(out(p,0)){met=true;return false}return true},15);
      if(met)drive.push(...apron);
    }
  }
  const [cx,cy]=[center.lng,center.lat],[perLng,perLat]=(([p])=>[p[0]/FT,p[1]/FT])(feet([[center.lng+1,center.lat+1]],center));
  const turn=([x,y])=>[cx+(x-w/2)*step/perLng,cy+(h/2-y)*step/perLat];
  const heart=g=>{const m=[0,1].map(k=>g.reduce((s,i)=>s+(k?Math.floor(i/w):i%w)+.5,0)/g.length),far=i=>Math.hypot(i%w+.5-m[0],Math.floor(i/w)+.5-m[1]),i=g.reduce((a,b)=>far(b)<far(a)?b:a);return [i%w+.5,Math.floor(i/w)+.5]};
  // Paving wider than two cars is a place to park. What leads to it is the lane.
  const split=list=>{
    const set=new Set(list),near=n=>{const out=[];for(let y=-n;y<=n;y++)for(let x=-n;x<=n;x++)out.push(y*w+x);return out},r=Math.round(3/step),box=near(r);
    const middle=list.filter(i=>box.every(d=>set.has(i+d))),pad=new Set(middle.flatMap(i=>box.map(d=>i+d))),bays=groups([...pad],w).filter(g=>g.length*cell>=40);
    const parked=new Set(bays.flat()),rest=groups(list.filter(i=>!parked.has(i)),w),big=rest.filter(g=>g.length*cell>=12);
    // Slivers around the edge belong to whatever they touch.
    for(const g of rest)if(!big.includes(g)){const to=bays.find(b=>{const s=new Set(b);return g.some(i=>around(i,w).some(n=>s.has(n)))})||big[0];if(to)to.push(...g);else big.push(g)}
    return bays.length?[...bays.map(g=>["driveway","Parking",g]),...big.map(g=>["driveway","Driveway",g])]:groups(list,w).map(g=>["driveway","Driveway",g]);
  };
  const plain=(id,name,list)=>groups(list,w).map(g=>[id,name,g]);
  // Scraps too small to sell by themselves join the closest section of the same kind.
  const gather=list=>{
    const [big,small]=[true,false].map(b=>list.filter(([,,g])=>(g.length*cell*SQFT>=SCRAP)===b)).map(l=>l.map(([id,name,g])=>({id,name,parts:[g]})));
    if(!big.length&&small.length)big.push(small.splice(small.reduce((m,s,i)=>s.parts[0].length>small[m].parts[0].length?i:m,0),1)[0]);
    const apart=(a,b)=>{const p=spot(a[a.length>>1]);return Math.min(...b.map(i=>{const q=spot(i);return Math.hypot(p[0]-q[0],p[1]-q[1])}))};
    for(const s of small)big.reduce((a,b)=>apart(s.parts[0],b.parts[0])<apart(s.parts[0],a.parts[0])?b:a).parts.push(s.parts[0]);
    return big.map(b=>({...b,cells:b.parts.reduce((n,g)=>n+g.length,0)})).sort((a,b)=>b.cells-a.cells);
  };
  const areas=[split(drive),plain("patio","Patio",patio),plain("walks","Walkway",walks)].flatMap(list=>gather(list.filter(([,,g])=>g.length*cell>=5))
    .map(({id,name,parts,cells},i)=>({key:id+(i+1),id,name,size:Math.round(cells*cell*SQFT),at:turn(heart(parts[0])),rings:parts.map(g=>outline(g,w).map(turn))})));
  const size=id=>areas.reduce((n,a)=>n+(a.id===id?a.size:0),0);
  const huts=sheds(home,b=>mine(local([[b.center.lng,b.center.lat]],center)[0]));
  // Nearly every house has a driveway. When trees hide all of it, offer the usual size and let the owner decide.
  const usual=size("driveway")?0:guessPaving(home).sizes.driveway;
  return {by:"map",sizes:{driveway:size("driveway"),patio:size("patio"),walks:size("walks"),fence:0,shed:sum(huts)},areas:[...areas,...huts],offer:{...fenceOffer(home),...(usual?{driveway:usual}:{})},
    from:{driveway:usual?"guess":"map",patio:"map",walks:"map",shed:"outline",fence:"lot"}};
}

// No paved map here: a usual one car lane from the street to the house, plus room to park two cars.
export function guessPaving(home){
  if(!home.house)return null;
  const {front,ring}=facing(home,home.house.center),long=front?Math.min(300,Math.max(0,gap(front,ring)-HALF_ROAD)*FT):0;
  const at=home.house.center,huts=home.lot?sheds(home,b=>within(local([[b.center.lng,b.center.lat]],at)[0],local(home.lot,at))):[];
  return {by:"guess",sizes:{driveway:long?Math.round((long*12+400)/10)*10:0,patio:0,walks:0,fence:0,shed:sum(huts)},areas:huts,offer:fenceOffer(home),from:{driveway:"guess",shed:"outline",fence:"lot"}};
}
