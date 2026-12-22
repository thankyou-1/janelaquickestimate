import test from "node:test";
import assert from "node:assert/strict";
import {GOOD,FIX,toggleWords,startWith} from "../review-words.mjs";

test("tapping what stood out writes it, and tapping again takes it back",()=>{
  let t=toggleWords("",GOOD[0][1],true);
  assert.equal(t,GOOD[0][1]);
  t=toggleWords(t,GOOD[1][1],true);
  assert.equal(t,GOOD[0][1]+" "+GOOD[1][1]);
  assert.equal(toggleWords(t,GOOD[0][1],false),GOOD[1][1]);
});
test("the customer's own words are never touched",()=>{
  const t=toggleWords("Great with my dogs!",GOOD[0][1],true);
  assert.equal(toggleWords(t,GOOD[0][1],false),"Great with my dogs!");
  const edited=t.replace(GOOD[0][1],"I changed this one.");
  assert.equal(toggleWords(edited,GOOD[0][1],false),edited);
});
test("taking a sentence back leaves a started sentence ready to finish",()=>{
  const t=startWith(GOOD[0][1],"Before Kyle came, ");
  assert.equal(toggleWords(t,GOOD[0][1],false),"Before Kyle came, ");
});
test("a sentence starter goes at the end, ready to finish",()=>{
  assert.equal(startWith("","Before Kyle came, "),"Before Kyle came, ");
  assert.equal(startWith("Nice work.","Before Kyle came, "),"Nice work. Before Kyle came, ");
});
test("suggested words stay plain and make no promises",()=>{
  for(const [,s] of [...GOOD,...FIX])assert.ok(/[.!]$/.test(s)&&!/guarantee|warranty|promise|[\u2013\u2014]/i.test(s),s);
});
