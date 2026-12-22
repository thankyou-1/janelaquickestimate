import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_URL="https://db.test";process.env.SUPABASE_SERVICE_KEY="test";
const {handler}=await import("../netlify/functions/lead-intake.js");
async function send(alert,email=()=>Response.json({success:true})){
  const real=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init={})=>{
    url=String(url.url||url);calls.push([url,init.body]);
    if(url.startsWith("https://db.test"))return Response.json({id:7},{status:201});
    if(url.includes("owner-alerts"))return alert();
    return email(calls);
  };
  try{return {out:await handler({body:JSON.stringify({Name:"Ann",Phone:"2295550123"})}),calls}}finally{globalThis.fetch=real}
}
test("a saved website request alerts the owner's phone by id only",async()=>{
  const {out,calls}=await send(()=>Response.json({ok:true}));
  assert.equal(out.statusCode,200);
  const at=u=>calls.findIndex(c=>c[0].includes(u)),alert=calls[at("owner-alerts")];
  assert.deepEqual(JSON.parse(alert[1]),{action:"lead",id:"7"});
  assert.ok(at("db.test")<at("owner-alerts"));
  assert.ok(at("formsubmit")>=0,"the email still goes out");
});
test("a failed alert never fails the customer's request",async()=>{
  const {out,calls}=await send(()=>{throw Error("down")});
  assert.equal(JSON.parse(out.body).success,true);
  assert.ok(calls.some(c=>c[0].includes("formsubmit")));
});
test("a saved request still counts when the email service is down",async()=>{
  const {out}=await send(()=>Response.json({ok:true}),()=>{throw Error("down")});
  assert.equal(out.statusCode,200);
  assert.equal(JSON.parse(out.body).success,true);
});
test("the email does not wait for the phone alert",async()=>{
  let answer;
  const alert=new Promise(r=>{answer=()=>r(Response.json({ok:true}))});
  const {out}=await send(()=>alert,()=>{answer();return Response.json({success:true})});
  assert.equal(out.statusCode,200);
});
test("a changed quote updates the same lead, emails the new price and does not buzz the phone again",async()=>{
  const first=await send(()=>Response.json({ok:true})),{lead}=JSON.parse(first.out.body);
  assert.equal(lead.id,7);assert.ok(lead.key.length>15);
  const real=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init={})=>{calls.push([init.method,String(url.url||url),init.body]);return Response.json(String(url).startsWith("https://db.test")?{id:7}:{success:true})};
  try{
    const out=await handler({body:JSON.stringify({Name:"Ann",Phone:"2295550123","Estimated Price":"$2002.00",Lead:lead})});
    assert.equal(out.statusCode,200);
    const db=calls.filter(c=>c[1].startsWith("https://db.test"));
    assert.deepEqual(db.map(c=>c[0]),["PATCH"]);
    assert.match(db[0][1],/id=eq\.7/);
    const row=JSON.parse(db[0][2]);
    assert.equal(row.estimate,"$2002.00");assert.equal(row.imported_to_crm,false);assert.equal(row.created_at,undefined);
    assert.ok(!calls.some(c=>c[1].includes("owner-alerts")));
    assert.match(calls.find(c=>c[1].includes("formsubmit"))[2],/Updated/);
  }finally{globalThis.fetch=real}
});
test("a made-up key can never change someone else's lead",async()=>{
  const real=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init={})=>{calls.push([init.method,String(url.url||url)]);return Response.json({id:8},{status:201})};
  try{
    await handler({body:JSON.stringify({Name:"Ann",Phone:"2295550123",Lead:{id:7,key:"guess"}})});
    assert.deepEqual(calls.filter(c=>c[1].startsWith("https://db.test")).map(c=>c[0]),["POST"]);
  }finally{globalThis.fetch=real}
});
