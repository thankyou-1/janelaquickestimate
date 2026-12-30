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
})
