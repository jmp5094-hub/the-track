export const soundscapeFiles={crowd:'crowd.mp3',music:'derby-race-v1.mp3',hooves:'hooves.mp3',roar:'roar.mp3',rattle:'dice-rattle.mp3',land:'dice-land.mp3',cheer:'cheer.mp3',ooh:'ooh.mp3',victory:'victory.mp3',bugle:'start-bugle.mp3',starter:'starter-shot.mp3'};
const downloads=new Map(),decoded=new WeakMap();
const getBytes=key=>{
  if(!downloads.has(key))downloads.set(key,fetch(import.meta.env.BASE_URL+'broadcast/audio/'+soundscapeFiles[key]).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();}).catch(e=>{downloads.delete(key);throw e;}));
  return downloads.get(key);
};
export const preloadSoundscape=()=>Promise.allSettled(Object.keys(soundscapeFiles).map(getBytes));
export function loadSoundscapeClip(ctx,key){
  if(!decoded.has(ctx))decoded.set(ctx,new Map());const buffers=decoded.get(ctx);
  if(!buffers.has(key))buffers.set(key,getBytes(key).then(bytes=>ctx.decodeAudioData(bytes.slice(0))).catch(error=>{buffers.delete(key);throw error;}));
  return buffers.get(key);
}
