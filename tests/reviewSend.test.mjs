import test from "node:test";
import assert from "node:assert/strict";
import {sendReview} from "../review-send.mjs";
const review={name:"Ann",rating:5,text:"Great work."};
const using=async(answer,run)=>{const real=globalThis.fetch,calls=[];globalThis.fetch=async(url,init)=>{calls.push([String(url),init]);return answer(init)};try{return {out:await run().then(v=>({ok:v}),e=>({error:e})),calls}}finally{globalThis.fetch=real}};
test("a review is stored the same way as the ones already there",async()=>{
  const {calls,out}=await using(()=>Response.json({}),()=>sendReview("publicReviews",{...review,avatar:"",serviceZip:"31601"},"abc"));
  assert.equal(out.error,undefined);
  const [write]=JSON.parse(calls[0][1].body).writes;
  assert.match(write.update.name,/^projects\/janela-reviews\/databases\/\(default\)\/documents\/publicReviews\/abc$/);
  assert.deepEqual(write.update.fields,{name:{stringValue:"Ann"},rating:{integerValue:"5"},text:{stringValue:"Great work."},avatar:{stringValue:""},serviceZip:{stringValue:"31601"}});
  assert.deepEqual(write.updateTransforms,[{fieldPath:"createdAt",setToServerValue:"REQUEST_TIME"}]);
});
test("a service that never answers ends in an error instead of Sending forever",async()=>{
  const {out}=await using(init=>new Promise((_,no)=>init.signal.addEventListener("abort",()=>no(init.signal.reason))),()=>sendReview("publicReviews",review,"abc",40));
  assert.ok(out.error);
});
test("a refused review is an error",async()=>{
  const {out}=await using(()=>Response.json({error:{status:"PERMISSION_DENIED"}},{status:403}),()=>sendReview("publicReviews",review,"abc"));
  assert.ok(out.error);
});
test("trying again after a slow one that did arrive never posts it twice",async()=>{
  const {out,calls}=await using(()=>Response.json({error:{status:"ALREADY_EXISTS"}},{status:409}),()=>sendReview("publicReviews",review,"abc"));
  assert.equal(out.error,undefined);
  assert.deepEqual(JSON.parse(calls[0][1].body).writes[0].currentDocument,{exists:false});
});
