import {fractionalOdds,formatOdds} from '../data/odds-format.mjs';
const amount=value=>Number.isFinite(Number(value))&&Number(value)>=0?Math.round(Number(value)*100)/100:0;
export const potLabel=value=>amount(value).toLocaleString('en-US',{maximumFractionDigits:2});
export function oddsPresentation(race){
  const horses=race.oddsView?.horses||race.odds;
  const rows=(race.horses||[]).map((name,id)=>{
    const value=horses?.find(row=>row.id===id)?.odds;
    return {id,name,odds:Number.isFinite(value)&&value>0?value:null};
  }).sort((a,b)=>(a.odds??Infinity)-(b.odds??Infinity)||a.id-b.id);
  const isAuction=race.entryMode==='auction';
  const bettingPot=amount(race.oddsView?.totalPool??race.totalPool),auctionPot=isAuction?amount(race.auction?.pot):0;
  return {ready:Array.isArray(horses),rows,bettingPot,auctionPot,isAuction,totalPot:amount(bettingPot+auctionPot)};
}
// Amounts retain cents (also used by auction bid and pot announcements).
export function numberClips(value){
  const integer=n=>{
    for(const [scale,key] of [[1e9,'billion'],[1e6,'million'],[1000,'thousand'],[100,'hundred']])if(n>=scale)return [...integer(Math.floor(n/scale)),key,...(n%scale?integer(n%scale):[])];
    return n<20||n%10===0?['n'+n]:['n'+(Math.floor(n/10)*10),'n'+n%10];
  };
  const [whole,fraction]=amount(value).toFixed(2).replace(/0+$/,'').replace(/\.$/,'').split('.');
  return [...integer(Number(whole)),...(fraction?['point',...fraction.split('').map(d=>'n'+d)]:[])];
}
export function oddsClips(multiplier){
  const odds=fractionalOdds(multiplier);
  if(!odds)return ['unbacked'];
  if(odds.numerator===0)return ['stakeReturned'];
  if(odds.numerator===odds.denominator)return ['evenMoney'];
  // Preserve the natural connection across "to". Common prices are complete
  // recordings; other whole/half prices share an intact "to one/two" ending.
  if(odds.numerator===3&&odds.denominator===1)return ['ratio3_1'];
  if(odds.numerator===5&&odds.denominator===2)return ['ratio5_2'];
  if(odds.denominator===1)return [...numberClips(odds.numerator),'toOne'];
  if(odds.denominator===2)return [...numberClips(odds.numerator),'toTwo'];
  return [...numberClips(odds.numerator),'to',...numberClips(odds.denominator)];
}
export function oddsCallPlan(presentation,clips){
  if(!presentation.ready)return [];
  const calls=[{key:'intro',text:'Final odds · Favorite to long shot',parts:['intro']},
    ...presentation.rows.map(row=>({key:'horse'+row.id,horseId:row.id,text:`#${row.id+1} ${row.name} · ${formatOdds(row.odds,'Unbacked')}`,parts:['horse'+(row.id+1),...oddsClips(row.odds)]})),
    {key:'pot',text:'Total pot · '+potLabel(presentation.totalPot),parts:['pot',...numberClips(presentation.totalPot)]}];
  if(presentation.isAuction)calls.push({key:'auctionPot',text:'Auction pot · '+potLabel(presentation.auctionPot),parts:['auction',...numberClips(presentation.auctionPot)]});
  const gap=.015;
  // Pitch-preserving tempo variants are prepared offline. No chipmunk playback,
  // network synthesis, or device-dependent speech engine during the countdown.
  let selected;
  for(const tempo of [1,1.25,1.5,1.75,2,2.25,2.5]){
    selected=calls.map(call=>{const parts=call.parts.map(key=>key+(tempo===1?'':'@'+tempo));return {...call,parts,duration:parts.reduce((sum,key)=>sum+clips[key].duration,0)+gap*(parts.length-1)};});
    if(selected.reduce((sum,c)=>sum+c.duration,0)<=18.6-.14*(calls.length-1))break;
  }
  const duration=selected.reduce((sum,c)=>sum+c.duration,0),speed=Math.max(1,duration/(18.6-.14*(calls.length-1)));
  const between=(18.6-duration/speed)/(calls.length-1);
  let time=-19.2;
  return selected.map(call=>{const cue={...call,time,speed,gap};time+=call.duration/speed+between;return cue;});
}
export const oddsCueAt=(plan,elapsed)=>elapsed>=0?null:plan.findLast(c=>elapsed>=c.time)||null;
export const canStartOddsCue=(cue,elapsed,seen)=>Boolean(cue&&!seen.has(cue.key)&&elapsed>=cue.time&&elapsed-cue.time<.3);
