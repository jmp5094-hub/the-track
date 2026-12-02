import {clamp,smooth,MOVE,MOVE_END} from './playback.mjs';

// Read the earned movement window, never the dice or an unrevealed outcome.
// The horse's own gallop phase keeps the rider's hands and body in rhythm.
export function jockeyMotion(frame,id,gallopPhase,reduced=false){
  const moving=!reduced&&frame.active.includes(id)&&frame.moving?.[id];
  const effort=moving?smooth(clamp((frame.into-MOVE)/.18))*smooth(clamp((MOVE_END-frame.into)/.22)):0;
  if(!effort)return {effort:0,lean:0,shoulder:0,elbow:0};
  if(frame.jumping?.[id])return {effort,lean:-.22*effort,shoulder:.24*effort,elbow:-.32*effort};
  const push=Math.sin(gallopPhase*Math.PI*2+.4);
  return {effort,lean:effort*(-.15+.065*push),shoulder:effort*(.16+.36*push),elbow:effort*(.05-.46*push)};
}
