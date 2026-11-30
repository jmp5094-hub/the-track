import {numberClips} from './odds-presentation.mjs';

// React-free timing policy: current facts only, no spoken backlog after a reconnect.
export function createAuctionCaller(){
  let previous=null,pending=null,closing=new Set(),variant=0;
  return {tick(a,now,{audible=true,connected=true,busy=false}={}){
    if(!a){previous=null;pending=null;closing.clear();return {stop:true};}
    const horse=a.currentHorseId??a.result?.horseId,lot=`${a.startedAt}:${horse}`,bid=`${a.topBid?.username||''}:${a.topBid?.amount||0}`,deadline=a.lotEndsAt;
    const old=previous,changedLot=old?.lot!==lot,changedPhase=old?.phase!==a.phase,changedBid=old?.bid!==bid,extended=old&&a.phase==='live'&&!changedLot&&deadline>old.deadline;
    let stop=changedLot||changedPhase||(a.phase==='live'&&changedBid)||extended;
    if(changedLot||extended)closing.clear();
    if(changedLot||changedPhase||changedBid||extended)pending=null;
    if(a.phase==='result'&&changedPhase&&now<a.nextLotAt-500)pending={key:'result',parts:[a.result?.winner?(variant++%2?'sold2':'sold'):(variant++%2?'unsold2':'unsold')],amount:a.result?.winner?.amount,gavel:Boolean(a.result?.winner),at:now,until:a.nextLotAt-100};
    else if(a.phase==='complete'&&changedPhase)pending={key:'field',parts:['field'],at:now,until:now+5000};
    else if(a.phase==='live'){
      if(extended&&now-a.extendedAt<2000)pending={key:'extension',parts:[variant++%2?'extension2':'extension'],at:now,until:Math.min(now+2500,deadline-100)};
      else if(changedLot&&((old&&old.phase!=='complete')||now-a.startedAt<3000))pending={key:'open',parts:[horse===0?(variant++%2?'open2':'open'):(variant++%2?'next2':'next')],at:now,until:Math.min(now+2500,deadline-500)};
      else if(changedBid&&a.topBid&&old&&!changedLot)pending={key:'bid',parts:[variant++%2?'lead2':'lead'],amount:a.topBid.amount,at:now+300,until:Math.min(now+2200,deadline-200)};
    }
    previous={lot,phase:a.phase,bid,deadline};
    if(!audible||!connected){pending=null;return {stop:true};}
    if(pending&&now>=pending.until)pending=null;
    if(pending&&now>=pending.at&&(!busy||stop)){const cue=pending;pending=null;return {stop,cue};}
    const left=deadline-now;
    if(a.phase==='live'&&left<=0)return {stop:true};
    if(a.phase==='live'&&a.topBid){
      const key=left<=2700?'twice':left<=5000?'once':left<=10000?'last':null;
      if(key&&!closing.has(key)){
        closing.add(key);
        if(!busy&&!pending&&left>(key==='twice'?1000:2000))return {stop,cue:{key,parts:[key],at:now,until:deadline-80}};
      }
    }
    return {stop};
  }};
}

export function auctionCueParts(cue,clips,availableSeconds){
  const plain=cue.parts.map(key=>({file:'auction-calls',...clips.auction[key]}));
  const numbers=Number.isFinite(cue.amount)?numberClips(cue.amount).map(key=>({file:'odds-calls',...clips.odds[key]})):[];
  const parts=[...plain,...numbers],duration=list=>list.reduce((n,p)=>n+p.duration+.025,0);
  // Never accelerate the voice or allow a large amount to spill into the next lot.
  return duration(parts)<=availableSeconds?parts:cue.key==='bid'?[]:duration(plain)<=availableSeconds?plain:[];
}
