import {useEffect,useRef} from 'react';
import {raceAudio} from './audio-session';
import {prepareNamedWinners,announceNamedWinner,winnerAnnouncementKey} from './named-winner.mjs';

const heard=new Set();
export function useNamedWinner({race,winner,enabled,demo=false,onDone,ready=true}){
  const callback=useRef(onDone);callback.current=onDone;
  const key=winnerAnnouncementKey(race||{});
  useEffect(()=>{if(race&&enabled&&raceAudio.getSnapshot().enabled)prepareNamedWinners(race,{demo});},[key,enabled,demo]);
  useEffect(()=>{
    if(!ready)return;
    let previously=heard.has(key);try{previously||=sessionStorage.getItem(key)==='1';}catch{}
    if(!race||!enabled||!Number.isInteger(winner)||winner<0||winner>5||previously||!raceAudio.getSnapshot().enabled){callback.current?.();return;}
    const stop=announceNamedWinner({audio:raceAudio,load:prepareNamedWinners(race,{demo}),winner,onDone:()=>{
      heard.add(key);if(heard.size>100)heard.delete(heard.values().next().value);
      try{sessionStorage.setItem(key,'1');}catch{}
      callback.current?.();
    }});
    return stop;
  },[key,winner,enabled,demo,ready]);
}
