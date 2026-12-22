// Keeps Kyle's copy the same as what the customer sees. Requests go one at a time, and a change updates the first one.
export function leadKeeper(post,{lead=null,saved=""}={}){
  let line=Promise.resolve(),waiting="",result;
  const has=payload=>saved===JSON.stringify(payload);
  async function deliver(payload,body){
    if(has(payload))return true;
    // Another address is another house, so it gets its own request.
    const same=lead&&JSON.parse(saved).Address===payload.Address;
    try{
      const answer=await post(same?{...payload,Lead:lead}:payload);
      lead=answer?.lead||null;saved=body;
      return true;
    }catch{return false}
  }
  return {has,kept:()=>({lead,saved}),
    send(payload){
      const body=JSON.stringify(payload);
      if(waiting!==body){
        waiting=body;
        result=line=line.then(()=>deliver(payload,body)).finally(()=>{if(waiting===body)waiting=""});
      }
      return result;
    }};
}
