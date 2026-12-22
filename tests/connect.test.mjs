import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {textMessage,textLink,wording} from "../connect-steps.mjs";
const kyle={person:"Kyle Brown",phone:"(229) 555-0100"};
test("the ready-made text uses whatever the person already filled in",()=>{
  assert.equal(textMessage(kyle,{}),"Hi Kyle, I just scanned your card. I'd like to ask about your services.");
  assert.equal(textMessage(kyle,{name:" Ann Lee ",services:["Window cleaning","Gutter cleaning"]}),"Hi Kyle, this is Ann Lee. I just scanned your card. I'd like a price on window cleaning and gutter cleaning.");
  assert.equal(textMessage(kyle,{services:["Window cleaning","Roof cleaning","Gutter cleaning"]}),"Hi Kyle, I just scanned your card. I'd like a price on window cleaning, roof cleaning and gutter cleaning.");
  assert.equal(textMessage(kyle,{services:["Other","Just looking for information"]}),textMessage(kyle,{}));
});
test("the text link opens on iPhone and Android with the number and message filled in",()=>{
  assert.equal(textLink("(229) 555-0100","Hi Kyle, a & b?"),"sms:+12295550100?&body=Hi%20Kyle%2C%20a%20%26%20b%3F");
  assert.equal(textLink("1-229-555-0100","x"),"sms:+12295550100?&body=x");
});
test("the last step says why to save the number",()=>{
  assert.equal(wording("shared",kyle,"Ann Lee").title,"Thanks, Ann!");
  assert.match(wording("texted",kyle).note,/know it's me/);
  assert.match(wording("skipped",kyle).title,/Keep my number/);
});
test("the page has one step per screen and every file it loads is published",()=>{
  const page=readFileSync(new URL("../connect.html",import.meta.url),"utf8"),build=readFileSync(new URL("../build.mjs",import.meta.url),"utf8");
  for(const id of ["exchange","text","keep"])assert.match(page,new RegExp(`id="${id}"[^>]*hidden`));
  assert.match(build,/"connect-steps\.mjs"/);
});
