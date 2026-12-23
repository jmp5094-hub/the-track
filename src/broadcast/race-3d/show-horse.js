import * as T from 'three';
import {letterTexture} from '../textures';
import {makeSteeds} from './steed';
import {makeRider} from './rider';
// Presents the 3D-style horse and rider through the classic winner's circle rig,
// so the runner taking a bow is the same one that crossed the wire.
export function createShowHorse(asset,appearanceSeed,id,root){
  const rig=makeSteeds(asset,letterTexture,appearanceSeed)(id),rider=makeRider(id),seat=new T.Vector3,rump=new T.Vector3,bit=[new T.Vector3,new T.Vector3];
  const joint=()=>({rotation:{z:0}}),arms=[{side:-1,upper:joint(),lower:joint()},{side:1,upper:joint(),lower:joint()}];let phase=0;
  const horse={model:rig.model,sample(time,progress,_,launched,{blend}={}){const run=blend??(launched?1:0);phase=rig.sample(time,run,0,.8);return phase;}};
  return{horse,rider:{jockey:rider.group,torso:joint(),arms,poseReins(run=0){
    root.updateMatrixWorld(true);const local=v=>root.worldToLocal(v);local(rig.at('seat',seat));local(rig.at('rump',rump));local(rig.bit(-1,bit[0]));local(rig.bit(1,bit[1]));
    rider.pose({seat,bit,rump,ph:phase,run,e:0,whip:0,wph:0,cel:Math.max(0,Math.min(1,run>.99?0:arms[1].upper.rotation.z/2.1))});
  }}};
}
