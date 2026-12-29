const widget=document.createElement('aside')
widget.id='visitorChat'
widget.innerHTML=`
<button class="launch" aria-expanded="false" aria-controls="chatPanel">Chat with us</button>
<section id="chatPanel" hidden aria-label="Janela website chat">
<header><strong>Janela assistant</strong><button class="end" hidden>End chat</button><button class="hide" aria-label="Minimize chat">−</button></header>
<div class="log" role="log"></div>
<div class="typing" aria-label="Assistant typing" hidden><i></i><i></i><i></i></div>
<small role="status"></small>
<form><input aria-label="Chat message" placeholder="Ask a question…" required maxlength="800"><button>Send</button></form>
<button class="restart" hidden>Start a new chat</button>
</section>`
document.body.append(widget)
const get=q=>widget.querySelector(q)
const panel=get('section'),form=get('form'),input=get('input'),launch=get('.launch'),log=get('.log')
const storage='janela-visitor-chat'
let secret='',last='',timer,busy=false,retry,until=0,mode=''
try{secret=sessionStorage.getItem(storage)||''}catch{}
function line(role,text){
 const p=document.createElement('p')
 p.className=role
 const name=document.createElement('b')
 name.textContent={visitor:'You',team:'Janela team',assistant:'Janela assistant'}[role]
 p.append(name,text)
 log.append(p)
}
function welcome(){
 log.replaceChildren()
 line('assistant','Hi! How can I help? I can answer common questions or bring in our team.')
 get('small').textContent='Our team saves this chat. AI may help interpret questions. Please leave out sensitive details.'
}
function draw(row){
 mode=row.mode
 const latest=row.messages.at(-1)
 if(last!==latest?.id){
  if(panel.hidden&&last&&latest?.role!=='visitor')launch.textContent='New reply •'
  last=latest?.id
  log.replaceChildren()
  for(const m of row.messages)line(m.role,m.text)
  log.scrollTop=log.scrollHeight
 }
 get('.typing').hidden=!row.typing
 const closed=mode==='closed'
 get('.end').hidden=closed
 form.hidden=closed
 get('.restart').hidden=!closed
 get('small').textContent=closed?'Chat ended.':mode==='team'?'Our team has taken over.':mode==='waiting'?'Waiting for our team. You can keep typing.':'Chat saved · AI assistant'
}
async function run(action){
 if(busy||!secret)return
 clearTimeout(timer)
 busy=true
 get('form button').disabled=get('.end').disabled=true
 try{
  const res=await fetch('https://janelacrm.netlify.app/.netlify/functions/web-chat',{method:'POST',credentials:'omit',body:JSON.stringify({action,secret,...(action==='send'?retry:{})}),signal:AbortSignal.timeout(14000)})
  if(!res.ok)throw Error()
  const row=await res.json()
  if(action==='send'){
   if(input.value.trim()===retry.text)input.value=''
   retry=null
  }
  draw(row)
 }catch{
  get('.typing').hidden=true
  get('small').textContent=action==='send'?'Send unconfirmed. Retry or call 229-507-2689.':'Chat unavailable. Reopen to retry or call 229-507-2689.'
 }finally{
  busy=false
  get('form button').disabled=get('.end').disabled=false
  if(mode&&mode!=='closed'&&Date.now()<until&&!document.hidden)timer=setTimeout(()=>run('sync'),!get('.typing').hidden?1200:panel.hidden?12000:3500)
 }
}
function resume(){
 until=Date.now()+900000
 if(secret&&!document.hidden)run('sync')
}
launch.onclick=()=>{
 panel.hidden=false;launch.hidden=true;launch.textContent='Chat with us'
 launch.setAttribute('aria-expanded','true')
 resume();input.focus();log.scrollTop=log.scrollHeight
}
get('.hide').onclick=()=>{panel.hidden=true;launch.hidden=false;launch.setAttribute('aria-expanded','false');launch.focus()}
widget.onkeydown=e=>{if(e.key==='Escape')get('.hide').click()}
get('.end').onclick=()=>run('leave')
get('.restart').onclick=()=>{
 try{sessionStorage.removeItem(storage)}catch{}
 secret=last=mode='';retry=null;input.value='';form.hidden=false;get('.restart').hidden=true;welcome();input.focus()
}
form.onsubmit=e=>{
 e.preventDefault()
 const text=input.value.trim()
 if(!text||busy)return
 if(!secret){
  secret=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','')
  try{sessionStorage.setItem(storage,secret)}catch{}
 }
 if(retry?.text!==text)retry={id:crypto.randomUUID(),text}
 until=Date.now()+900000
 get('small').textContent='Sending…'
 run('send')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTimeout(timer);else if(!panel.hidden)resume()})
welcome()
