import {openingSeconds,openingTiming} from '../../functions/race-timeline.mjs';
// This clock is attached during the countdown, before the private seed/history
// arrives. Leases let the gate and race screen hand off without restarting it.
export function createOpeningAudio({audio,playEffect,off,requestFrame,cancelFrame,defer,visible=()=>true}){
  const sessions=new Map();
  function stop(s){for(const source of s.sources)source.stop();s.sources.clear();}
  function draw(s){
    s.timer=null;if(!s.owners.size)return;
    const clock=[...s.owners.values()].at(-1),elapsed=(clock()-s.startTime)/1000,snapshot=audio.getSnapshot();
    const audible=snapshot.enabled&&snapshot.running&&visible();
    if(!audible)stop(s);
    const {bugleAt,launchAt,offAt}=s.timing,endAt=launchAt+1.5;
    if(snapshot.enabled&&elapsed<endAt){
      const ctx=audio.getContext();
      if(ctx!==s.context){s.context=ctx;s.buffers=null;s.loading=false;}
      if(ctx&&!s.buffers&&!s.loading&&elapsed>=s.retryAt){
        s.loading=true;
        Promise.all(['start-bugle','starter-shot','announcer'].map(file=>audio.load(file))).then(buffers=>{if(s.context===ctx)s.buffers=buffers;}).catch(()=>{if(s.context===ctx)s.retryAt=elapsed+1;}).finally(()=>{if(s.context===ctx)s.loading=false;});
      }
    }
    for(const [index,key,time,latest] of [[0,'bugle',bugleAt,bugleAt+.65],[1,'shot',launchAt,launchAt+.4],[2,'off',offAt,launchAt+.4]]){
      if(s.seen.has(key)||elapsed<time)continue;
      if(elapsed>latest||!snapshot.enabled||!visible()||(key!=='off'&&snapshot.mix==='caller')){s.seen.add(key);continue;}
      if(!audible||!s.buffers)continue;
      let source;const ended=()=>s.sources.delete(source);
      source=key==='off'?audio.playVoice(s.buffers[index],{offset:off.offset,duration:off.duration,interrupt:false,onEnded:ended}):playEffect(s.buffers[index],key==='bugle'?.65:.62,ended);
      if(source){s.seen.add(key);s.sources.add(source);}
    }
    if(elapsed<endAt)s.timer=requestFrame(()=>draw(s));
  }
  return {watch({raceId,startTime,clock,opening,enabled=true}){
    if(!enabled||!openingSeconds({openingSeconds:opening})||!Number.isFinite(startTime))return()=>{};
    const key=String(raceId)+'@'+startTime;let s=sessions.get(key);
    if(!s){s={startTime,timing:openingTiming(opening),owners:new Map(),seen:new Set(),sources:new Set(),timer:null,retryAt:-Infinity};sessions.set(key,s);
      if(sessions.size>16)for(const [oldKey,old] of sessions)if(oldKey!==key&&!old.owners.size){sessions.delete(oldKey);break;}}
    const owner={};s.owners.set(owner,clock);if(s.timer===null)s.timer=requestFrame(()=>draw(s));
    return()=>{s.owners.delete(owner);defer(()=>{if(s.owners.size)return;if(s.timer!==null)cancelFrame(s.timer);s.timer=null;stop(s);s.buffers=null;s.context=null;s.loading=false;});};
  }};
}
