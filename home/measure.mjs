// Same measuring as the CRM (janela-crm/src/measureHome.mjs). Change both together. No photo of the home is ever loaded here.
import {photoBox} from "./lookup.mjs";
import {guessPaving,pavedGrid,readPaving,streets} from "./paved.mjs";

const limit=(signal,ms)=>AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(ms)]):signal;
export async function measurePaving(home,signal){
  if(!home.house)return null;
  const box=photoBox(home),roads=streets(box,limit(signal,4000)),read=async()=>{const grid=await pavedGrid(box,limit(signal,8000));return readPaving({...home,roads:await roads},grid)};
  const found=await read().catch(e=>{if(signal.aborted)throw e;return read()}).catch(e=>{if(signal.aborted)throw e;return null});
  return found||guessPaving(home);
}
