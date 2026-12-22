import test from "node:test";
import assert from "node:assert/strict";
import {keepProgress,readProgress} from "../progress.mjs";
const box=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}};
const mine={step:"price",state:{facts:{sqft:2000},on:["windows","roof"]},form:{name:"Ann",phone:"2295550123"}};
test("a reload picks up where the customer was, with their jobs, name and number",()=>{
  const s=box();keepProgress(s,mine,1000);
  assert.deepEqual(readProgress(s,2000),mine);
});
test("a quote with no size yet has nothing to bring back",()=>{
  const s=box();keepProgress(s,{...mine,state:{facts:null}},1000);
  assert.equal(readProgress(s,2000),null);
});
test("an old visit starts fresh",()=>{
  const s=box();keepProgress(s,mine,0);
  assert.equal(readProgress(s,13*3600000),null);
});
test("a phone that blocks storage still gets a working page",()=>{
  const no={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}};
  assert.doesNotThrow(()=>keepProgress(no,mine,0));
  assert.equal(readProgress(no,0),null);
});
