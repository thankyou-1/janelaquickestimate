import test from "node:test";
import assert from "node:assert/strict";
import {contactFields,readCard} from "../card-fields.mjs";
test("read one company card and preserve the person's name",()=>{
 const card="BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Sample Person\r\nORG:Example Co\r\nTEL:2295550101\r\nADR:;;1 Main St;Example;Georgia;31701;US\r\nEND:VCARD";
 const c=contactFields(readCard(card));
 assert.equal(c.name,"Example Co");
 assert.equal(c.contactPerson,"Sample Person");
 assert.equal(c.state,"GA");
 assert.equal(c.street,"1 Main St");
 assert.throws(()=>readCard(card+"\n"+card));
});
