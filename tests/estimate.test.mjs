import test from "node:test";
import assert from "node:assert/strict";
import {firstDiscount,offerFor} from "../offers.mjs";
import {estimate,sizeFacts,textToKyle,leadPayload,openDays,phoneOk,milesAway,sizeOf,SIZES} from "../estimate.mjs";
import {homeFacts} from "../home/lookup.mjs";

const home={sqft:2000,stories:1,windows:20,footprint:2600,driveway:600,patio:0,walks:0,offer:{}};
const only=(...on)=>({on});

test("a price uses the site's own rates with normal buildup",()=>{
  const e=estimate(home,only("windows","house","driveway","roof"));
  assert.deepEqual(e.jobs.map(j=>[j.id,j.price]),[["windows",120],["house",300],["driveway",84],["roof",598]]);
  assert.equal(e.base,1102);
  assert.equal(e.total,1102);
});
test("the range runs from light to heavy buildup and always holds the full price",()=>{
  const e=estimate(home,only("windows","house"));
  assert.deepEqual([e.low,e.high],[340,500]);
  for(const on of [["windows"],["house"],["driveway"],["roof"],["windows","house","driveway","roof"]]){
    const r=estimate(home,{on});
    assert.ok(r.low<=r.base&&r.base<=r.high,on.join());
  }
});
test("small jobs start at the minimum, and nothing picked costs nothing",()=>{
  const e=estimate({...home,windows:5},only("windows"));
  assert.deepEqual([e.base,e.total,e.low],[150,150,150]);
  assert.equal(estimate(home,only()).total,0);
});
test("inside windows, siding, stories and a corrected window count change the price",()=>{
  const p=more=>estimate(home,{on:["windows","house"],...more}).jobs.map(j=>j.price);
  assert.deepEqual(p({inside:true}),[222,300]);
  assert.deepEqual(p({windows:30}),[180,300]);
  assert.deepEqual(p({siding:"Stucco"}),[120,440]);
  assert.deepEqual(p({stories:2}),[170,375],"ten of the twenty windows are upstairs");
});
test("a job with no size on the map is not offered, and a usual driveway is marked as a guess",()=>{
  const e=estimate({...home,driveway:0,offer:{driveway:700}},only("driveway"));
  assert.deepEqual(e.offered.map(j=>j.id),["windows","house","driveway","roof"]);
  assert.equal(e.jobs[0].guess,true);
  assert.equal(estimate({...home,driveway:0,offer:{driveway:3500}},only("driveway")).jobs[0].size,1200,"a guess never runs up the price");
});
test("every home size gives an estimate without any map",()=>{
  let last=0;
  for(const size of ["small","medium","large","huge"]){
    const e=estimate(sizeFacts(size),only("windows","house"));
    assert.ok(e.total>last,size);last=e.total;
  }
});
test("the ready text says who, where, what, how much and when",()=>{
  const e=estimate(home,only("windows","house","driveway"));
  assert.equal(textToKyle({name:"Denise Whitaker",address:"709 N Webster St, Quitman",jobs:e.jobs,total:e.total,day:"Tuesday, December 29 in the morning"}),
    "Hi Kyle, this is Denise Whitaker. I just priced 709 N Webster St, Quitman on your site: windows, house wash and driveway, about $504. Could you do Tuesday, December 29 in the morning?");
  assert.equal(textToKyle({jobs:e.jobs.slice(0,1),low:150,high:200}),
    "Hi Kyle, I just looked up a price on your site: windows, about $150 to $200. Can you help me with that?");
});
test("a lead keeps the names the CRM already reads",()=>{
  const e=estimate(home,only("windows","house","driveway","roof"));
  const p=leadPayload({name:" Ann ",phone:"229 555 0123",address:"1 Oak St, Hahira, GA 31632",when:"This week",note:"Gate code later",estimate:e,choices:{inside:true,siding:"Brick"}});
  assert.equal(p.Name,"Ann");
  assert.equal(p["Selected Services"],"Window Cleaning, House Softwash, Surface Cleaning, Roof Cleaning");
  assert.equal(p["Estimated Price"],"$1102.00");
  assert.equal(p["Base Estimate Before Discount"],"$1102.00");
  assert.equal(p["Interior and Exterior"],"Yes");
  assert.equal(p["Surface Square Footage"],"600");
  assert.equal(p["Services Requiring In Person Quote"],"");
  assert.match(p.Notes,/^Gate code later/);
  assert.match(p.Notes,/Driveway \$84/);
});
test("open days skip Sundays and Christmas and start tomorrow",()=>{
  assert.deepEqual(openDays(new Date("2026-12-22T17:00"),5).map(d=>d.short),["Wed 23","Thu 24","Sat 26","Mon 28","Tue 29"]);
});
test("a phone number needs ten real digits",()=>{
  for(const good of ["2295550123","(229) 555-0123","+1 229 555 0123"])assert.ok(phoneOk(good),good);
  for(const bad of ["","555 0123","0000000000","22955501234"])assert.ok(!phoneOk(bad),bad);
});
test("far homes are noticed",()=>{
  assert.ok(milesAway({lat:30.8893,lng:-83.3105})<8);
  assert.ok(milesAway({lat:39.77,lng:-105.04})>900);
});
test("the customer can correct the driveway without knowing its size",()=>{
  const e=estimate({...home,driveway:6300},{on:["driveway"],driveway:600});
  assert.deepEqual([e.jobs[0].size,e.jobs[0].price,e.jobs[0].guess],[600,84,false]);
});
test("a corrected home size carries through to the windows, and to the roof only when the roof was a guess",()=>{
  const f=sizeFacts("medium",3000);
  assert.deepEqual([f.sqft,f.windows,f.footprint],[3000,27,3900]);
  const m=homeFacts({sqft:3000,lot:null,house:{area:2600,length:200}});
  assert.deepEqual([m.sqft,m.windows,m.footprint],[3000,27,2600]);
  assert.deepEqual([1200,2000,3000,4200].map(sizeOf),Object.keys(SIZES));
});
test("no photo of a customer's home is ever loaded",async()=>{
  const {readFile,readdir}=await import("node:fs/promises"),root=new URL("../",import.meta.url);
  for(const f of ["index.html","quote.mjs",...(await readdir(new URL("home/",root))).map(n=>"home/"+n)])assert.doesNotMatch(await readFile(new URL(f,root),"utf8"),/World_Imagery|homePhoto/,f);
});

