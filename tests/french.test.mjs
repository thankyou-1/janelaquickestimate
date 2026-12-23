import test from "node:test";
import assert from "node:assert/strict";
import {estimate,leadPayload} from "../estimate.mjs";
const home={sqft:2200,stories:1,windows:20,footprint:2600,driveway:0,patio:0,walks:0,offer:{},guessed:["windows"]};
const price=more=>estimate(home,{on:["windows"],...more}).jobs[0].price;

test("French panes use the owner's own $10 price, and regular windows stay at $6",()=>{
  assert.deepEqual([price(),price({french:"none"}),price({french:"some"}),price({french:"all"})],[120,120,160,200]);
  assert.equal(price({french:"all",inside:true}),370,"cleaning inside too raises both kinds the same way");
  assert.equal(price({french:"all",stories:2}),250,"ten upstairs windows still add the ladder price");
  assert.equal(price({french:"all",windows:30}),300,"a corrected count carries through");
});
test("some is priced as half, with a wider range because nobody counted them",()=>{
  const at=french=>{const j=estimate(home,{on:["windows"],french}).jobs[0];return [j.low,j.high].map(Math.round)};
  assert.deepEqual(at("all"),[170,230]);
  assert.deepEqual(at("some"),[119,207]);
  assert.deepEqual(at("none"),[102,138]);
});
test("other jobs do not change",()=>{
  const e=french=>estimate(home,{on:["house","roof"],french}).base;
  assert.equal(e("all"),e("none"));
});
test("the owner sees how many French panes were priced, and what is still a guess",()=>{
  const lead=french=>leadPayload({estimate:estimate(home,{on:["windows"],french})});
  assert.deepEqual(["Standard Windows","French Pane Windows"].map(k=>lead("some")[k]),["10","10"]);
  assert.deepEqual(["Standard Windows","French Pane Windows"].map(k=>lead("all")[k]),["","20"]);
  assert.deepEqual(["Standard Windows","French Pane Windows"].map(k=>lead("none")[k]),["20",""]);
  assert.equal(lead("some").Notes,"Website prices: Windows $160 (10 French panes). Guessed: window count, French pane count");
  assert.equal(lead("none").Notes,"Website prices: Windows $120. Guessed: window count");
  assert.equal(lead().Notes,"Website prices: Windows $120. Guessed: window count, window type");
});
