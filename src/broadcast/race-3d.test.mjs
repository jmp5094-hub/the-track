import {test} from 'node:test';
import assert from 'node:assert/strict';
import {simulateV4} from '../../functions/race-rules.mjs';
import {buildPlayback,MOVE,MOVE_END} from './playback.mjs';
import {decidingMove,boardPositions,wireAt,noseAt,ground,gateAt,PACE} from './race-3d/motion.mjs';

const play=(condition,seed)=>{const history={...simulateV4('standard',condition,seed),openingSeconds:4};return{history,run:buildPlayback(history,3500,13,3,{},'standard',condition)};};
const stage=(run,rolls,time)=>{const frame=run.sample(time),move=decidingMove(frame,rolls);return{frame,move,...boardPositions(frame,rolls,move)};};

test('the wire stands at the end of the last space: waiting there is short of it, the next space is through it',()=>{
  for(const goal of [13,3]){assert.ok(noseAt(goal-1)<wireAt(goal));assert.ok(noseAt(goal)>wireAt(goal)+1);}
});
test('only recorded finishers cross, and they are through before the official result in every weather',()=>{
  let ties=0,doubles=0;
  for(const condition of ['sunny','rain','fog'])for(let seed=0;seed<700;seed++){
    const {history,run}=play(condition,seed),{rolls}=history;
    rolls.forEach((roll,index)=>{
      const start=run.starts[index],goal=roll.phase==='tiebreak'?3:13,field=roll.phase==='tiebreak'?roll.active:[0,1,2,3,4,5],through=field.filter(id=>roll.positions[id]>=goal);
      const before=stage(run,rolls,start+.3);assert.equal(before.move,null,'dice still rolling must not reveal a finish');
      const end=stage(run,rolls,start+MOVE_END-.001);
      for(const id of field)assert.equal(noseAt(end.positions[id])>=wireAt(goal),through.includes(id),`${condition}/${seed} roll ${index} horse ${id+1}`);
      if(!through.length)return;
      if(through.length>1){ties++;assert.notEqual(index,rolls.length-1);}else assert.equal(through[0],history.winner);
      if(end.move.rate===.7)doubles++;
      for(let t=MOVE;t<MOVE_END;t+=.12){const now=stage(run,rolls,start+t);for(const id of field)if(!through.includes(id))assert.ok(noseAt(now.positions[id])<wireAt(goal));}
    });
  }
  assert.ok(ties>10&&doubles>10);
});
test('horses rest on their recorded spaces between rolls',()=>{
  const {history,run}=play('fog',11);
  history.rolls.slice(0,-1).forEach((roll,i)=>{const now=stage(run,history.rolls,run.starts[i]+3);if(!now.move)assert.deepEqual(now.positions,roll.positions);});
});
test('a roll-off restarts only the tied horses, with beaten runners out of the picture',()=>{
  let seen=0;
  for(let seed=0;seed<400&&seen<5;seed++){
    const {history,run}=play('sunny',seed),index=history.rolls.findIndex(r=>r.phase==='tiebreak');if(index<0)continue;seen++;
    const now=stage(run,history.rolls,run.starts[index]-.5),active=history.rolls[index].active;
    assert.equal(now.frame.tiePending,true);for(let id=0;id<6;id++){assert.equal(now.hidden[id],!active.includes(id));if(active.includes(id))assert.ok(Math.abs(now.positions[id])<1e-9);}
  }
  assert.equal(seen,5);
});
test('the course moves by the race clock alone, with no jump at launch',()=>{
  assert.equal(ground(-5),0);assert.equal(ground(0),0);let last=0;
  for(let t=.05;t<8;t+=.05){const next=ground(t);assert.ok(next>=last&&next-last<=PACE*.05+1e-6);last=next;}
});

test('the gate is placed so races of any length end in front of the stand',()=>{
  const lap=2*230+2*Math.PI*74,stand=230;
  for(const condition of ['sunny','rain','fog'])for(let seed=0;seed<300;seed++){
    const {history,run}=play(condition,seed),launch=run.sample(-1).launchAt,end=run.end,gate=gateAt(end-launch,lap,118);
    assert.ok(gate>=0&&gate<lap);
    // Slow motion on the deciding rolls costs a little ground; add it all up.
    let lost=0;history.rolls.forEach((r,i)=>{const move=decidingMove(run.sample(run.starts[i]+MOVE_END-.001),history.rolls);if(move)lost+=(i===history.rolls.length-1?move.lost:move.lostTotal);});
    const wire=(gate+ground(end-launch-lost)+wireAt(13))%lap;assert.ok(wire>0&&wire<stand,`${condition}/${seed} finished at ${wire.toFixed(0)}`);
  }
});
