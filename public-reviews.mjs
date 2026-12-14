// Read the public collection without depending on a persistent Firestore connection.
export async function readReviews(){
  const endpoint="https://firestore.googleapis.com/v1/projects/janela-reviews/databases/(default)/documents/publicReviews?pageSize=100";
  const reviews=[];
  let token;
  do{
    const response=await fetch(endpoint+(token?"&pageToken="+encodeURIComponent(token):""),{cache:"no-store",signal:AbortSignal.timeout(7000)});
    if(!response.ok)throw Error("Public review feed unavailable");
    const page=await response.json();
    for(const doc of page.documents||[]){
      const f=doc.fields||{};
      const rating=Number(f.rating?.integerValue??f.rating?.doubleValue);
      const text=f.text?.stringValue?.trim();
      if(!text||!Number.isInteger(rating)||rating<1||rating>5)continue;
      const color=f.avatarColor?.stringValue;
      reviews.push({id:doc.name.split("/").pop(),name:f.name?.stringValue||"Anonymous",rating,text,
        createdAt:f.createdAt?.timestampValue||"",serviceZip:f.serviceZip?.stringValue,
        avatar:f.avatar?.stringValue,gender:f.gender?.stringValue,avatarColor:/^#[a-f0-9]{6}$/i.test(color)?color:undefined});
    }
    token=page.nextPageToken;
  }while(token);
  return reviews.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
