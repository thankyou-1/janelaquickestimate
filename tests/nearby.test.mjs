import test from "node:test";
import assert from "node:assert/strict";
import {recommendations} from "../nearby.mjs";

const zip={"10001":[0,0],"10002":[.08,0],"10003":[.4,0],"10004":[.6,0],"10005":[.8,0]};
const rows=Object.keys(zip).reverse().map(serviceZip=>({serviceZip,rating:5,text:"Review "+serviceZip}));
test("closest three public reviews, with honest distance bands",()=>{
  assert.deepEqual(recommendations(rows,"10001",zip).map(r=>r.label),["In your ZIP area","About 5 miles away","About 30 miles away"]);
  const regional=recommendations(rows.slice(0,2),"10001",zip);
  assert.deepEqual(regional.map(r=>r.label),["In your area"]);
});
test("no local claims for distant, missing or unknown ZIPs",()=>{
  for(const origin of ["10001",undefined,"99999"]){
    const result=recommendations([rows[0],{text:"Untagged",rating:4},{rating:5} ],origin,zip);
    assert.deepEqual(result.map(r=>r.label),["Janela customer","Janela customer"]);
  }
});
