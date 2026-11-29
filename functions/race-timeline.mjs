// Shared by the authoritative settlement clock, live presentation and replay.
export const TIE_BREAK_MS=12000;
export function startsTieRound(rolls,index){
  return index>0&&rolls[index].phase==='tiebreak'&&(rolls[index-1].phase!=='tiebreak'||(rolls[index].tieRound||1)!==(rolls[index-1].tieRound||1));
}
export function raceTimeline(history,interval=3500){
  let time=1300;
  const starts=history.rolls.map((roll,index)=>{if(history.engineVersion>=4&&startsTieRound(history.rolls,index))time+=TIE_BREAK_MS;const start=time;time+=interval;return start;});
  return {starts,duration:time,winningRollAt:starts.at(-1)};
}
