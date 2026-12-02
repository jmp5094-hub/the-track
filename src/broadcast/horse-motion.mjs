import {clamp,smooth,MOVE,MOVE_END} from './playback.mjs';

export function horseMotion(frame,id,reduced=false){
  if(reduced||!frame.active.includes(id)||!frame.advancing?.[id])return {blend:0,lower:0,pitch:0};
  const t=frame.into;
  const rise=smooth(clamp((t-MOVE)/.16));
  const release=1-smooth(clamp((t-(MOVE_END-.16))/.34));
  const blend=rise*release;
  const gather=smooth(clamp((t-MOVE+.14)/.14))*(1-rise);
  const settle=smooth(clamp((t-MOVE_END+.12)/.12))*(1-smooth(clamp((t-MOVE_END)/.23)));
  return {blend,lower:-.045*gather-.018*settle,pitch:-.035*gather+.018*settle};
}

export function createSecondaryMotion(tails,ears,id){
  const bones=[...tails,...ears].filter(Boolean).map(bone=>({bone,base:bone.quaternion.clone()}));
  return {
    // Three skips unchanged animation bindings. Restore the clip pose first.
    reset(){for(const {bone,base} of bones)bone.quaternion.copy(base);},
    apply(time,blend,reduced){
      for(const {bone,base} of bones)base.copy(bone.quaternion);
      if(reduced)return;
      tails.forEach((bone,i)=>bone?.rotateY(.045*(1-blend)*Math.sin(time*1.4+id*1.6-i*.65)+.085*blend*Math.sin(time*5+id*1.6-i*.65)));
      ears.forEach((bone,i)=>bone?.rotateZ(.035*Math.sin(time*.85+id+i*2.1)));
    },
  };
}
