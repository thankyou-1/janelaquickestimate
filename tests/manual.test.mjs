import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handler as cron} from '../netlify/functions/scheduled-follow-ups.js';
import {handler as queue} from '../netlify/functions/queue-followup.js';
test("a scheduled tick and old app request cannot send or queue texts",async()=>{
  const original=globalThis.fetch;
  const calls=[];
  globalThis.fetch=async (...a)=>{calls.push(a);throw Error("Network blocked")};
  try{
    assert.equal(JSON.parse((await cron({type:"schedule"})).body).sent,0);
    const result=await queue({httpMethod:"POST",headers:{},body:JSON.stringify({messages:[{client_id:"fake",body:"test"}]})});
    assert.ok([401,403,410].includes(result.statusCode));
    assert.equal(calls.length,0);
  }finally{globalThis.fetch=original}
});
