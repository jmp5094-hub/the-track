import {useEffect} from 'react';
import {raceAudio} from './audio-session';
import {createOpeningAudio} from './opening-audio.mjs';
import voice from './voice.json';

function playEffect(buffer,level,onEnded){
  const ctx=raceAudio.getContext();if(ctx?.state!=='running')return null;
  const source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=buffer;gain.gain.value=level;
  source.connect(gain).connect(raceAudio.output('effects'));let ended=false,unregister=()=>{};
  const finish=()=>{if(ended)return;ended=true;source.disconnect();gain.disconnect();unregister();onEnded();};
  const handle={stop(){try{source.stop();}catch{}finish();}};
  unregister=raceAudio.registerStop(()=>handle.stop(),ctx);source.onended=finish;source.start();return handle;
}
const openingAudio=createOpeningAudio({audio:raceAudio,playEffect,off:voice.open,requestFrame:requestAnimationFrame,cancelFrame:cancelAnimationFrame,defer:queueMicrotask,visible:()=>document.visibilityState!=='hidden'});
export function useRaceOpening({raceId,startTime,clock=Date.now,opening=0,enabled=true}){
  useEffect(()=>openingAudio.watch({raceId,startTime,clock,opening,enabled}),[raceId,startTime,clock,opening,enabled]);
}
