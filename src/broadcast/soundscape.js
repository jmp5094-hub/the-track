import {raceAudioPlan} from './audio-plan.mjs';
import {raceAudio} from './audio-session';
const files={crowd:'crowd.mp3',music:'derby-race-v1.mp3',hooves:'hooves.mp3',roar:'roar.mp3',rattle:'dice-rattle.mp3',land:'dice-land.mp3',cheer:'cheer.mp3',ooh:'ooh.mp3',victory:'victory.mp3',bugle:'start-bugle.mp3',starter:'starter-shot.mp3'};
const downloads=new Map();
const getBytes=key=>{
  if(!downloads.has(key))downloads.set(key,fetch(import.meta.env.BASE_URL+'broadcast/audio/'+files[key]).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();}).catch(e=>{downloads.delete(key);throw e;}));
  return downloads.get(key);
};
export const preloadSoundscape=()=>Promise.allSettled(Object.keys(files).map(getBytes));
export const loadSoundscapeClip=async(ctx,key)=>ctx.decodeAudioData((await getBytes(key)).slice(0));

export function createRaceSoundscape(ctx){
  const buffers={},loops=new Map(),shots=new Set();
  let disposed=false,wasActive=false,plan={effects:false};
  const ready=Promise.allSettled(Object.keys(files).map(async key=>{const bytes=await getBytes(key);const buffer=await ctx.decodeAudioData(bytes.slice(0));if(!disposed)buffers[key]=buffer;}));
  const stop=()=>{
    for(const {source,gain} of loops.values()){try{source.stop();}catch{}source.disconnect();gain.disconnect();}loops.clear();
    for(const source of shots){try{source.stop();}catch{}}shots.clear();wasActive=false;
  };
  const unregister=raceAudio.registerStop(stop,ctx);
  function sync(frame,options,speed=1){
    if(disposed)return;
    if(!raceAudio.ownsContext(ctx)){stop();return;}
    plan=raceAudioPlan(frame,options);
    if(!plan.active){if(wasActive||shots.size)stop();return;}
    if(!plan.effects&&shots.size){for(const source of shots){try{source.stop();}catch{}}shots.clear();}
    wasActive=true;
    for(const [key,volume] of [['crowd',plan.crowd],['music',plan.music]]){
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
  function dispose(){disposed=true;stop();unregister();}
  return {ready,sync,effect,stop,dispose};
}
