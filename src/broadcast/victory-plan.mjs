import {clamp,smooth} from './playback.mjs';

export const VICTORY_SECONDS=6.2;
// This is a ceremony after an official result, never another race movement.
export function victoryPose(time,reduced=false){
  const t=reduced?VICTORY_SECONDS:Math.max(0,time),travel=smooth(clamp(t/5.4));
  const arrive=smooth(clamp((t-3.2)/2.2));
  return {x:8*travel-8,travel,arrive,scenery:1-arrive,
    gait:smooth(clamp(t/.45))*(1-smooth(clamp((t-3.6)/1.8))),
    salute:smooth(clamp((t-.9)/.55))*(1-smooth(clamp((t-3.1)/.7))),
    settled:t>=VICTORY_SECONDS};
}

// Accumulate visible animation time. Returning from another app resumes the
// procession without skipping to a new pose or replaying its start.
export function createVictoryClock(){
  let elapsed=0,last=null;
  return {sample(now,visible=true){
    if(!visible){last=null;return elapsed;}
    if(last!==null)elapsed+=Math.min(.1,Math.max(0,(now-last)/1000));
    last=now;return elapsed;
  },pause(){last=null;}};
}
