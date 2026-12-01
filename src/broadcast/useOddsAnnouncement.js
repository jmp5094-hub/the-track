import {useEffect,useRef} from 'react';
import {raceAudio} from './audio-session';
import {useRaceAudio} from './AudioControls';
import clips from './voice-odds.json';
import {canStartOddsCue,oddsCueAt} from './odds-presentation.mjs';

function joinClips(ctx,atlas,cue){
  const rate=atlas.sampleRate,gap=Math.round(cue.gap*rate),parts=cue.parts.map(key=>clips[key]);
  const buffer=ctx.createBuffer(atlas.numberOfChannels,parts.reduce((n,p)=>n+Math.round(p.duration*rate),0)+gap*(parts.length-1),rate);
  for(let channel=0;channel<atlas.numberOfChannels;channel++){
    let offset=0;const output=buffer.getChannelData(channel),input=atlas.getChannelData(channel);
    for(const part of parts){const from=Math.round(part.offset*rate),length=Math.round(part.duration*rate);output.set(input.subarray(from,from+length),offset);offset+=length+gap;}
  }
  return buffer;
}
export function useOddsAnnouncement({host,starting,raceId,startTime,clock,plan}){
  const audio=useRaceAudio(),latest=useRef({}),memory=useRef({});latest.current={starting,startTime,clock,plan,audible:host&&audio.running&&audio.voiceReady};
  if(memory.current.raceId!==raceId)memory.current={raceId,seen:new Set()};
  useEffect(()=>{
    if(!host)return;
    let disposed=false,atlas,source,timer,retryAt=0,loading=false;const seen=memory.current.seen,buffers=new Map();
    const stop=()=>{source?.stop();source=null;};
    const load=()=>{if(loading||atlas||performance.now()<retryAt)return;loading=true;raceAudio.load('odds-calls').then(value=>{if(!disposed)atlas=value;}).catch(()=>{retryAt=performance.now()+2000;}).finally(()=>{loading=false;});};
    const draw=()=>{
      const o=latest.current,elapsed=(o.clock()-o.startTime)/1000,cue=oddsCueAt(o.plan,elapsed);
      const audible=o.audible&&o.starting&&elapsed<0&&document.visibilityState==='visible';
      if(!audible)stop();
      // Load during the host's waiting screen, before the Start tap.
      if(o.audible&&!atlas)load();
      if(cue){
        if(canStartOddsCue(cue,elapsed,seen)&&audible&&atlas&&raceAudio.getContext()?.state==='running'){
          seen.add(cue.key);const key=cue.parts.join('|');
          if(!buffers.has(key))buffers.set(key,joinClips(raceAudio.getContext(),atlas,cue));
          stop();source=raceAudio.playVoice(buffers.get(key),{speed:cue.speed});
        }
        // No backlog or mid-sentence restart after mute, background, or late join.
        if(elapsed-cue.time>=.3)seen.add(cue.key);
      }
      timer=requestAnimationFrame(draw);
    };
    const hide=()=>{if(document.visibilityState!=='visible')stop();};document.addEventListener('visibilitychange',hide);
    timer=requestAnimationFrame(draw);
    return()=>{disposed=true;cancelAnimationFrame(timer);stop();document.removeEventListener('visibilitychange',hide);};
  },[host,raceId,audio.generation]);
}
