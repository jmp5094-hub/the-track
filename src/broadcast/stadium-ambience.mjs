export const VICTORY_CROWD=.12;
export const CIRCLE_CROWD=.075;

// A single owned crowd loop survives the race -> victory -> circle handoff.
// Music and reactions remain local; mute/recovery still belong to the audio manager.
export function createStadiumAmbience({audio,load,schedule=setTimeout,cancel=clearTimeout}){
  let entry=null,loop=null,pending=null,timer=null,disposed=false;
  const clearTimer=()=>{cancel(timer);timer=null;};
  function stopLoop(){
    pending=null;const old=loop;loop=null;if(!old)return;
    old.unregister();try{old.source.stop();}catch{}old.source.disconnect();old.gain.disconnect();
  }
  function ramp(value,seconds=.3){
    if(!loop)return;const param=loop.gain.gain,at=loop.ctx.currentTime;
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(at);else{param.cancelScheduledValues(at);param.setValueAtTime(param.value,at);}
    param.setTargetAtTime(value,at,seconds);
  }
  function clear(){clearTimer();entry=null;stopLoop();}
  function reconcile(){
    if(disposed)return;
    const state=audio.getSnapshot();
    if(!entry||!state.enabled||!state.running||state.mix==='caller'){stopLoop();return;}
    if(loop&&!audio.ownsContext(loop.ctx))stopLoop();
    if(entry.fading)return;
    if(entry.wanted.level<=0){stopLoop();return;}
    const ctx=audio.getContext();if(!audio.ownsContext(ctx)||ctx.state!=='running')return;
    if(loop){
      if(loop.level!==entry.wanted.level){loop.level=entry.wanted.level;ramp(loop.level);}
      if(loop.speed!==entry.wanted.speed){loop.speed=entry.wanted.speed;loop.source.playbackRate.setTargetAtTime(loop.speed,ctx.currentTime,.12);}
      return;
    }
    if(pending?.ctx===ctx)return;
    const request={ctx,entry};pending=request;
    Promise.resolve().then(()=>load(ctx)).then(buffer=>{
      if(disposed||pending!==request||entry!==request.entry||entry.fading||!audio.ownsContext(ctx))return;
      pending=null;const current=audio.getSnapshot();
      if(!current.enabled||!current.running||current.mix==='caller'||entry.wanted.level<=0)return;
      const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=true;source.playbackRate.value=entry.wanted.speed;gain.gain.value=0;
      source.connect(gain).connect(audio.output('ambience'));
      loop={ctx,source,gain,level:entry.wanted.level,speed:entry.wanted.speed,unregister:audio.registerStop(stopLoop,ctx)};
      source.start(0,Math.max(0,entry.wanted.offset)%buffer.duration);ramp(loop.level,.18);
    }).catch(()=>{if(pending===request)pending=null;});
  }
  function claim(key,initial={}){
    if(entry?.key!==key)clear();else clearTimer();
    const owner=Symbol('crowd-owner');
    entry??={key,wanted:{level:0,speed:1,offset:0},leases:new Map()};
    const held=entry;held.owner=owner;held.handoff=false;held.fading=false;
    const request={wanted:{...held.wanted,...initial},handoff:false};held.leases.set(owner,request);held.wanted=request.wanted;
    // A same-race claim cancels a pending departure fade without restarting audio.
    if(loop){loop.level=held.wanted.level;ramp(loop.level);}
    reconcile();
    const owns=()=>entry===held&&held.owner===owner;
    return {
      set(values){if(entry!==held||!held.leases.has(owner))return;Object.assign(request.wanted,values);if(request.wanted.level<=0)request.handoff=false;if(owns()){held.handoff=request.handoff;reconcile();}},
      handoff(){if(!owns())return;request.handoff=held.handoff=true;held.wanted.level=VICTORY_CROWD;held.wanted.speed=1;reconcile();},
      release(){
        const active=owns();held.leases.delete(owner);if(!active)return;held.owner=null;clearTimer();
        if(held.leases.size){const [previous,request]=[...held.leases].at(-1);held.owner=previous;held.wanted=request.wanted;held.handoff=request.handoff;held.fading=false;reconcile();return;}
        if(held.handoff){timer=schedule(()=>{if(entry===held&&!held.owner)clear();},12000);return;}
        held.fading=true;ramp(0,.18);
        timer=schedule(()=>{if(entry===held&&!held.owner)clear();},750);
      },
    };
  }
  const unsubscribe=audio.subscribe(reconcile);
  return {claim,dispose(){disposed=true;clear();unsubscribe();}};
}
