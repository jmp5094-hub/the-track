import test from 'node:test';
import assert from 'node:assert/strict';
import {createStadiumAmbience,VICTORY_CROWD,CIRCLE_CROWD} from './stadium-ambience.mjs';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup({delayed=false}={}){
  const state={enabled:true,running:true,mix:'stadium'},listeners=new Set(),stoppers=new Map(),jobs=new Map(),sources=[],loads=[];let id=0,now=0;
  const param=()=>({value:0,targets:[],cancelAndHoldAtTime(){},setTargetAtTime(v){this.value=v;this.targets.push(v);}});
  const context=()=>({state:'running',currentTime:1,createGain(){return {gain:param(),connect(){},disconnect(){this.disconnected=true;}};},createBufferSource(){const source={playbackRate:param(),connect(gain){this.gain=gain;return gain;},start(...args){this.started=args;},stop(){this.stopped=true;},disconnect(){this.disconnected=true;}};sources.push(source);return source;}});
  let ctx=context();
  const audio={getSnapshot:()=>state,getContext:()=>ctx,ownsContext:owner=>owner===ctx&&ctx.state!=='closed',output:()=>({}),subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},registerStop(fn,owner){stoppers.set(fn,owner);return()=>stoppers.delete(fn);}};
  const bed=createStadiumAmbience({audio,load:owner=>delayed?new Promise(resolve=>loads.push({owner,resolve})):Promise.resolve({duration:12}),schedule(fn,ms){jobs.set(++id,{at:now+ms,fn});return id;},cancel:id=>jobs.delete(id)});
  const emit=()=>listeners.forEach(fn=>fn());
  const advance=ms=>{now+=ms;for(const [key,job] of [...jobs])if(job.at<=now){jobs.delete(key);job.fn();}};
  return {bed,state,sources,loads,jobs,stoppers,listeners,advance,ctx:()=>ctx,
    update(values){Object.assign(state,values);if(!state.enabled||!state.running)for(const stop of [...stoppers.keys()])stop();emit();},
    replace(){for(const stop of [...stoppers.keys()])stop();ctx.state='closed';ctx=context();emit();}};
}
test('one uninterrupted crowd source carries through finish, loading, lap and the quieter winner circle',async()=>{
  const s=setup(),race=s.bed.claim('race');race.set({level:.29,speed:1,offset:20});await flush();const source=s.sources[0];assert.equal(source.loop,true);assert.deepEqual(source.started,[0,8]);
  race.handoff();race.release();s.advance(3000);assert.equal(source.stopped,undefined);
  const circle=s.bed.claim('race',{level:VICTORY_CROWD});await flush();circle.set({level:CIRCLE_CROWD});await flush();assert.equal(s.sources.length,1);assert.equal(source.gain.gain.value,CIRCLE_CROWD);
  race.release();assert.equal(source.stopped,undefined);circle.release();assert.equal(source.gain.gain.value,0);s.advance(749);assert.equal(source.stopped,undefined);s.advance(1);assert.equal(source.stopped,true);assert.equal(s.stoppers.size,0);s.bed.dispose();
});
test('mute, caller-only and background stop the bed; an active result can recover once on a fresh context',async()=>{
  const s=setup(),view=s.bed.claim('race',{level:CIRCLE_CROWD});await flush();
  for(const values of [{enabled:false},{mix:'caller'},{running:false}]){
    const previous=s.sources.at(-1);s.update(values);assert.equal(previous.stopped,true);
    s.update({enabled:true,mix:'trackside',running:true});await flush();assert.equal(s.sources.filter(n=>!n.stopped).length,1);
  }
  const old=s.sources.at(-1);s.replace();await flush();assert.equal(old.stopped,true);assert.equal(s.sources.filter(n=>!n.stopped).length,1);
  view.release();s.advance(750);s.bed.dispose();assert.equal(s.listeners.size,0);
});
test('late decoding cannot start after leaving, muting, changing races or replacing audio contexts',async()=>{
  for(const action of ['leave','mute','next','context']){
    const s=setup({delayed:true}),race=s.bed.claim('old',{level:.2});await flush();const load=s.loads[0];
    if(action==='leave'){race.release();s.advance(750);}if(action==='mute')s.update({enabled:false});if(action==='next')s.bed.claim('new',{level:.1});if(action==='context')s.replace();
    load.resolve({duration:12});await flush();assert.equal(s.sources.length,0,action);s.bed.dispose();
  }
});
test('same-race view cleanup, replay overlays and stale release timers cannot restart or cut off the wrong bed',async()=>{
  const s=setup(),circle=s.bed.claim('race',{level:CIRCLE_CROWD});await flush();
  const replay=s.bed.claim('race',{level:.25});await flush();assert.equal(s.sources.length,1);replay.release();assert.equal(s.sources[0].gain.gain.value,CIRCLE_CROWD);
  circle.release();const remount=s.bed.claim('race',{level:CIRCLE_CROWD});s.advance(800);assert.equal(s.sources[0].stopped,undefined);
  const next=s.bed.claim('next',{level:.1});await flush();remount.release();s.advance(12000);assert.equal(s.sources.at(-1).stopped,undefined);next.release();s.advance(750);assert.equal(s.sources.at(-1).stopped,true);s.bed.dispose();
});
test('a finish with no result view has a bounded handoff and a guest or idle claim never starts sound',async()=>{
  const s=setup(),race=s.bed.claim('race');await flush();assert.equal(s.sources.length,0);race.set({level:.2});await flush();race.handoff();race.release();s.advance(11999);assert.equal(s.sources[0].stopped,undefined);s.advance(1);assert.equal(s.sources[0].stopped,true);s.bed.dispose();
});
