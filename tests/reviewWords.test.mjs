import test from "node:test";
import assert from "node:assert/strict";
import {GOOD,FIX,STARTS,finished,toggleWords,startWith} from "../review-words.mjs";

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
test("a started sentence with nothing after it is never posted",()=>{
  assert.equal(finished("Kyle was great. What I noticed first was "),"Kyle was great.");
  assert.equal(finished("What I noticed first was"),"");
  assert.equal(finished("What I noticed first was."),"");
  assert.equal(finished("Before Kyle came, "+GOOD[0][1]),GOOD[0][1]);
  assert.equal(finished("Before Kyle came, What I noticed first was the shine."),"What I noticed first was the shine.");
  for(const s of STARTS)assert.equal(finished(s),"",s);
});
test("a sentence the customer finished is kept word for word",()=>{
  const t="Before Kyle came, my windows were green. If a neighbor asked me, I'd say call Kyle.";
  assert.equal(finished(t),t);
});
test("tapping another starter swaps the unfinished one",()=>{
  assert.equal(startWith("Nice work. Before Kyle came, ",STARTS[0]),"Nice work. "+STARTS[0]);
});
