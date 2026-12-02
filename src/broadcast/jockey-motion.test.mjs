import {test} from 'node:test';
import assert from 'node:assert/strict';
import {jockeyMotion} from './jockey-motion.mjs';
import {buildPlayback,MOVE,MOVE_END} from './playback.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';

test('only horses earning movement urge forward, across formats, weather, hurdles and roll-offs',()=>{
 let jumps=0,blocked=0,ties=0;
 for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))for(const seed of [7,33,47]){
  const history=simulateV4(type,condition,seed),playback=buildPlayback(history,3500,13,3,{},type,condition);
  for(const start of playback.starts){const frame=playback.sample(start+MOVE+.45);
   for(let id=0;id<6;id++){const motion=jockeyMotion(frame,id,.25);assert.equal(motion.effort>0,frame.active.includes(id)&&frame.moving[id]);
    assert.ok(Number.isFinite(motion.lean)&&Number.isFinite(motion.shoulder)&&Number.isFinite(motion.elbow));
    if(frame.waiting[id]&&!frame.moving[id]){blocked++;assert.equal(motion.shoulder,0);}
    if(frame.jumping[id]&&frame.moving[id]){jumps++;assert.deepEqual(motion,jockeyMotion(frame,id,.75),'jump stays tucked instead of pumping');}
   }
   if(frame.tiebreak)ties++;
  }
 }
 assert.ok(jumps>0&&blocked>0&&ties>0);
});
test('urging eases in and out, rests at the gate and finish, and honors reduced motion',()=>{
 const p=buildPlayback(simulateV4('standard','sunny',33),3500,13,3,{}),start=p.starts[0],mid=p.sample(start+MOVE+.4),id=mid.moving.findIndex(Boolean);
 const rest=jockeyMotion(p.sample(0),id,0);assert.equal(rest.effort,0);
 for(const time of [start+MOVE-.001,start+MOVE,start+MOVE_END,p.end+1])assert.deepEqual(jockeyMotion(p.sample(time),id,.3),rest);
 for(const time of [start+MOVE+.0001,start+MOVE_END-.0001])assert.ok(jockeyMotion(p.sample(time),id,.3).effort<.000001);
 assert.deepEqual(jockeyMotion(mid,id,.3,true),rest);
 assert.notDeepEqual(jockeyMotion(mid,id,.25),jockeyMotion(mid,id,.75));
 const pose=jockeyMotion(mid,id,.25);jockeyMotion(p.sample(p.end),id,.5);assert.deepEqual(jockeyMotion(mid,id,.25),pose,'seeks and background returns do not accumulate animation state');
});
