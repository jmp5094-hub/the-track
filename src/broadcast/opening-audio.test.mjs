import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOpeningAudio} from './opening-audio.mjs';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function setup(){
 let time=-20,token=0,shown=true,context={},snapshot={enabled:true,running:true,mix:'stadium'};
 const frames=new Map(),deferred=[],calls=[],loads=[];
 const make=(kind,options={})=>{const h={kind,time,options,stopped:false,stop(){this.stopped=true;}};calls.push(h);return h;};
 const audio={getSnapshot:()=>snapshot,getContext:()=>context,load:async file=>{loads.push(file);return {file};},playVoice:(buffer,options)=>make('off',{buffer,...options})};
 const director=createOpeningAudio({audio,off:{offset:0,duration:1.05},playEffect:buffer=>make(buffer.file),requestFrame:fn=>{frames.set(++token,fn);return token;},cancelFrame:id=>frames.delete(id),defer:fn=>deferred.push(fn),visible:()=>shown});
 const watch=(id='race-one',enabled=true,opening=2.4)=>director.watch({raceId:id,startTime:100000,clock:()=>100000+time*1000,opening,enabled});
 return {calls,loads,watch,async tick(next){time=next;const run=[...frames.values()];frames.clear();run.forEach(fn=>fn());await settle();},flush(){deferred.splice(0).forEach(fn=>fn());},mute(){snapshot={...snapshot,enabled:false};},show(v){shown=v;},restart(){context={};},mix(value){snapshot={...snapshot,mix:value};}};
}
test('bugle, starter and full off call run from countdown time before delayed race history arrives',async()=>{
 const s=setup(),gate=s.watch();await s.tick(-18);await s.tick(.11);await s.tick(3.01);await s.tick(3.05);
 assert.deepEqual(s.calls.map(c=>c.kind),['start-bugle','starter-shot','off']);assert.equal(s.calls[2].options.offset,0);assert.equal(s.calls[2].options.duration,1.05);
 gate();s.watch();s.flush();assert.ok(s.calls.every(c=>!c.stopped),'screen handoff must not cut the opening');
 await s.tick(4.2);assert.equal(s.calls.length,3,'late history must not replay the opening');
});
test('screen handoff during the bugle preserves it and calls the start exactly once',async()=>{
 const s=setup(),release=s.watch();await s.tick(-1);await s.tick(.13);release();s.watch();s.flush();assert.equal(s.calls[0].stopped,false);
 await s.tick(3.06);await s.tick(3.15);assert.equal(s.calls.filter(c=>c.kind==='off').length,1);
});
test('leaving the race cancels its sounds and pending launch; next race gets its own opening',async()=>{
 const s=setup(),release=s.watch();await s.tick(-1);await s.tick(.15);release();s.flush();assert.equal(s.calls[0].stopped,true);
 await s.tick(3.1);assert.equal(s.calls.length,1);s.watch('race-two');await s.tick(-20);await s.tick(.12);await s.tick(3.08);assert.deepEqual(s.calls.slice(1).map(c=>c.kind),['start-bugle','starter-shot','off']);
});
test('guests, archived races, late joins, muted and backgrounded viewers do not start a stale opening',async()=>{
 for(const mode of ['guest','legacy','late','mute','hidden']){const s=setup();s.watch('one',mode!=='guest',mode==='legacy'?0:2.4);await s.tick(-1);
  if(mode==='mute')s.mute();if(mode==='hidden')s.show(false);await s.tick(mode==='late'?5:.12);await s.tick(5);assert.equal(s.calls.length,0,mode);
 }
});
test('caller-only retains they are off while suppressing effects; refreshed audio context reloads opening buffers',async()=>{
 const s=setup();s.watch();await s.tick(-10);s.restart();await s.tick(-5);s.mix('caller');await s.tick(.12);await s.tick(3.08);
 assert.deepEqual(s.calls.map(c=>c.kind),['off']);assert.equal(s.loads.filter(f=>f==='announcer').length,2);
});
test('extended gate opening preserves the bugle, gun and complete off call at the new release time',async()=>{
 const s=setup(),release=s.watch('extended',true,4);await s.tick(-10);await s.tick(.11);await s.tick(1.69);assert.equal(s.calls.length,0);
 await s.tick(1.71);assert.deepEqual(s.calls.map(c=>c.kind),['start-bugle']);release();s.watch('extended',true,4);s.flush();assert.equal(s.calls[0].stopped,false);
 await s.tick(3.05);assert.equal(s.calls.length,1);await s.tick(4.61);await s.tick(4.65);assert.deepEqual(s.calls.map(c=>c.kind),['start-bugle','starter-shot','off']);
 assert.equal(s.calls[2].options.duration,1.05);await s.tick(5.3);await s.tick(6.2);assert.equal(s.calls.length,3);
});
