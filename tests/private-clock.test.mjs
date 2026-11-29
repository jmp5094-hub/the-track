import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServerClock,privateCountdownRemaining} from '../src/data/private-clock.mjs';

test('PC ten seconds behind and phone on time display the same 20-second countdown',()=>{
  let elapsed=0,pcWall=90000,phoneWall=100000;
  const pc=createServerClock({wall:()=>pcWall,tick:()=>elapsed}),phone=createServerClock({wall:()=>phoneWall,tick:()=>elapsed});
  const race={started:true,startedAt:100000,countdownSeconds:20};
  pc.sync(100000,pc.mark());phone.sync(100000,phone.mark());
  for(let second=0;second<=22;second++){
    elapsed=second*1000;
    assert.equal(privateCountdownRemaining(race,pc.now()),Math.max(0,20-second));
    assert.equal(privateCountdownRemaining(race,pc.now()),privateCountdownRemaining(race,phone.now()));
  }
});

test('device clock changes cannot restart, skip or stretch the shared countdown',()=>{
  let monotonic=0,wall=999999;const clock=createServerClock({wall:()=>wall,tick:()=>monotonic});
  clock.sync(100000,clock.mark());monotonic=5000;assert.equal(clock.now(),105000);
  wall+=120000;monotonic+=1000;assert.equal(clock.now(),106000);
  wall-=3600000;monotonic+=1000;assert.equal(clock.now(),107000);
});

test('slow responses cannot overwrite a newer sync or move playback backward',()=>{
  let tick=0;const clock=createServerClock({tick:()=>tick,wall:()=>0});
  const old=clock.mark();tick=50;const next=clock.mark();tick=100;clock.sync(100000,next);
  tick=200;assert.equal(clock.now(),100100);assert.equal(clock.sync(99000,old),false);
  assert.equal(clock.sync(100050,200),true);assert.equal(clock.now(),100100);
  tick=300;assert.equal(clock.now(),100150);
});

test('foreground refresh catches up after a suspended mobile monotonic timer',()=>{
  let tick=0;const clock=createServerClock({tick:()=>tick,wall:()=>0});clock.sync(100000,0);
  tick=1000;assert.equal(clock.now(),101000);
  clock.sync(140000,clock.mark());assert.equal(clock.now(),140000);
});

test('countdown is capped at its recorded duration and late joins do not restart it',()=>{
  const race={started:true,startedAt:100000,countdownSeconds:20};
  assert.equal(privateCountdownRemaining(race,90000),20);
  assert.equal(privateCountdownRemaining(race,115000),5);
  assert.equal(privateCountdownRemaining(race,120000),0);
  assert.equal(privateCountdownRemaining(race,150000),0);
  assert.equal(privateCountdownRemaining({...race,countdownSeconds:30},100000),30);
});

test('invalid sync responses cannot replace a valid clock',()=>{
  const clock=createServerClock({tick:()=>100,wall:()=>9999});
  assert.equal(clock.ready(),false);
  assert.equal(clock.sync(undefined,0),false);assert.equal(clock.sync(100000,200),false);
  assert.equal(clock.sync(100000,0),true);assert.equal(clock.ready(),true);
  assert.equal(clock.sync(NaN,50),false);assert.equal(clock.now(),100000);
});
