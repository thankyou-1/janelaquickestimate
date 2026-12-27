import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';

process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_SERVICE_KEY='test';
process.env.TWILIO_ACCOUNT_SID='AC_test';
process.env.TWILIO_AUTH_TOKEN='test';
process.env.TWILIO_PHONE_NUMBER='+12295550100';
process.env.MY_PHONE_NUMBER='+12295550101';
const load=async name=>(await import('../netlify/functions/'+name+'.js')).handler;
const {publicKey,privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const pem=publicKey.export({type:'spki',format:'pem'});
const part=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
function token(claims={},key=privateKey){
  const now=Math.floor(Date.now()/1000);
  const head=part({alg:'RS256',kid:'k1'})+'.'+part({aud:'janela-crm',iss:'https://securetoken.google.com/janela-crm',sub:'owner',iat:now-10,exp:now+600,...claims});
  return head+'.'+crypto.sign('RSA-SHA256',Buffer.from(head),key).toString('base64url');
}
async function run(name,{auth,method='POST',body={},reply=()=>Response.json([])}={}){
  const handler=await load(name),original=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,options={})=>{
    url=String(url?.url||url);
    if(url.includes('securetoken@system'))return Response.json({k1:pem},{headers:{'Cache-Control':'max-age=3600'}});
    calls.push([options.method||'GET',url,options.body]);
    return reply(url,options);
  };
  try{
    const result=await handler({httpMethod:method,headers:auth?{'x-api-key':auth}:{},queryStringParameters:{},body:JSON.stringify(body)});
    return {...result,calls};
  }finally{globalThis.fetch=original}
}
const crmOnly=['send-sms','initiate-call','get-messages','log-call-outcome','cancel-followups',
  'create-signature-request','check-signature-status','create-estimate-view','check-estimate-view-status'];
const method=name=>/^(get|check)/.test(name)?'GET':'POST';

test('with the owner set, only the owner gets in',async()=>{
  process.env.CRM_OWNER_UID='owner';
  try{
    const stranger=crypto.generateKeyPairSync('rsa',{modulusLength:2048}).privateKey;
    const bad=[undefined,'junk',token({sub:'someone-else'}),token({exp:1}),token({aud:'other-app'}),token({iss:'x'}),token({},stranger)];
    for(const name of crmOnly){
      for(const auth of bad){
        const result=await run(name,{auth,method:method(name)});
        assert.equal(result.statusCode,401,name);
        assert.deepEqual(result.calls,[],name+' reached the network');
      }
      assert.notEqual((await run(name,{auth:token(),method:method(name)})).statusCode,401,name);
    }
  }finally{delete process.env.CRM_OWNER_UID}
});
test('without the setting everything works like before',async()=>{
  for(const name of crmOnly)assert.notEqual((await run(name,{method:method(name)})).statusCode,401,name);
  process.env.CRM_API_KEY='secret';
  try{assert.equal((await run('send-sms')).statusCode,401)}finally{delete process.env.CRM_API_KEY}
});
test('the live site already accepts the header that carries the sign-in',async()=>{
  for(const name of crmOnly){
    const result=await run(name,{method:'OPTIONS'});
    assert.equal(result.statusCode,200,name);
    assert.match(result.headers['Access-Control-Allow-Headers'],/X-Api-Key/,name);
  }
});
test('an agreement is never marked signed without its signature',async()=>{
  const body={token:'t',signatureDataUrl:'data:image/png;base64,AAAA',signerName:'Test'};
  const result=await run('submit-signature',{body,reply:(url,o)=>(o.method||'GET')==='GET'
    ?Response.json({status:'pending',client_name:'Test',document_type:'Service Agreement'})
    :JSON.parse(o.body).signature_data_url?Response.json({message:'write failed'},{status:500}):new Response(null,{status:204})});
  assert.equal(result.statusCode,500);
  assert.equal(JSON.parse(result.body).success,undefined);
  for(const [verb,,sent] of result.calls)if(verb==='PATCH')assert.ok(JSON.parse(sent).signature_data_url);
});
test('a bridged call only points to pages that exist',async()=>{
  const result=await run('initiate-call',{body:{clientPhone:'2295550123',clientId:'c'},reply:url=>Response.json(url.includes('twilio')?{sid:'CA1'}:{id:1})});
  assert.equal(result.statusCode,200);
  const sent=decodeURIComponent(String(result.calls.find(c=>c[1].includes('Calls.json'))[2]));
  const pages=[...sent.matchAll(/functions\/([a-z-]+)/g)].map(m=>m[1]);
  assert.ok(pages.length);
  for(const page of pages)assert.ok(existsSync(new URL('../netlify/functions/'+page+'.js',import.meta.url)),page+' is missing');
  assert.match(sent,/<Dial[^>]*>\+12295550123<\/Dial>/);
});
test('documents to sign open in a locked frame that cannot run code',()=>{
  const source=readFileSync(new URL('../sign.html',import.meta.url),'utf8');
  const code=source.match(/function documentFrame\([\s\S]*?\r?\n    \}/)?.[0];
  assert.ok(code,'documentFrame is missing');
  const attributes={};
  const frame=new Function('document',code+';return documentFrame("<img src=x onerror=alert(1)>","Agreement")')({createElement:()=>({style:{},setAttribute(k,v){attributes[k]=v}})});
  assert.equal(attributes.sandbox,'');
  assert.match(frame.srcdoc,/Content-Security-Policy[^>]*default-src/);
  assert.equal((source.match(/documentHtml/g)||[]).length,2,'documents must only go through documentFrame');
  assert.doesNotMatch(source,/doc-content/);
});

test('a mixed agreement requires both acknowledgements before any write',async()=>{
 const reply=(url,o)=>(o.method||'GET')==='GET'
  ?Response.json({status:'pending',client_name:'Test',document_type:'Service Agreement',document_html:'<div data-risk="glass"></div><div data-risk="wash"></div>'})
  :Response.json({status:'signed'})
 for(const acknowledgements of [undefined,[],['glass'],['wash'],['glass','wash']]){
  const result=await run('submit-signature',{reply,body:{token:'test',signerName:'Test',signatureDataUrl:'data:image/png;base64,AAAA',acknowledgements}})
  const patch=result.calls.find(([verb])=>verb==='PATCH')
  if(acknowledgements?.length===2){
   assert.equal(result.statusCode,200)
   assert.match(JSON.parse(patch[2]).document_html,/acknowledged glass,wash at/)
  }else{
   assert.equal(result.statusCode,400)
   assert.equal(patch,undefined)
  }
 }
})