test("typical range stays inside full scenarios and includes the regular quote",async()=>{
 const {typicalRange}=await import("../estimate.mjs");
 for(const siding of ["Vinyl","Brick","Wood"])for(const sqft of [800,2000,3500,5000]){
  const q=estimate(sizeFacts("medium",sqft),{on:["windows","house"],siding});
  const {low,high}=typicalRange(q);
  assert.ok(q.low<=low&&low<=q.base&&q.base<=high&&high<=q.high);
  assert.ok(high<low*1.35);
 }
});

test("first jobs must exceed $300 before the Eastern deadline",()=>{
 const last=new Date("2027-04-01T03:59:59Z");
 assert.equal(firstDiscount(300,true,last),0);
 assert.equal(firstDiscount(301,false,last),0);
 assert.equal(firstDiscount(301,true,last),50);
 assert.equal(offerFor(new Date("2027-04-01T04:00:00Z")).name,"Spring Refresh");
});
import {qualifies} from '../offers.mjs';
test("season transitions use Eastern booking dates including year rollover",()=>{
 for(const [start,code,amount,until] of [
  ["2027-04-01T04:00Z","SPRING",0,"May 31, 2027"],
  ["2027-06-01T04:00Z","SUMMER",40,"August 31, 2027"],
  ["2027-09-01T04:00Z","FALL",25,"November 30, 2027"],
  ["2027-12-01T05:00Z","WINTER",50,"March 31, 2028"]]){
  const offer=offerFor(new Date(start));
  assert.notEqual(offerFor(new Date(Date.parse(start)-1)).code,code);
  assert.deepEqual([offer.code,offer.amount,offer.until],[code,amount,until]);
  assert.equal(qualifies(300,true,offer),false);
  assert.equal(qualifies(301,false,offer),code!=="SPRING");
  assert.equal(qualifies(301,true,offer),true);
  assert.ok(offer.label.includes("Book by "+until));
 }
});
test("checking first job alone cannot reduce an estimate",()=>{
 const options={on:["windows","house"],firstJob:true};
 assert.equal(estimate(home,options).applied,false);
 assert.equal(estimate(home,{...options,verified:true}).applied,true);
});
