import {raceDistance,RACE_FORMATS,courseRules} from '../../functions/race-rules.mjs';
import {planCommentary} from './commentary.mjs';
import {raceTimeline,startsTieRound,openingSeconds,openingTiming} from '../../functions/race-timeline.mjs';
import {finishStory} from './race-insight.mjs';
// Presentation consumes settled engine history. It never rolls dice or changes results.
export const SILKS = ['#00f5ff','#ff2d55','#ffd700','#97bd88','#bf5fff','#ff8c00'];
export const PIPS = [[],[4],[0,8],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8]];
export const SPACE = 6;
export const NOSE = 1.56;
export const TRACK_FINISH = 72;
export const LEADER_START = -SPACE/2;
export const COURSE_MIN = -12;
export const COURSE_MAX = 88;
export const GO = .6;
export const FIRST_ROLL = 1.3;
export const LAND = .64;
export const VOICE = .76;
export const MOVE = 1.38;
export const MOVE_END = 2.52;
export const HURDLE_WAIT = 5;
export const HURDLE_SPACE = 6;
export const HURDLE_LAND = 7;
export function earnedHurdleJump(roll,previous,horse,type='hurdle') {
  return type==='hurdle'&&roll?.phase!=='tiebreak'&&previous[horse]===HURDLE_WAIT&&roll.positions[horse]===HURDLE_LAND&&
    roll.isDoubles===true&&roll.dice.length===2&&roll.dice.every(d=>d===horse+1)&&roll.mudDieIdx==null&&roll.fogDieIdx==null;
}
// The final cell is beyond the wire. All translation is earned by recorded dice.
const SEATS = [0,1,2,3,4,5];
const GATE = [0,0,0,0,0,0];
export const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
export const mix=(a,b,p)=>a+(b-a)*p;
export const smooth=p=>p*p*(3-2*p);
export const lane=horse=>(horse-2.5)*1.56;
export function leadersOf(positions,active=SEATS){
  const best=Math.max(...active.map(id=>positions[id]));
  return active.filter(id=>positions[id]===best);
}
export function worldAt(position,goal=12){
  return TRACK_FINISH-goal*SPACE+position*SPACE+SPACE/2;
}
export function buildPlayback(history,rollInterval,raceSpaces,tieSpaces,voice={},type='standard',condition='sunny',palette={},finalOdds=[]){
  const rolls=history?.rolls, winner=history?.winner, cycle=rollInterval/1000;
  if(!Array.isArray(rolls)||!rolls.length||!SEATS.includes(winner)||cycle<MOVE_END)return null;
  if(!rolls.every(r=>Array.isArray(r.dice)&&r.dice.length===(type==='triple_dice'?3:2)&&r.dice.every(d=>Number.isInteger(d)&&d>=1&&d<=6)&&
    Array.isArray(r.positions)&&r.positions.length===6&&r.positions.every(p=>Number.isFinite(p)&&p>=-12&&p<=24)))return null;
  const tieStart=rolls.findIndex(r=>r.phase==='tiebreak');
  if(tieStart===0)return null;
  const roundTrip=['down_back','magic_dice'].includes(type);
  const rules=courseRules(history.engineVersion),homeSpace=rules.homeSpace;
  if(history.engineVersion>=3){raceSpaces=roundTrip?rules.turnSpace:rules.spaces;tieSpaces=rules.tieSpaces;}
  const distances=r=>r.positions.map((p,id)=>raceDistance(p,Boolean(r.legDone?.[id]),type,r.phase));
  const positions=rolls.map(distances);
  const mainGoal=roundTrip?raceSpaces*2-homeSpace:raceSpaces;
  const goalAt=index=>tieStart>0&&index>=tieStart?tieSpaces:mainGoal;
  const tieActive=tieStart>0?(rolls[tieStart].active||SEATS.filter(id=>positions[tieStart-1][id]>=mainGoal||rolls.slice(tieStart).some(r=>r.moves?.some(m=>m.horse===id)))):[];
  if(tieStart>0&&!tieActive.length)return null;
  const historicalResult=positions.at(-1)[winner]<goalAt(rolls.length-1)||rolls.some(r=>r.positions.some(p=>p<(roundTrip&&r.phase!=='tiebreak'?homeSpace:0)||p>(r.phase==='tiebreak'?tieSpaces:raceSpaces)));
  const opening=openingSeconds(history),{launchAt}=openingTiming(opening);
  const starts=raceTimeline(history,rollInterval).starts.map(ms=>ms/1000);
  const end=starts.at(-1)+MOVE_END;
  const {cues,stories}=planCommentary({rolls,positions,cycle,starts,extendedTies:history.engineVersion>=4,goalAt,tieStart,tieActive,type,condition,version:history.engineVersion||1,voice,palette,finalOdds,timing:{FIRST_ROLL:starts[0],GO:launchAt,VOICE,MOVE_END,opening}});
  const lastCall=cues.at(-1);
  const winAt=Math.max(end+.15,(lastCall?.time||0)+(lastCall?.duration||0)+.3);
  const winOptions=(palette.seed??rolls[0].dice[0])%2?['winAlt'+(winner+1),'win'+(winner+1)]:['win'+(winner+1),'winAlt'+(winner+1)];
  const fallbackKey=winOptions.find(key=>voice[key]);
  const ending=finishStory({rolls,positions,winner,tieStart});
  if(ending&&voice['finish'+ending+winner])winOptions.unshift('finish'+ending+winner);
  const winKey=winOptions.find(key=>voice[key]&&!palette.recent?.includes(key))||winOptions.find(key=>voice[key]);
  const win=voice[winKey]?{...voice[winKey],key:winKey,time:winAt,kind:'winner',...(winKey!==fallbackKey&&fallbackKey?{fallback:{...voice[fallbackKey],key:fallbackKey,time:winAt,kind:'winner'}}:{})}:null;if(win)cues.push(win);
  function sample(seconds){
    const time=Math.max(0,seconds),done=time>=end;
    const index=starts.findLastIndex(start=>time>=start);
    const source=rolls[index];
    const tiebreak=tieStart>0&&index>=tieStart;
    const into=time-(starts[index]??FIRST_ROLL-cycle);
    const pendingRound=index>=0&&index+1<rolls.length&&startsTieRound(rolls,index+1)&&into>=MOVE_END-1e-8;
    const roundActive=pendingRound?rolls[index+1].active||tieActive:source?.active||tieActive;
    const active=history.engineVersion>=4&&pendingRound?roundActive:tiebreak?(source.active||tieActive):SEATS;
    const goal=goalAt(index);
    const previous=index<=0||startsTieRound(rolls,index)?GATE:positions[index-1];
    const amount=source?clamp((into-MOVE)/(MOVE_END-MOVE)):0;
    const settled=Boolean(source&&into>=MOVE_END-1e-8);
    const target=positions[index]||previous;
    const exact=settled?target:previous;
    const jumping=SEATS.map(id=>Boolean(source&&earnedHurdleJump(source,previous,id,type)));
    const progress=previous.map((from,id)=>{
      const to=target[id]??from;
      // A hurdle is one continuous leap; ordinary doubles keep their two beats.
      if(jumping[id]||to-from!==2)return mix(from,to,smooth(amount));
      return from+smooth(clamp(amount/.43))+smooth(clamp((amount-.56)/.44));
    });
    const homeFinish=roundTrip&&!tiebreak;
    const directions=progress.map(p=>homeFinish&&p>=raceSpaces?-1:1);
    const physical=progress.map(p=>homeFinish?(p<=raceSpaces?p:2*raceSpaces-p):p);
    const world=physical.map(p=>homeFinish?clamp(p,homeSpace,raceSpaces)*SPACE-SPACE/2:worldAt(clamp(p,0,goal),goal));
    const jumps=jumping.map(yes=>yes&&amount>0&&amount<1?Math.sin(Math.PI*amount)*1.3:0);
    const leaders=leadersOf(exact,active);
    const moving=progress.map((p,id)=>Boolean(source&&into>=MOVE&&into<MOVE_END&&target[id]!==previous[id]));
    const surge=moving.map((yes,id)=>yes?Math.sin(Math.PI*amount)*Math.min(1,Math.abs((target[id]??0)-previous[id])):0);
    const revealed=Boolean(source&&into>=LAND);
    const advancing=SEATS.map(id=>Boolean(revealed&&active.includes(id)&&target[id]!==previous[id]));
    const matched=SEATS.map(id=>Boolean(revealed&&active.includes(id)&&source.moves?.some(m=>m.horse===id)));
    const waiting=SEATS.map(id=>type==='hurdle'&&!tiebreak&&exact[id]===HURDLE_WAIT&&!(revealed&&jumping[id]));
    const nextLeaders=source?leadersOf(target,active):leaders;
    const prior=leadersOf(previous,active);
    const leadChange=revealed&&nextLeaders.length===1&&(prior.length>1||!prior.includes(nextLeaders[0]));
    const atWire=goal-Math.max(...active.map(id=>previous[id]))<=3||goal-Math.max(...active.map(id=>exact[id]))<=3;
    const shot=index<0?'gate':atWire?'wire':leadChange?'contest':'pack';
    const tiePending=Boolean(pendingRound);
    const lastIndex=settled?index:index-1;
    const lastRoll=lastIndex>=0?rolls[lastIndex]:null;
    const cue=cues.findLast(c=>c.time<=time&&time<c.time+c.duration);
    return {time,sceneTime:time,index,into,rolling:Boolean(source&&into<LAND),revealed,
      roll:revealed?source:null,lastRoll,lastIndex,previous,exact,progress,world,surge,moving,advancing,matched,waiting,
      active,leaders,goal,tiebreak,tiePending,tieActive:roundActive,tieRound:source?.tieRound||0,rollOffIn:tiePending?Math.max(0,Math.ceil(starts[index+1]-time)):0,shot,leadChange,settled,tieSpaces,reaction:settled?stories[index]?.reaction:null,
      type,condition,roundTrip:homeFinish,directions,jumps,jumping:jumping.map(yes=>revealed&&yes),hurdleX:worldAt(HURDLE_SPACE,goal),physical,historicalResult,formatLabel:RACE_FORMATS[type],finishX:homeFinish?homeSpace*SPACE:TRACK_FINISH,startX:homeFinish?-SPACE/2:worldAt(0,goal),
      boardEndX:homeFinish?raceSpaces*SPACE:TRACK_FINISH+SPACE,
      done,winner:done?winner:null,leaderX:Math.max(...active.map(id=>world[id])),
      opening,launchAt,firstRollAt:starts[0],launched:time>=launchAt,cue};
  }
  return {sample,cues,end,endHold:Math.max(3.4,winAt-end+Math.max(win?.duration||0,win?.fallback?.duration||0)+.6),cycle,starts,winningRollAt:starts.at(-1)};
}
export function describeRoll(roll,previous,type='standard',previousLegDone=[]){
  if(!roll)return type==='magic_dice'?'First die: horse. Second die: distance. Race out and back.':type==='triple_dice'?'Three dice move their matching horses.':'Every matching die moves its numbered horse one space.';
  const prefix=type==='magic_dice'&&roll.phase!=='tiebreak'?`Horse #${roll.dice[0]} · ${roll.dice[1]} ${roll.dice[1]===1?'space':'spaces'}.`:roll.dice.join(' and ')+'.';
  const changes=roll.positions.map((p,i)=>({id:i,delta:raceDistance(p,roll.legDone?.[i],type,roll.phase)-raceDistance(previous?.[i]??0,previousLegDone[i],type,roll.phase)})).filter(x=>x.delta!==0);
  const movement=changes.map(({id,delta})=>`#${id+1} ${delta<0?'back':'advances'} ${Math.abs(delta)}${Math.abs(delta)===1?' space':' spaces'}`).join(' · ');
  const effect=roll.mudDieIdx!=null?`Rain cancels die ${roll.mudDieIdx+1} (${roll.dice[roll.mudDieIdx]}). `:
    roll.fogDieIdx!=null?`Fog reverses die ${roll.fogDieIdx+1} (${roll.dice[roll.fogDieIdx]}). `:'';
  const events=(roll.events||[]).map(e=>`#${e.horse+1} ${e.kind==='jump'?'clears the hurdle':e.kind==='turn'?'turns for home':'needs doubles at the hurdle'}`).join(' · ');
  return `${prefix} ${effect}${events||movement||'No net change in position.'}`;
}
export function rootingHint(frame,follow,condition='sunny'){
  if(!frame)return 'Choose a horse to follow.';
  if(frame.done)return frame.winner===follow?'Your horse crossed first.':`#${frame.winner+1} crossed first. You followed #${follow+1}.`;
  if(frame.tiePending)return `Tied at the wire: ${frame.tieActive.map(i=>'#'+(i+1)).join(' + ')}. ${frame.tieSpaces}-space tiebreak next.`;
  if(!frame.active.includes(follow))return 'Your horse is out of the tiebreak. Follow one of the remaining runners.';
  const left=frame.goal-frame.exact[follow];
  if(frame.jumping?.[follow]&&!frame.settled)return frame.into<MOVE?`Double ${follow+1}s. Your horse has earned the jump.`:'Clearing the hurdle. Landing at space 7.';
  if(frame.type==='hurdle'&&!frame.tiebreak&&frame.exact[follow]===HURDLE_WAIT)return `At the hurdle: double ${follow+1}s are needed to jump.${condition!=='sunny'?' Both dice must survive the weather.':''}`;
  if(condition!=='sunny'&&!frame.tiebreak)return `Root for ${follow+1}. ${condition==='rain'?'Rain can cancel a die.':'Fog can reverse a die.'}`;
  if(frame.type==='magic_dice'&&!frame.tiebreak)return `Root for ${follow+1} on the first die. The second die sets the distance. ${left} spaces to home.`;
  if(frame.type==='triple_dice'&&left===3)return `Triple ${follow+1}s can reach the wire.`;
  if(left<=1){
    const rivals=frame.active.filter(i=>i!==follow&&frame.goal-frame.exact[i]<=2);
    const threat=rivals.find(i=>frame.goal-frame.exact[i]===2);
    return `A ${follow+1} can reach the wire.${threat!=null?` #${threat+1} needs double ${threat+1}s.`:rivals.length?` ${rivals.map(i=>'#'+(i+1)).join(' + ')} can also finish.`:''}`;
  }
  return left===2?`Double ${follow+1}s can reach the wire.`:`Root for ${follow+1}. Each matching die moves your horse one space.`;
}
// Story beats read only revealed dice and current positions, never a future result.
export function raceMoment(frame,follow,condition='sunny'){
  if(!frame)return {kind:'ready',title:'Pick your runner',detail:'Every matching die moves one space.'};
  if(frame.done)return {kind:'winner',horse:frame.winner,title:`#${frame.winner+1} takes it`,detail:'Across the wire'};
  if(frame.tiePending)return {kind:'tie',title:'Tied at the wire',detail:`${frame.tieSpaces}-space tiebreak next`};
  if(frame.rolling)return frame.waiting?.[follow]?{kind:'hurdle',horse:follow,title:`Double ${follow+1}s to jump`,detail:'Waiting right before the hurdle'}:{kind:'rolling',horse:follow,title:`Come on, ${follow+1}`,detail:'The dice are in the air'};
  if(frame.revealed&&frame.roll){
    if(frame.type==='magic_dice'&&!frame.tiebreak)return {kind:'double',horse:frame.roll.dice[0]-1,title:`#${frame.roll.dice[0]} takes ${frame.roll.dice[1]}`,detail:'First die: horse · Second die: distance'};
    const event=frame.roll.events?.find(e=>(e.kind==='jump'&&earnedHurdleJump(frame.roll,frame.previous,e.horse,frame.type))||e.kind==='turn');
    if(event)return {kind:event.kind==='jump'?'jump':'lead',horse:event.horse,title:`#${event.horse+1} ${event.kind==='jump'?(frame.settled?'clears it':frame.into>=MOVE?'over the hurdle':'double '+(event.horse+1)+'s!'):'turns for home'}`,detail:event.kind==='jump'?(frame.settled?'Landed. Back in the race.':'A matching pair from the waiting space'):'The return leg'};
    const blocked=frame.roll.events?.find(e=>e.kind==='blocked'&&e.horse===follow)||frame.roll.events?.find(e=>e.kind==='blocked');
    if(blocked)return {kind:'hurdle',horse:blocked.horse,title:`#${blocked.horse+1} needs double ${blocked.horse+1}s`,detail:'Held at the hurdle'};
    const double=frame.roll.positions.findIndex((p,id)=>raceDistance(p,frame.roll.legDone?.[id],frame.type,frame.roll.phase)-frame.previous[id]===2&&frame.roll.dice.every(d=>d===id+1));
    if(double>=0)return {kind:'double',horse:double,title:`Double ${double+1}`,detail:'Two dice. Two spaces.'};
    if(frame.settled&&frame.leadChange)return {kind:'lead',horse:frame.leaders[0],title:`#${frame.leaders[0]+1} takes the lead`,detail:'The race changes here'};
  }
  const left=frame.goal-frame.exact[follow];
  if(frame.active.includes(follow)&&(condition==='sunny'||frame.tiebreak)&&left===1)return {kind:'chance',horse:follow,title:`One ${follow+1} to the wire`,detail:'Watch for your number'};
  if(frame.active.includes(follow)&&(condition==='sunny'||frame.tiebreak)&&left===2)return {kind:'chance',horse:follow,title:`Double ${follow+1}s can finish`,detail:'Two spaces to go'};
  return {kind:'quiet',horse:follow,title:`Root for ${follow+1}`,detail:frame.index<0?'Choose your runner below':'Every roll can change the lead'};
}
export function shotAt(frame,aspect,reduced=false){
  const wide=fieldShotAt(frame,aspect);
  if(!frame.opening||reduced||frame.steady||frame.time>=frame.launchAt)return wide;
  // One continuous dolly, ending at the exact race camera before the gates open.
  // Time-based easing has zero velocity/acceleration at both ends, at any FPS.
  const travel=Math.min(2.5,frame.launchAt-.5),start=frame.launchAt-travel;
  const t=clamp((frame.time-start)/travel),ease=t*t*t*(t*(t*6-15)+10);
  const fit=Math.max(1,1.6/Math.max(.35,aspect)),x=frame.startX;
  const close={from:[x+.3+9.5*fit,1.35+2*fit,3*fit],at:[x+.3,1.35,0],fov:42};
  return {from:close.from.map((v,i)=>mix(v,wide.from[i],ease)),at:close.at.map((v,i)=>mix(v,wide.at[i],ease)),fov:mix(close.fov,wide.fov,ease)};
}
export function cameraBlend(frame,lastTime,reduced=false){
  const delta=frame.sceneTime-lastTime;
  // Never ease from an unrelated frame after a seek, tab return or first load.
  if(reduced||lastTime==null||delta<0||delta>.25||frame.time<=frame.firstRollAt)return 1;
  return 1-Math.exp(-Math.max(0,delta)*4);
}
function fieldShotAt(frame,aspect){
  if(frame.overview){
    // The host mirrors this view for the whole room. Fit every active runner,
    // including the last-place horse, without switching to a winner close-up.
    const xs=frame.active.map(id=>frame.world[id]);
    const lo=Math.min(...xs)-5,hi=Math.max(...xs)+5,center=(lo+hi)/2;
    const distance=Math.max(23,(hi-lo)/(2*Math.tan(24*Math.PI/180)*Math.max(.25,aspect)));
    return {from:[center,distance*.72,distance],at:[center,.5,0],fov:48};
  }
  const narrow=aspect<1.5;
  if(frame.shot==='wire'&&!frame.steady){
    const center=frame.finishX+(frame.roundTrip?7:-7);
    // A rotated expanded phone can be much taller than the normal race panel.
    // Preserve the finish shot's horizontal coverage instead of cropping its runners.
    const fit=Math.max(1,1.5/Math.max(.35,aspect));
    return {from:[center,.5+9.5*fit,(narrow?22:18)*fit],at:[center,.5,0],fov:narrow?51:44};
  }
  const xs=frame.active.map(id=>frame.world[id]);
  const lo=Math.min(...xs),hi=Math.max(...xs),span=Math.max(15,hi-lo+9);
  const center=(lo+hi)/2+2.5;
  const distance=Math.max(17,span/(2*Math.tan(24*Math.PI/180)*aspect));
  return {from:[center-1,Math.max(11,distance*.62),distance],at:[center,0,0],fov:48};
}
