// Shared by the authoritative settlement clock, live presentation and replay.
export const TIE_BREAK_MS=12000;
// Recorded separately from dice rules so old races and replays keep their clock.
export const OPENING_SECONDS=4;
export const openingSeconds=history=>[2.4,OPENING_SECONDS].includes(history?.openingSeconds)?history.openingSeconds:0;
// The bugle finishes just before the gate release, for both recorded openings.
export function openingTiming(opening){
  const launchAt=.6+opening;
  return {bugleAt:Math.max(.1,opening-2.3),launchAt,offAt:launchAt+.04,firstRollAt:1.3+opening};
}
export function startsTieRound(rolls,index){
  return index>0&&rolls[index].phase==='tiebreak'&&(rolls[index-1].phase!=='tiebreak'||(rolls[index].tieRound||1)!==(rolls[index-1].tieRound||1));
}
export function raceTimeline(history,interval=3500){
  let time=1300+openingSeconds(history)*1000;
  const starts=history.rolls.map((roll,index)=>{if(history.engineVersion>=4&&startsTieRound(history.rolls,index))time+=TIE_BREAK_MS;const start=time;time+=interval;return start;});
  return {starts,duration:time,winningRollAt:starts.at(-1)};
}
