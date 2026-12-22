// Lets a reload, or a look at the privacy page, come back to the same quote. It stays in this tab and is gone when the tab closes.
const KEY="quoteProgress",LASTS=12*3600000;
export function keepProgress(store,data,now=Date.now()){
  try{store.setItem(KEY,JSON.stringify({...data,at:now}))}catch{/* private browsing can refuse; the page still works */}
}
export function readProgress(store,now=Date.now()){
  try{
    const {at,...data}=JSON.parse(store.getItem(KEY));
    return now-at<LASTS&&data.state.facts?data:null;
  }catch{return null}
}
