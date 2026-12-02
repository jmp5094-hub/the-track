import {appearanceKey} from './horse-appearance.mjs';

const prepared=new Map();
export function winnerRequest(race,demo=false){
  if(demo)return {demo:true};
  const privateCode=race._privateCode||race.code||(String(race.id||'').startsWith('private_')?race.id.slice(8):null);
  return privateCode?{privateCode}:{raceId:race.id};
}
export function prepareNamedWinners(race,{demo=false}={}){
  const body=winnerRequest(race,demo),key=JSON.stringify(body);
  if(prepared.has(key))return prepared.get(key);
  const pending=(async()=>{
    const headers={'Content-Type':'application/json'};
    if(!demo){
      const [{getApps},{getAuth}]=await Promise.all([import('firebase/app'),import('firebase/auth')]);
      const app=getApps()[0],user=app&&getAuth(app).currentUser;
      if(!user||user.isAnonymous)throw Error('Account required for commentary');
      headers.Authorization='Bearer '+await user.getIdToken();
    }
    const response=await fetch('/api/commentary',{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(55000)});
    if(!response.ok)throw Error('Named calls unavailable');
    const {clips}=await response.json();
    return clips.map(clip=>clip?{...clip,bytes:Uint8Array.from(atob(clip.audio),char=>char.charCodeAt(0)).buffer}:null);
  })().catch(()=>null);
  prepared.set(key,pending);
  if(prepared.size>24)prepared.delete(prepared.keys().next().value);
  return pending;
}

// Shared output graph preserves music ducking, mute and iPhone recovery.
export function announceNamedWinner({audio,load,winner,onDone,visible=()=>!document.hidden,subscribeVisibility=fn=>{document.addEventListener('visibilitychange',fn);return()=>document.removeEventListener('visibilitychange',fn);},now=Date.now,schedule=setTimeout,cancel=clearTimeout}){
  let ended=false,source=null,timer,buffer,decoding=false,owner;
  const until=now()+2000;
  let unsubscribe=()=>{},unlisten=()=>{};
  function done(){if(ended)return;ended=true;cancel(timer);source?.stop();unsubscribe();unlisten();onDone();}
  async function attempt(){
    if(ended)return;
    const state=audio.getSnapshot();
    if(!state.enabled||!visible()){done();return;}
    if(source){if(!state.running||!audio.ownsContext(owner))done();return;}
    if(now()>until){done();return;}
    if(!state.running||!buffer||decoding)return;
    const ctx=audio.getContext();owner=ctx;decoding=true;
    try{
      const decoded=await ctx.decodeAudioData(buffer.slice(0));
      if(ended)return;
      if(!audio.ownsContext(ctx)){decoding=false;attempt();return;}
      if(decoded.duration>12||decoded.duration<.2){done();return;}
      source=audio.playVoice(decoded,{interrupt:false,onEnded:done});
      if(source){cancel(timer);timer=schedule(done,(decoded.duration+.5)*1000);}
    }catch{done();}finally{decoding=false;}
  }
  unsubscribe=audio.subscribe(attempt);unlisten=subscribeVisibility(attempt);
  const poll=()=>{attempt();if(!ended&&!source)timer=schedule(poll,100);};
  timer=schedule(poll,100);
  Promise.resolve(load).then(clips=>{if(ended)return;buffer=clips?.[winner]?.bytes;if(!buffer){done();return;}attempt();},done);
  attempt();
  return ()=>{ended=true;cancel(timer);source?.stop();unsubscribe();unlisten();};
}
export const winnerAnnouncementKey=race=>'track-winner-voice-v1-'+appearanceKey(race);
