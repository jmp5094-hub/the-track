import {spokenOdds} from '../data/odds-format.mjs';
import {oddsClips} from './odds-presentation.mjs';

export function withOddsVocabulary(voice,odds){
  return {...voice,...Object.fromEntries(Object.entries(odds).map(([key,clip])=>['odds_'+key,{...clip,file:'odds-calls'}]))};
}

export function pricedLead(id,multiplier,voice){
  if(!Number.isFinite(multiplier)||multiplier<=1||!voice['oddsLead'+id])return null;
  const prefix=voice['oddsLead'+id],keys=oddsClips(multiplier);
  const parts=[prefix,...keys.map(key=>voice['odds_'+key])];
  if(parts.some(p=>!p))return null;
  const gap=.012;
  return {text:`Number ${id+1}, at ${spokenOdds(multiplier)}!`,parts,gap,offset:0,duration:parts.reduce((n,p)=>n+p.duration,0)+gap*(parts.length-1)};
}

// Assemble once per race/context into one source. No mid-sentence scheduling,
// network speech generation, pitch change, or separate voices competing to play.
export function composeRaceCall(ctx,buffers,cue){
  if(!cue.parts)return buffers[cue.file||'announcer'];
  if(cue.parts.some(p=>!buffers[p.file]))return null;
  const rate=ctx.sampleRate,gap=Math.round(cue.gap*rate);
  const length=cue.parts.reduce((n,p)=>n+Math.round(p.duration*rate),0)+gap*(cue.parts.length-1);
  const joined=ctx.createBuffer(1,length,rate),out=joined.getChannelData(0);let cursor=0;
  for(const part of cue.parts){
    const source=buffers[part.file],from=Math.round(part.offset*source.sampleRate),count=Math.round(part.duration*rate),input=source.getChannelData(0);
    for(let i=0;i<count;i++)out[cursor+i]=input[from+Math.min(Math.round(i*source.sampleRate/rate),Math.round(part.duration*source.sampleRate)-1)]||0;
    cursor+=count+gap;
  }
  return joined;
}
