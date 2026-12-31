import {test} from 'node:test'
import assert from 'node:assert/strict'
import {handler} from '../netlify/functions/lead-intake.js'
import {offerFor} from '../offers.mjs'

test('intake verifies the first visit before applying an offer and checks again at booking',async t=>{
 process.env.SUPABASE_URL='https://database.example'
 process.env.SUPABASE_SERVICE_KEY='test-only'
 let eligible=true,row={}
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const req=new Request(input,options)
  if(req.url.includes('findAddressCandidates'))return Response.json({candidates:[{attributes:{Addr_type:'PointAddress',StAddr:'123 Oak St',City:'Valdosta',RegionAbbr:'GA',Postal:'31602',DisplayY:30.84,DisplayX:-83.28}}]})
  if(req.url.includes('/neighborhood'))return Response.json({remaining:6,zone:'zone-one'})
  if(req.url.includes('first-visit'))return Response.json({eligible})
  if(req.url.includes('website_leads')){
   const body=await req.json()
   Object.assign(row,Array.isArray(body)?body[0]:body)
   return Response.json(req.headers.get('accept')?.includes('object')?{id:'test'}:[{id:'test'}])
  }
  return Response.json({})
 })
 const send=async changes=>handler({body:JSON.stringify({Phone:'2295550123','Selected Services':'Window Cleaning',firstJob:true,'Base Estimate Before Discount':'$350.00',...changes})})
 const offer=offerFor()
 const result=await send({})
 assert.equal(result.statusCode,200)
 const saved=JSON.parse(result.body)
 assert.equal(saved.promotion,offer.code)
 assert.equal(row.estimate,'$'+(350-offer.amount)+'.00')
 assert.ok(row.notes.includes(offer.label))
 const booking={Lead:saved.lead,bookOffer:offer.code,Notes:'Booking request · pending approval'}
 assert.equal((await send({...booking,bookOffer:'expired'})).statusCode,409)
 eligible=false
 assert.equal((await send(booking)).statusCode,409)
 assert.equal(JSON.parse((await send({})).body).promotion,null)
 assert.equal(row.estimate,'$350.00')
 eligible=true
 assert.equal(JSON.parse((await send({'Base Estimate Before Discount':'$300.00'})).body).promotion,null)
 const hanger={Address:'123 Oak St, Valdosta, GA 31602',via:'hanger',season:'NEIGHBOR','Base Estimate Before Discount':'$250.00'}
 assert.equal(JSON.parse((await send({...hanger,via:'card'})).body).promotion,null)
 const quote=JSON.parse((await send(hanger)).body)
 assert.equal(quote.promotion,'NEIGHBOR')
 assert.equal(row.estimate,'$200.00')
 assert.doesNotMatch(row.notes,/neighbor:/)
 assert.equal((await send({...hanger,Lead:quote.lead,bookOffer:'NEIGHBOR',Notes:'Booking request · 2027-03-01 morning Eastern · $200 pre-inspection estimate accepted, pending approval'})).statusCode,200)
 assert.match(row.notes,/Janela:neighbor:zone-one\|30\.84\|-83\.28/)
 assert.equal(row.estimate,'$200.00')
})
import {hangerOffer,qualifies} from '../offers.mjs'
test('exclusive threshold, countdown and sold out',()=>{
 assert.equal(qualifies(200,false,hangerOffer(10)),false)
 assert.equal(qualifies(200.01,false,hangerOffer(10)),true)
 assert.equal(hangerOffer(0),null)
 assert.match(hangerOffer(6).label,/6 of 10/)
 assert.doesNotMatch(hangerOffer(7).label,/remaining/)
 assert.match(hangerOffer(1).label,/Last offer/)
})
