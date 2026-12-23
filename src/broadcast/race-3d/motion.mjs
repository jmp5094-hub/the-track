import {MOVE,MOVE_END,LAND} from '../playback.mjs';
// Pure staging maths for the 3D style. Everything is derived from the shared race
// clock and revealed dice, so every screen, replay and seek shows the same picture.
export const SPACING=2.6;           // one board space is one horse length
export const NOSE_AHEAD=1.35;       // nose, measured from a horse's centre
export const DAYLIGHT=.65;          // gap between a horse on the last space and the wire
export const PACE=15.5;             // metres per second of ground
const RAMP=2.2,MOVING=MOVE_END-MOVE;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
export const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
// Integral of an eased launch, so the ground position never depends on frame rate.
export function ground(seconds){
  if(seconds<=0)return 0;const x=seconds/RAMP;
  return PACE*(x<1?RAMP*(x**3-x**4/2):RAMP/2+seconds-RAMP);
}
// Like a real track, the gate moves so each race finishes in front of the stand.
export const gateAt=(runFor,lap,finish)=>((finish-12*SPACING-ground(runFor))%lap+lap)%lap;
export const runPace=seconds=>ease(seconds/RAMP);
// The wire stands at the end of the last numbered space: 12, or 2 in a roll-off.
export const wireAt=goal=>(goal-1)*SPACING+NOSE_AHEAD+DAYLIGHT;
export const noseAt=position=>position*SPACING+NOSE_AHEAD;
// A roll decides the race (or forces a roll-off) once its revealed dice reach the goal.
export function finishers(roll,active,goal){return roll?active.filter(id=>roll.positions[id]>=goal):[];}
/* The winning move plays in slow motion. The race clock keeps its own time, so the
   move spills into the pause the site already holds after the result. The crossing
   itself always lands before the official end of the move. */
export function decidingMove(frame,rolls,lost=0){
  const roll=frame.revealed?rolls[frame.index]:null,field=frame.tiebreak?(roll?.active||frame.active):[0,1,2,3,4,5],goal=frame.tiePending?(frame.tiebreak?frame.tieSpaces:frame.goal):frame.goal;
  const winners=finishers(roll,field,goal);if(!winners.length)return null;
  const double=winners.some(id=>roll.positions[id]-frame.previous[id]===2),rate=double?.7:.5;
  const start=frame.time-frame.into+MOVE,length=MOVING/rate,real=frame.time-start;
  return {winners,goal,field,rate,start,length,reveal:frame.into-LAND,amount:clamp(real/length),after:Math.max(0,real-length),
    lost:lost+clamp(real,0,length)*(1-rate),lostTotal:lost+length*(1-rate)};
}
export function hop(from,to,amount,single=false){
  const n=to-from;if(Math.abs(n)!==2||single)return from+n*ease(amount);
  return from+Math.sign(n)*(ease(amount/.43)+ease((amount-.56)/.44));
}
/* Where each horse stands on the board, in spaces. Tied horses drop back to the
   roll-off start during the announcement; beaten horses fall away behind. */
export function boardPositions(frame,rolls,finish){
  const out=[],hidden=[];
  for(let id=0;id<6;id++){
    let p=frame.progress[id],gone=0;
    if(finish){
      const to=rolls[frame.index].positions[id];
      p=hop(frame.previous[id],to,finish.amount,finish.winners.includes(id));
      if(frame.tiePending){const tied=finish.winners.includes(id);if(tied)p=mix(p,0,ease((finish.after-.7)/2.8));else{gone=ease((finish.after-.5)/2.4);p=mix(p,-6,gone);}}
      if(frame.tiebreak&&!finish.field.includes(id)){p=-6;gone=1;}
    }else if(frame.tiebreak&&!frame.active.includes(id)){p=-6;gone=1;}
    out.push(p);hidden.push(gone>.97);
  }
  return {positions:out,hidden};
}
