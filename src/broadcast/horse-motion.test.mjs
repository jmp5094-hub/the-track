import {test} from 'node:test';
import assert from 'node:assert/strict';
import {horseMotion,createSecondaryMotion} from './horse-motion.mjs';
import {Bone,AnimationMixer,AnimationClip,QuaternionKeyframeTrack} from 'three';
import {buildPlayback,MOVE,MOVE_END,LAND} from './playback.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';

test('horse blending only follows revealed, earned movement across all race formats and weather',()=>{
 for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type)){
  const p=buildPlayback(simulateV4(type,condition,33),3500,13,3,{},type,condition);
  for(const start of p.starts){
   const hidden=p.sample(start+LAND-.01),moving=p.sample(start+MOVE+.35);
   for(let id=0;id<6;id++){
    assert.deepEqual(horseMotion(hidden,id),{blend:0,lower:0,pitch:0});
    assert.equal(horseMotion(moving,id).blend>0,moving.active.includes(id)&&moving.moving[id]);
    assert.equal(horseMotion(moving,id,true).blend,0);
   }
  }
 }
});
test('secondary bone motion cannot accumulate when Three skips a repeated or constant clip pose',()=>{
 const bone=new Bone();bone.name='Tail';const mixer=new AnimationMixer(bone);
 const clip=new AnimationClip('rest',2,[new QuaternionKeyframeTrack('.quaternion',[0,2],[0,0,0,1,0,0,0,1])]);
 const action=mixer.clipAction(clip).play(),secondary=createSecondaryMotion([bone],[],2);
 const pose=(time,reduced=false)=>{secondary.reset();action.time=time%2;mixer.update(0);secondary.apply(time,.5,reduced);return bone.quaternion.toArray();};
 const first=pose(.5);for(let i=0;i<120;i++)assert.deepEqual(pose(.5),first);
 pose(1.1);assert.deepEqual(pose(.5),first);assert.deepEqual(pose(.5,true),[0,0,0,1]);
});
test('push-off and settle are continuous at both movement boundaries and deterministic after a seek',()=>{
 const p=buildPlayback(simulateV4('standard','sunny',33),3500,13,3,{}),start=p.starts[0],mid=p.sample(start+MOVE+.4),id=mid.moving.findIndex(Boolean);
 const pose=t=>horseMotion(p.sample(start+t),id);
 for(const edge of[MOVE-.14,MOVE,MOVE+.16,MOVE_END-.16,MOVE_END,MOVE_END+.18,MOVE_END+.23]){
  const before=pose(edge-.00001),after=pose(edge+.00001);
  for(const key of['blend','lower','pitch'])assert.ok(Math.abs(before[key]-after[key])<.0002,edge+':'+key);
 }
 assert.equal(pose(MOVE_END+.3).blend,0);assert.ok(Math.abs(pose(MOVE-.15).lower)<1e-9);
 const first=pose(MOVE+.3);pose(MOVE_END+30);assert.deepEqual(pose(MOVE+.3),first);
});
