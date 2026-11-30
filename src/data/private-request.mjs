// Keep a stalled read from blocking all future reconnect attempts. Mutations are
// never retried automatically: the next room snapshot resolves uncertain bids.
export async function privateRequest(request,timeout=8000){
  let timer;
  try{return await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('Connection interrupted. Reconnecting to the room…'),{code:'functions/unavailable'})),timeout);})]);}
  finally{clearTimeout(timer);}
}
