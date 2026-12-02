import test from 'node:test';
import assert from 'node:assert/strict';
import {victoryPose,createVictoryClock,VICTORY_SECONDS} from './victory-plan.mjs';

test('victory travel moves forward continuously, decelerates to the exact portrait and never loops',()=>{
  let previous=victoryPose(0);
  for(let t=1/120;t<8;t+=1/120){const pose=victoryPose(t);assert.ok(pose.x>=previous.x&&pose.x<=0);for(const key of ['x','gait','arrive','salute'])assert.ok(Math.abs(pose[key]-previous[key])<.06,key);assert.ok(pose.scenery>=0&&pose.scenery<=1);previous=pose;}
  const finish=victoryPose(VICTORY_SECONDS);assert.equal(finish.x,0);assert.equal(finish.gait,0);assert.equal(finish.salute,0);assert.equal(finish.scenery,0);assert.equal(finish.arrive,1);assert.equal(finish.settled,true);
  assert.deepEqual(victoryPose(1000),finish);assert.deepEqual(victoryPose(0,true),finish);
  for(const t of [0,5.4])assert.ok(Math.abs(victoryPose(t+.001).x-victoryPose(t).x)<.00001,'no velocity jump at endpoints');
});
test('hidden tabs and context pauses preserve the procession position without catching up or restarting',()=>{
  const clock=createVictoryClock();assert.equal(clock.sample(100),0);assert.equal(clock.sample(150),.05);
  clock.sample(200,false);assert.equal(clock.sample(20000),.05);assert.equal(clock.sample(20050),.1);
  clock.pause();assert.equal(clock.sample(40000),.1);assert.ok(Math.abs(clock.sample(45000)-.2)<1e-9,'a stalled frame has a bounded step');
});
