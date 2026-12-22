import test from "node:test";
import assert from "node:assert/strict";
import {leadKeeper} from "../lead.mjs";
const pay=(price,address="1 Oak St")=>({Name:"Ann",Phone:"2295550123",Address:address,"Estimated Price":price});
function server({fail=0}={}){
  const got=[];let n=0;
  const post=async body=>{got.push(body);if(fail-->0)throw Error("down");return {success:true,lead:{id:body.Lead?.id||++n,key:"k"}}};
  return {got,post};
}
test("changing the quote after sending updates the same request, so Kyle sees the price the customer sees",async()=>{
  const {got,post}=server(),kyle=leadKeeper(post);
  assert.equal(await kyle.send(pay("$979.00")),true);
  assert.equal(kyle.has(pay("$979.00")),true);
  assert.equal(kyle.has(pay("$2,002.00")),false,"never claims Kyle has a price that was not sent");
  await kyle.send(pay("$2,002.00"));
  assert.deepEqual(got[1].Lead,{id:1,key:"k"});
  assert.equal(got[1]["Estimated Price"],"$2,002.00");
  assert.equal(kyle.has(pay("$2,002.00")),true);
});
test("nothing is sent again when nothing changed",async()=>{
  const {got,post}=server(),kyle=leadKeeper(post);
  await Promise.all([kyle.send(pay("$979.00")),kyle.send(pay("$979.00"))]);
  await kyle.send(pay("$979.00"));
  assert.equal(got.length,1);
});
test("a change made while the first one is still going waits its turn, so there is never a second lead",async()=>{
  const {got,post}=server(),kyle=leadKeeper(post);
  await Promise.all([kyle.send(pay("$979.00")),kyle.send(pay("$2,002.00"))]);
  assert.deepEqual(got.map(g=>g.Lead?.id),[undefined,1]);
});
test("a failed send says so and can be tried again",async()=>{
  const {got,post}=server({fail:1}),kyle=leadKeeper(post);
  assert.equal(await kyle.send(pay("$979.00")),false);
  assert.equal(kyle.has(pay("$979.00")),false);
  assert.equal(await kyle.send(pay("$979.00")),true);
  assert.equal(got.length,2);
});
test("a second house is its own request and does not replace the first",async()=>{
  const {got,post}=server(),kyle=leadKeeper(post);
  await kyle.send(pay("$979.00"));await kyle.send(pay("$400.00","9 Elm St"));
  assert.equal(got[1].Lead,undefined);
});
test("what was sent is remembered across a reload",async()=>{
  const {got,post}=server(),kyle=leadKeeper(post);
  await kyle.send(pay("$979.00"));
  const again=leadKeeper(post,JSON.parse(JSON.stringify(kyle.kept())));
  assert.equal(again.has(pay("$979.00")),true);
  await again.send(pay("$979.00"));assert.equal(got.length,1);
  await again.send(pay("$500.00"));assert.equal(got[1].Lead.id,1);
});
