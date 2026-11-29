import {privateCountdownSeconds,privateStartAt} from '../../functions/race-timing.mjs';

// Anchor display time to a fresh server response, then advance with the browser's
// monotonic timer. Device date/time settings cannot lengthen a private countdown.
export function createServerClock({wall=Date.now,tick=()=>performance.now()}={}) {
  let sample=null,lastRequest=-Infinity,lastNow=-Infinity;
  return {
    mark:()=>tick(),
    ready:()=>sample!==null,
    sync(serverNow,requestTick) {
      const received=tick();
      if(!Number.isFinite(serverNow)||serverNow<=0||!Number.isFinite(requestTick)||requestTick>received||requestTick<lastRequest)return false;
      lastRequest=requestTick;sample={serverNow,received};return true;
    },
    now() {
      if(!sample)return wall();
      lastNow=Math.max(lastNow,sample.serverNow+Math.max(0,tick()-sample.received));
      return lastNow;
    }
  };
}

export const privateRaceClock=createServerClock();
export const privateRaceNow=()=>privateRaceClock.now();

export function privateCountdownRemaining(race,now) {
  const duration=privateCountdownSeconds(race);
  return Math.max(0,Math.min(duration,Math.ceil((privateStartAt(race)-now)/1000)));
}
