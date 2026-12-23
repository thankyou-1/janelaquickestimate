import test from "node:test";
import assert from "node:assert/strict";
import {homeRecord} from "../netlify/functions/home-record.mjs";
import {homeFacts,lookupHome,readStories,recordFor} from "../home/lookup.mjs";
import {estimate,leadPayload,sizeFacts,withStories} from "../estimate.mjs";
const at={lat:30.8,lng:-83.5},d=.00012,ring=[[at.lng-d,at.lat-d],[at.lng+d,at.lat-d],[at.lng+d,at.lat+d],[at.lng-d,at.lat+d],[at.lng-d,at.lat-d]];
const spot=props=>({geometry:{coordinates:[at.lng,at.lat]},properties:{num_story:2,sqft:1500.4,bldheight:8,source:"P",val_struct:9,pop2amu65:3,...props}});
const ask=(features,q="lat=30.8&lng=-83.5")=>homeRecord(new Request("http://x/f?"+q),{request:async()=>Response.json({features})});
const house=(more={})=>({lat:30.8,lng:-83.5,sqft:0,lot:null,house:{area:1907,length:180},...more});

test("only sizes from property records come back, never people or values",async()=>{
  assert.deepEqual(await (await ask([spot({sqft:4210.6}),spot({source:"H"}),spot({sqft:0})])).json(),{homes:[{lat:30.8,lng:-83.5,sqft:4211}]});
  assert.equal((await ask([],"lat=0&lng=0")).status,400);
  assert.equal((await homeRecord(new Request("http://x/f?lat=30.8&lng=-83.5"),{request:async()=>{throw Error("down")}})).status,502);
});
test("the record belongs to this house, and a record service that is down changes nothing else",async()=>{
  const near={lat:at.lat,lng:at.lng+.0004,sqft:9000},mine={...at,sqft:1500};
  assert.equal(recordFor([near,mine],{ring,center:at}),mine);
  assert.equal(recordFor([near],{ring,center:at}),null);
  const home=await lookupHome(at,async url=>{if(String(url).includes("home-record"))throw Error("down");return Response.json({features:[]})});
  assert.equal(home.record,null);assert.equal(home.down,false);
});
test("only a clear one story home skips the question",()=>{
  assert.deepEqual(readStories({footprint:2757,filed:2011}),{stories:1,sure:true});
  assert.deepEqual(readStories({footprint:4446,filed:4241}),{stories:2,sure:false});
  assert.deepEqual(readStories({footprint:1900,filed:4200}),{stories:3,sure:false});
  assert.ok(homeFacts(house()).guessed.includes("stories"));
  assert.ok(!homeFacts(house({sqft:1200})).guessed.includes("stories"));
});
test("a tall home costs more to wash, and each upstairs window adds the ladder price",()=>{
  const facts=homeFacts(house({sqft:4200}),null,3),price=stories=>estimate(facts,{on:["windows","house"],stories}).jobs.map(j=>j.price);
  assert.equal(facts.windows,38);
  assert.deepEqual(price(1),[228,630]);
  assert.deepEqual(price(2),[228+19*5,788]);
  assert.deepEqual(price(3),[228+25*5,945]);
});
test("answering the stories question fixes a guessed size, and leaves one on file or typed in alone",()=>{
  const one=homeFacts(house()),three=withStories(one,3);
  assert.deepEqual([one.sqft,one.windows,three.sqft,three.windows,three.footprint],[1430,13,4291,39,1907]);
  assert.ok(!three.guessed.includes("stories"));
  assert.deepEqual([three.sqft,three.windows],[homeFacts(house(),null,3).sqft,homeFacts(house(),null,3).windows]);
  assert.equal(withStories(homeFacts(house({sqft:4200})),1).sqft,4200);
  assert.equal(withStories(homeFacts(house({sqft:2500})),2).sqft,2500);
  assert.equal(withStories(withStories(one,3),1).sqft,1430,"changing the answer goes back");
});
test("a picked size keeps its square feet and a taller home gets a smaller roof",()=>{
  const two=withStories(sizeFacts("medium"),2);
  assert.deepEqual([two.sqft,two.footprint],[2000,1300]);
  assert.ok(sizeFacts("medium").guessed.includes("stories"));
});
test("until the stories are known, the range covers one and two",()=>{
  const facts=homeFacts(house({sqft:2100})),on=["windows","house"],open=estimate(facts,{on}),one=estimate(withStories(facts,1),{on}),two=estimate(withStories(facts,2),{on});
  assert.deepEqual([open.low,open.high],[one.low,two.high]);
  assert.ok(one.high<open.high&&open.low<two.low);
  assert.ok(open.low<=open.base&&open.base<=open.high);
});
test("the owner sees how many windows are upstairs and what was only guessed",()=>{
  const lead=facts=>leadPayload({estimate:estimate(facts,{on:["windows","house"]}),choices:{stories:facts.stories}}),open=lead(homeFacts(house())),told=lead(withStories(homeFacts(house()),2));
  assert.match(open.Notes,/^Website prices: .*\. Guessed: home size, stories, window count, window type$/);
  assert.match(told.Notes,/Guessed: home size, window count, window type$/);
  assert.deepEqual([told["House Stories"],told["Standard Windows"],told["Ladder Work Windows Count"]],["2","26","13"]);
  assert.equal(open.Notes.split("\n").length,1);
});
