import {raceAudioPlan} from './audio-plan.mjs';
import {raceAudio} from './audio-session';
import {soundscapeFiles,loadSoundscapeClip} from './soundscape-assets';
import {stadiumBed} from './stadium-bed';
import {VICTORY_CROWD} from './stadium-ambience.mjs';
export {preloadSoundscape,loadSoundscapeClip} from './soundscape-assets';

export function createRaceSoundscape(ctx,{raceKey='race'}={}){
  const buffers={},loops=new Map(),shots=new Set();
  const crowd=stadiumBed.claim(raceKey,{level:0,speed:1,offset:0});
  let disposed=false,wasActive=false,finishing=false,plan={effects:false};
  const ready=Promise.allSettled(Object.keys(soundscapeFiles).filter(key=>key!=='crowd').map(async key=>{const buffer=await loadSoundscapeClip(ctx,key);if(!disposed)buffers[key]=buffer;}));
  const stopLocal=()=>{
    for(const {source,gain} of loops.values()){try{source.stop();}catch{}source.disconnect();gain.disconnect();}loops.clear();
    for(const source of shots){try{source.stop();}catch{}}shots.clear();wasActive=false;
  };
  const stop=()=>{stopLocal();finishing=false;crowd.set({level:0});};
  const unregister=raceAudio.registerStop(stop,ctx);
  function sync(frame,options,speed=1){
    if(disposed)return;
    if(!raceAudio.ownsContext(ctx)){stop();return;}
    plan=raceAudioPlan(frame,options);
    if(!plan.active){if(wasActive||shots.size)stop();return;}
    if(!plan.effects&&shots.size){for(const source of shots){try{source.stop();}catch{}}shots.clear();}
    wasActive=true;
    crowd.set({level:finishing&&plan.effects?VICTORY_CROWD:plan.crowd,speed:finishing?1:speed,offset:frame.time});
    for(const [key,volume] of [['music',plan.music]]){
      if(!loops.has(key)&&buffers[key]&&volume>0){
        const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffers[key];source.loop=true;gain.gain.value=0;source.connect(gain).connect(raceAudio.output(key==='music'?'music':'ambience'));
        source.start(0,Math.max(0,frame.time) % source.buffer.duration);loops.set(key,{source,gain});
      }
      const loop=loops.get(key);if(loop){loop.source.playbackRate.setTargetAtTime(speed,ctx.currentTime,.06);loop.gain.gain.setTargetAtTime(volume,ctx.currentTime,.09);}
    }
  }
  function effect(kind,{duration,level=1,speed=1,pan=0,offset=0}={}){
    if(disposed||!raceAudio.ownsContext(ctx)||!plan.effects||!buffers[kind])return false;
    const seconds=Math.min(duration||buffers[kind].duration-offset,buffers[kind].duration-offset)/speed;
    if(seconds<=0)return false;
    const source=ctx.createBufferSource(),gain=ctx.createGain(),panner=ctx.createStereoPanner();
    source.buffer=buffers[kind];source.playbackRate.value=speed;panner.pan.value=Math.max(-.7,Math.min(.7,pan));
    const baseLevel={roar:.75,cheer:.85,ooh:.75,victory:.9,bugle:.65,starter:.62};
    gain.gain.setValueAtTime((baseLevel[kind]??.62)*level,ctx.currentTime);
    gain.gain.setValueAtTime(gain.gain.value,ctx.currentTime+Math.max(0,seconds-.07));gain.gain.linearRampToValueAtTime(0,ctx.currentTime+seconds);
    // Short reactions share the ducked effects bus; the continuous crowd stays on ambience.
    source.connect(gain).connect(panner).connect(raceAudio.output('effects'));shots.add(source);source.start(0,offset,seconds*speed);
    source.onended=()=>{shots.delete(source);source.disconnect();gain.disconnect();panner.disconnect();};return true;
  }
  function finish(){finishing=true;crowd.handoff();}
  function dispose(){disposed=true;stopLocal();unregister();crowd.release();}
  return {ready,sync,effect,stop,finish,dispose};
}
