import {courseRules,raceDistance} from '../../functions/race-rules.mjs';

// Read-only counterfactuals for commentary, never race simulation or settlement.
// Enumerate possible NEXT dice using only the last revealed state. In particular,
// don't inspect the seeded next roll or its eventual winner.
export function projectedFinishers({roll,type,condition,nextIndex,version=4,dice}) {
  const {spaces,tieSpaces,turnSpace,homeSpace}=courseRules(version);
  const positions=[...roll.positions],legs=[...(roll.legDone||Array(6).fill(false))];
  const tie=roll.phase==='tiebreak',active=roll.active||[0,1,2,3,4,5];
  const returning=['down_back','magic_dice'].includes(type);
  const rain=!tie&&type!=='magic_dice'&&condition==='rain'&&(nextIndex+1)%3===0;
  const fog=!tie&&type!=='magic_dice'&&condition==='fog'&&(nextIndex+1)%4===0;
  const mud=rain?(dice[0]<=dice[1]?0:1):-1,reverse=fog?nextIndex%dice.length:-1;
  const doubles=!tie&&!rain&&!fog&&type!=='magic_dice'&&dice.length===2&&dice[0]===dice[1];
  const moves=tie?dice.filter(n=>active.includes(n-1)).map(n=>[n-1,1]):type==='magic_dice'?[[dice[0]-1,dice[1]]]:doubles?[[dice[0]-1,2]]:dice.flatMap((n,i)=>i===mud?[]:[[n-1,i===reverse?-1:1]]);
  for(const [id,steps] of moves){
    const from=positions[id];
    if(tie)positions[id]=Math.min(tieSpaces,from+steps);
    else if(returning){
      if(legs[id])positions[id]=Math.min(turnSpace,Math.max(homeSpace,from-steps));
      else {const to=Math.max(0,from+steps);if(to>=turnSpace){legs[id]=true;positions[id]=Math.max(homeSpace,2*turnSpace-to);}else positions[id]=to;}
    }else if(type==='hurdle'){
      if(steps<0)positions[id]=Math.max(0,from+steps);
      else if(from===5){if(doubles)positions[id]=7;}
      else positions[id]=from<5&&from+steps>=5?5:Math.min(spaces,from+steps);
    }else positions[id]=Math.max(0,Math.min(spaces,from+steps));
  }
  return active.filter(id=>tie?positions[id]>=tieSpaces:returning?legs[id]&&positions[id]===homeSpace:positions[id]>=spaces);
}

const outcomes=new Map();
function diceOutcomes(count){
  if(!outcomes.has(count)){let rows=[[]];for(let i=0;i<count;i++)rows=rows.flatMap(row=>Array.from({length:6},(_,n)=>[...row,n+1]));outcomes.set(count,rows);}
  return outcomes.get(count);
}
export function nextRollChances(options){
  const {roll,type,version=4}=options;
  if(version<2)return []; // Legacy races retain their original, different rules.
  const tie=roll.phase==='tiebreak',rules=courseRules(version),magic=type==='magic_dice'&&!tie;
  const goal=tie?rules.tieSpaces:['down_back','magic_dice'].includes(type)?rules.roundTripGoal:rules.spaces;
  const count=type==='triple_dice'?3:2,max=magic?6:count;
  const active=(roll.active||[0,1,2,3,4,5]).filter(id=>{const left=goal-raceDistance(roll.positions[id],roll.legDone?.[id],type,roll.phase);return left>0&&left<=max;});
  if(!active.length)return [];
  const possible=diceOutcomes(count).map(dice=>({dice,finishers:projectedFinishers({...options,dice})}));
  return active.flatMap(id=>{
    for(let needed=1;needed<=max;needed++){
      const relevant=possible.filter(({dice})=>magic?dice[0]===id+1&&dice[1]>=needed:dice.filter(n=>n===id+1).length>=needed);
      const fewerCanFinish=!magic&&possible.some(({dice,finishers})=>dice.filter(n=>n===id+1).length<needed&&finishers.includes(id));
      if(relevant.length&&!fewerCanFinish&&relevant.every(r=>r.finishers.includes(id)))return [{id,needed,key:(magic?'magic':'need')+needed+'_'+id,magic}];
    }
    return [];
  });
}

export function finishStory({rolls,positions,winner,tieStart}){
  if(tieStart>0)return 'rolloff';
  const others=[0,1,2,3,4,5].filter(id=>id!==winner),last=positions.at(-1);
  const fromLast=positions.slice(0,-1).some(p=>p[winner]<Math.min(...others.map(id=>p[id]))&&Math.max(...p)-p[winner]>=3);
  if(fromLast)return 'comeback';
  const margin=last[winner]-Math.max(...others.map(id=>last[id]));
  if(margin<=1)return 'close';
  const wireToWire=positions.every(p=>p[winner]===Math.max(...p))&&positions[0][winner]>0;
  if(wireToWire&&margin>=3)return 'runaway';
  return null;
}

// Only public aggregate odds are accepted. Never pass individual tickets here.
export function poolOdds(pool){
  const total=Number(pool?.totalPot);
  return Array.from({length:6},(_,id)=>{const stake=Number(pool?.betsPerHorse?.[id]);return total>0&&stake>0?total/stake:null;});
}
export function privateOdds(race){
  const rows=race?.oddsView?.horses||race?.odds;
  return Array.from({length:6},(_,id)=>rows?.find(r=>r.id===id)?.odds??null);
}
