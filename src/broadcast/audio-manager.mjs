// One preference store and one active audio context/output graph for the whole site.
// In particular, no HTMLMediaElement.volume: iPhone controls that at device level.
const KEY='track-audio-v2';
const MIXES=['stadium','trackside','caller'];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export function createAudioManager({storage,createContext,loadBuffer,visible=()=>true,setSession=()=>{},schedule=setTimeout,cancel=clearTimeout}){
  const read=key=>{try{return storage?.getItem(key);}catch{return null;}};
  let saved;try{saved=JSON.parse(read(KEY));}catch{}
  const oldSound=read('tt_sound');
  let prefs={enabled:Boolean(saved?.enabled??(oldSound!==null?oldSound==='1':read('track-demo-sound')==='true')),
    mix:MIXES.includes(saved?.mix)?saved.mix:(read('track-race-mix')==='caller'?'caller':read('tt_music')==='0'||read('track-race-mix')==='trackside'?'trackside':'stadium'),
    musicLevel:Number.isFinite(saved?.musicLevel)?clamp(saved.musicLevel,0,1):.45};
  let ctx,graph,snapshot,generation=0,voiceStatus='idle',voicePromise,error=false,lobbyWanted=false,lobbySource,lobbyLoading=false,hidden=!visible(),recoverOnGesture=false;
  let checking=false,recoveryTimer=null,reconnectTimer=null,recoveryGesture=false,autoRecoveryTried=false;
  const listeners=new Set(),stoppers=new Map(),voices=new Set(),buffers=new Map();
  const status=()=>!prefs.enabled?'off':hidden?'background':error?'unavailable':checking?'restoring':recoverOnGesture?'interrupted':!ctx||ctx.state==='suspended'?'locked':ctx.state!=='running'?'interrupted':voiceStatus==='error'?'error':voiceStatus!=='ready'?'loading':'on';
  function emit(){
    const next={...prefs,generation,status:status(),running:prefs.enabled&&!hidden&&!recoverOnGesture&&ctx?.state==='running',voiceReady:voiceStatus==='ready'};
    if(!snapshot||Object.keys(next).some(k=>next[k]!==snapshot[k])){snapshot=Object.freeze(next);listeners.forEach(fn=>fn());}
  }
  function persist(){try{storage?.setItem(KEY,JSON.stringify(prefs));}catch{}}
  function ramp(node,value,time=.035){node.gain.cancelScheduledValues(ctx.currentTime);node.gain.setTargetAtTime(value,ctx.currentTime,time);}
  function mix(){
    if(!graph)return;
    const active=prefs.enabled&&!hidden&&!recoverOnGesture&&ctx.state==='running';
    // Mute at the master immediately, including already scheduled nodes.
    graph.master.gain.cancelScheduledValues(ctx.currentTime);graph.master.gain.setValueAtTime(active?.85:0,ctx.currentTime);
    const talking=voices.size>0,ready=voiceStatus==='ready';
    ramp(graph.music,ready&&prefs.mix==='stadium'?prefs.musicLevel*(talking?.13:1):0,talking?.015:.18);
    ramp(graph.ambience,ready&&prefs.mix!=='caller'?(talking?.16:.6):0,talking?.015:.18);
    ramp(graph.effects,prefs.mix!=='caller'?(talking?.28:.7):0,talking?.015:.12);
  }
  function stopVoices(){for(const source of [...voices])source.stop();}
  function silence(){stopVoices();for(const stop of stoppers.keys())stop();stopLobby();}
  function cancelRecovery(){cancel(recoveryTimer);cancel(reconnectTimer);recoveryTimer=null;reconnectTimer=null;checking=false;}
  function queueRecovery(){
    if(!prefs.enabled||hidden||checking||autoRecoveryTried||reconnectTimer!==null)return;
    reconnectTimer=schedule(()=>{reconnectTimer=null;if(prefs.enabled&&!hidden&&recoverOnGesture){autoRecoveryTried=true;restart({verify:true,gesture:false});}},0);
  }
  function verifyRecovery(owner){
    // Safari can leave resume() pending forever, or report running with a frozen
    // render clock. Check progress instead of trusting either signal alone.
    const start=owner.currentTime;let attempts=0;
    const check=()=>{
      recoveryTimer=null;if(ctx!==owner||hidden||!prefs.enabled)return;
      if(owner.state==='running'&&owner.currentTime>start+.01){
        checking=false;recoverOnGesture=false;autoRecoveryTried=false;mix();emit();syncLobby();return;
      }
      if(++attempts<6){recoveryTimer=schedule(check,250);return;}
      checking=false;recoverOnGesture=true;silence();mix();emit();
    };
    recoveryTimer=schedule(check,250);
  }
  function releaseContext(){
    cancelRecovery();
    silence();const previous=ctx;
    for(const [stop,owner] of stoppers)if(owner===previous)stoppers.delete(stop);
    ctx=null;graph=null;buffers.clear();voicePromise=null;voiceStatus='idle';lobbyLoading=false;
    // A retired context can still emit statechange / finish decoding asynchronously.
    try{if(previous?.state!=='closed')previous?.close()?.catch(()=>{});}catch{}
  }
  function context(){
    if(ctx?.state==='closed')releaseContext();
    if(!ctx){
      try{
        ctx=createContext();if(!ctx)throw Error('Audio unavailable');error=false;generation++;
        graph={master:ctx.createGain(),voice:ctx.createGain(),music:ctx.createGain(),ambience:ctx.createGain(),effects:ctx.createGain()};
        graph.master.gain.value=0;graph.music.gain.value=0;graph.ambience.gain.value=0;
        const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-2;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.003;limiter.release.value=.15;
        const voiceComp=ctx.createDynamicsCompressor();voiceComp.threshold.value=-10;voiceComp.knee.value=6;voiceComp.ratio.value=2;voiceComp.attack.value=.003;voiceComp.release.value=.12;
        graph.voice.gain.value=1.25;graph.voice.connect(voiceComp).connect(graph.master);
        for(const key of ['music','ambience','effects'])graph[key].connect(graph.master);
        graph.master.connect(limiter).connect(ctx.destination);
        const owner=ctx;
        ctx.addEventListener('statechange',()=>{
          if(ctx!==owner)return;
          if(ctx.state!=='running'){recoverOnGesture=true;silence();queueRecovery();}
          mix();emit();syncLobby();
        });
        emit();
      }catch{error=true;emit();return null;}
    }
    return ctx;
  }
  function load(file){
    const c=context();if(!c)return Promise.reject(Error('Audio unavailable'));
    if(!buffers.has(file)){
      const pending=loadBuffer(c,file).catch(e=>{if(buffers.get(file)===pending)buffers.delete(file);throw e;});
      buffers.set(file,pending);
    }
    return buffers.get(file);
  }
  function prepare(){
    const owner=context();if(!owner)return Promise.resolve(false);
    if(!voicePromise){
      voiceStatus='loading';emit();
      voicePromise=Promise.all(['announcer','gate-intro','race-calls-v2','race-story','format-calls','tie-rolloff'].map(load)).then(()=>{if(ctx!==owner)return false;voiceStatus='ready';mix();emit();syncLobby();return true;},()=>{if(ctx!==owner)return false;voicePromise=null;voiceStatus='error';mix();emit();return false;});
    }
    return voicePromise;
  }
  function resume(primeOutput=false){
    if(!prefs.enabled||hidden)return;
    const c=context();if(!c)return;
    try{setSession();}catch{}
    if(c.state==='running'&&!primeOutput){prepare();mix();emit();syncLobby();return;}
    // This call happens synchronously inside the tap, before fetching/decoding.
    // Even a newly created context can report running before its output is unlocked.
    try{const resumed=c.resume();Promise.resolve(resumed).then(()=>{if(ctx!==c)return;mix();emit();syncLobby();},()=>{if(ctx!==c)return;mix();emit();});}catch{emit();}
    // A silent buffer primes Web Audio on older iOS releases, never a media element.
    try{const prime=c.createBufferSource();prime.buffer=c.createBuffer(1,1,c.sampleRate);prime.connect(graph.master);prime.onended=()=>prime.disconnect();prime.start();}catch{}
    prepare();mix();emit();
  }
  // Call inside the host's Start tap (or an explicit unmute), before awaiting
  // network work. A browser may report "running" after losing its audio route.
  function restart({verify=recoverOnGesture,gesture=true}={}){
    hidden=!visible();if(!prefs.enabled||hidden)return;
    // touchend, click and a host Start handler can belong to the same tap.
    if(checking&&gesture&&recoveryGesture){resume(true);return;}
    if(ctx)releaseContext();else cancelRecovery();
    recoverOnGesture=verify;checking=verify;recoveryGesture=gesture;
    resume(true);if(verify&&ctx)verifyRecovery(ctx);else if(!ctx){checking=false;emit();}
  }
  // Automatic foreground recovery gets the first attempt. A genuine tap can
  // replace a blocked attempt synchronously, without toggling the preference off.
  function recover(){hidden=!visible();if(!prefs.enabled||hidden)return;if(recoverOnGesture)restart();else resume();}
  function setEnabled(enabled){const wasEnabled=prefs.enabled;prefs={...prefs,enabled:Boolean(enabled)};persist();if(!enabled){cancelRecovery();silence();}mix();emit();if(enabled){if(wasEnabled)recover();else restart();}}
  function setMix(value){if(!MIXES.includes(value))return;prefs={...prefs,mix:value};persist();mix();emit();syncLobby();}
  function setMusicLevel(value){prefs={...prefs,musicLevel:clamp(Number(value)||0,0,1)};persist();mix();emit();}
  function playVoice(buffer,{offset=0,duration=buffer.duration-offset,speed=1,onEnded,interrupt=true}={}){
    if(!prefs.enabled||hidden||recoverOnGesture||ctx?.state!=='running'||duration<=0)return null;
    if(!interrupt&&voices.size)return null;
    // One caller at a time across countdowns, race transitions and replays.
    stopVoices();const source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=speed;source.connect(graph.voice);
    let ended=false,cancelled=false;const finish=()=>{if(ended)return;ended=true;voices.delete(handle);source.disconnect();mix();if(!cancelled)onEnded?.();};
    const handle={stop(){cancelled=true;try{source.stop();}catch{}finish();}};
    voices.add(handle);source.onended=finish;mix();source.start(0,offset,duration);return handle;
  }
  function stopLobby(){if(lobbySource){try{lobbySource.stop();}catch{}lobbySource.disconnect();lobbySource=null;}}
  function syncLobby(){
    if(!lobbyWanted||!snapshot.running||!snapshot.voiceReady||prefs.mix!=='stadium'){stopLobby();return;}
    if(lobbySource||lobbyLoading)return;
    const owner=ctx;lobbyLoading=true;load('pulse').then(buffer=>{
      if(ctx!==owner)return;
      if(!lobbyWanted||!snapshot.running||!snapshot.voiceReady||prefs.mix!=='stadium')return;
      const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=true;gain.gain.value=.075;
      source.connect(gain).connect(graph.music);source.onended=()=>gain.disconnect();lobbySource=source;source.start();
    }).catch(()=>{}).finally(()=>{if(ctx===owner)lobbyLoading=false;});
  }
  function background(){cancelRecovery();hidden=true;recoverOnGesture=true;autoRecoveryTried=false;mix();emit();silence();}
  function visibilityChanged(){
    if(!visible()){background();return;}
    const returning=hidden;hidden=false;
    if(prefs.enabled&&(returning||recoverOnGesture)&&!checking&&!autoRecoveryTried){autoRecoveryTried=true;restart({verify:true,gesture:false});}
    else if(prefs.enabled&&!recoverOnGesture)resume();
    mix();emit();
  }
  function reloadPreferences(){let next;try{next=JSON.parse(read(KEY));}catch{}if(!next)return;
    prefs={enabled:Boolean(next.enabled),mix:MIXES.includes(next.mix)?next.mix:'trackside',musicLevel:clamp(Number(next.musicLevel)||0,0,1)};
    if(!prefs.enabled){cancelRecovery();silence();}mix();emit();syncLobby();
  }
  emit();
  return {getSnapshot:()=>snapshot,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},getContext:context,
    ownsContext:owner=>Boolean(owner&&owner===ctx&&owner.state!=='closed'),
    output(channel='effects'){context();return graph?.[channel];},registerStop(fn,owner){stoppers.set(fn,owner);return()=>stoppers.delete(fn);},
    setEnabled,setMix,setMusicLevel,resume,restart,recover,prepare,load,playVoice,background,visibilityChanged,reloadPreferences,
    setLobby(wanted){lobbyWanted=wanted;if(wanted&&prefs.enabled)prepare();syncLobby();},
    toggle(){if(!prefs.enabled||['locked','interrupted','restoring','background','error','unavailable'].includes(status()))setEnabled(true);else setEnabled(false);}};
}
