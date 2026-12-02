import {MOVE_END} from './playback.mjs';
export const MAX_HOOF_MARKS=768;
export const MAX_HOOF_BURSTS=32;

// Contacts are sampled from the animated hoof soles, not from dice or timers.
// Pauses create nothing; seeks clear future marks; a tab return skips stale hits.
export function createHoofLedger(){
  let lastTime=null,serial=0;
  const grounded=Array(24).fill(true),lastHit=Array(24).fill(-Infinity),marks=[],bursts=[];
  function clear(){marks.length=0;bursts.length=0;serial=0;lastHit.fill(-Infinity);}
  function update(frame,feet,reduced=false){
    const delta=lastTime===null?Infinity:frame.time-lastTime,reset=delta<0;
    if(reset)clear();
    const continuous=delta>0&&delta<=.25;
    lastTime=frame.time;
    if(!continuous&&delta!==0)bursts.length=0;
    const added=[];
    feet.forEach((points,id)=>points.forEach((p,foot)=>{
      const key=id*4+foot,down=p.y<.085;
      const landing=frame.jumping?.[id]&&frame.into<MOVE_END+.24;
      const eligible=frame.active.includes(id)&&(frame.moving?.[id]||landing)&&(frame.jumps?.[id]||0)<.045;
      if(continuous&&eligible&&down&&!grounded[key]&&frame.time-lastHit[key]>.14){
        const hit={serial:serial++,time:frame.time,x:p.x,z:p.z,horse:id,foot,direction:frame.directions?.[id]||1};
        marks[hit.serial%MAX_HOOF_MARKS]=hit;added.push(hit);lastHit[key]=frame.time;
        if(!reduced){bursts.push(hit);if(bursts.length>MAX_HOOF_BURSTS)bursts.shift();}
      }
      if(!continuous||down)grounded[key]=down;else if(p.y>.13)grounded[key]=false;
    }));
    while(bursts.length&&frame.time-bursts[0].time>1)bursts.shift();
    return {added,reset,count:marks.length,serial};
  }
  return {update,marks,bursts};
}
