// Saves one review. It gives up after a few seconds, and trying again with the same id can never post it twice.
const PROJECT="projects/janela-reviews/databases/(default)/documents";
const typed=v=>typeof v==="number"?{integerValue:String(v)}:{stringValue:v};
export async function sendReview(collection,review,id,wait=12000){
  const res=await fetch("https://firestore.googleapis.com/v1/"+PROJECT+":commit",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.timeout(wait),
    body:JSON.stringify({writes:[{
      update:{name:`${PROJECT}/${collection}/${id}`,fields:Object.fromEntries(Object.entries(review).map(([k,v])=>[k,typed(v)]))},
      updateTransforms:[{fieldPath:"createdAt",setToServerValue:"REQUEST_TIME"}],
      currentDocument:{exists:false}
    }]})});
  if(!res.ok&&(await res.json().catch(()=>null))?.error?.status!=="ALREADY_EXISTS")throw Error("The review was not saved");
}
