import {useEffect,useRef} from 'react';
import {raceAudio} from './audio-session';
import {useRaceAudio} from './AudioControls';
import {privateRaceNow} from '../data/private-clock.mjs';
import {createAuctionCaller,auctionCueParts} from './auction-calls.mjs';
import auctionClips from './voice-auction.json';
import oddsClips from './voice-odds.json';

function assemble(ctx,parts,buffers){
  const rate=ctx.sampleRate,gap=Math.round(rate*.025),length=parts.reduce((n,p)=>n+Math.round(p.duration*rate)+gap,0),out=ctx.createBuffer(1,length,rate);let at=0;
  for(const part of parts){const source=buffers[part.file],input=source.getChannelData(0),count=Math.round(part.duration*rate),from=part.offset*source.sampleRate;for(let i=0;i<count;i++)out.getChannelData(0)[at+i]=input[Math.min(input.length-1,Math.floor(from+i*source.sampleRate/rate))]||0;at+=count+gap;}
  return out;
}
export function useAuctionAnnouncement({race,connected,enabled=true}){
  const audio=useRaceAudio(),latest=useRef({}),director=useRef(null),raceKey=useRef(null);
  if(raceKey.current!==race.code){raceKey.current=race.code;director.current=createAuctionCaller();}
  latest.current={race,connected,active:enabled&&!race.started&&race.entryMode==='auction',audible:audio.enabled&&audio.running&&audio.voiceReady};
  useEffect(()=>{
    let disposed=false,source=null,effect=null,loading=false,retryAt=0,buffers={};
    const stop=()=>{source?.stop();source=null;if(effect){try{effect.stop();}catch{}effect.disconnect();effect=null;}};
    const load=()=>{if(loading||buffers['auction-calls']||Date.now()<retryAt)return;loading=true;Promise.all(['auction-calls','odds-calls','auction-gavel'].map(name=>raceAudio.load(name).then(buffer=>[name,buffer]))).then(entries=>{if(!disposed)buffers=Object.fromEntries(entries);}).catch(()=>{retryAt=Date.now()+2000;}).finally(()=>{loading=false;});};
    const tick=()=>{
      const o=latest.current;if(!o.active){stop();return;}load();
      const now=privateRaceNow(),audible=o.audible&&document.visibilityState==='visible'&&Boolean(buffers['auction-calls']),decision=director.current.tick(o.race.auction,now,{audible,connected:o.connected,busy:Boolean(source)});
      if(decision.stop)stop();if(!decision.cue||!audible)return;
      const cue=decision.cue,ctx=raceAudio.getContext(),parts=auctionCueParts(cue,{auction:auctionClips,odds:oddsClips},(cue.until-now)/1000);if(!parts.length||ctx?.state!=='running')return;
      const buffer=assemble(ctx,parts,buffers);source=raceAudio.playVoice(buffer,{onEnded:()=>{source=null;}});
      if(source&&cue.gavel&&audio.mix!=='caller'){const knock=ctx.createBufferSource();effect=knock;knock.buffer=buffers['auction-gavel'];knock.connect(raceAudio.output('effects'));knock.onended=()=>{knock.disconnect();if(effect===knock)effect=null;};knock.start();}
    };
    const removeStop=raceAudio.registerStop(stop,raceAudio.getContext());
    const hide=()=>{if(document.visibilityState!=='visible'){stop();director.current.tick(latest.current.race.auction,privateRaceNow(),{audible:false});}};
    document.addEventListener('visibilitychange',hide);tick();const timer=setInterval(tick,100);
    return()=>{disposed=true;clearInterval(timer);stop();removeStop();document.removeEventListener('visibilitychange',hide);};
  },[race.code,audio.generation,audio.mix]);
}
