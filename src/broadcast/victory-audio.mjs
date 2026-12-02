// A short, owned ceremony sound bed on the existing ducked audio buses.
export function playVictoryAudio({audio,load,visible=()=>!document.hidden,listen=fn=>{document.addEventListener('visibilitychange',fn);return()=>document.removeEventListener('visibilitychange',fn);},now=Date.now}){
  const state=audio.getSnapshot();
  if(!state.enabled||!state.running||state.mix==='caller'||!visible())return()=>{};
  const ctx=audio.getContext(),began=now(),sources=new Set();let stopped=false,unregister=()=>{},unlisten=()=>{};
  function stop(){if(stopped)return;stopped=true;for(const source of sources){try{source.stop();}catch{}}sources.clear();unregister();unlisten();}
  unregister=audio.registerStop(stop,ctx);unlisten=listen(()=>{if(!visible())stop();});
  Promise.all(['roar','cheer','hooves'].map(key=>load(ctx,key))).then(([roar,cheer,hooves])=>{
    if(stopped||!audio.ownsContext(ctx)||!visible()||now()-began>900){stop();return;}
    const at=ctx.currentTime;
    const play=(buffer,delay,length,level,loop=false,rate=1)=>{
      const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;source.loop=loop;source.playbackRate.value=rate;
      const end=at+delay+length;gain.gain.setValueAtTime(0,at);gain.gain.setValueAtTime(0,at+delay);gain.gain.linearRampToValueAtTime(level,at+delay+.22);gain.gain.setValueAtTime(level,Math.max(at+delay+.22,end-.7));gain.gain.linearRampToValueAtTime(0,end);
      source.connect(gain).connect(audio.output('effects'));sources.add(source);source.onended=()=>{sources.delete(source);source.disconnect();gain.disconnect();if(!sources.size)stop();};source.start(at+delay);source.stop(end);
    };
    play(roar,0,Math.min(4,roar.duration),.43);
    play(cheer,3.6,Math.min(1.48,cheer.duration),.38);
    play(hooves,.15,4.9,.22,true,.8);
  }).catch(stop);
  return stop;
}
