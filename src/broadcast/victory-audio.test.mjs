import test from 'node:test';
import assert from 'node:assert/strict';
import {playVictoryAudio} from './victory-audio.mjs';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup({enabled=true,running=true,mix='stadium',delayed=false}={}){
  let visible=true,elapsed=0,owner=true,stopper,visibility,loadCount=0,resolve;
  const sources=[],requests=[];
  const ctx={currentTime:10,createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){}},connect(){},disconnect(){}};},createBufferSource(){const s={playbackRate:{value:1},connect(){return {connect(){}};},start(at){this.at=at;},stop(at){if(at===undefined)this.stopped=true;else this.until=at;},disconnect(){}};sources.push(s);return s;}};
  const audio={getSnapshot:()=>({enabled,running,mix}),getContext:()=>ctx,ownsContext:()=>owner,output:()=>({}),registerStop(fn){stopper=fn;return()=>{stopper=null;};}};
  const pending=new Promise(r=>resolve=r);
  const stop=playVictoryAudio({audio,visible:()=>visible,now:()=>elapsed,listen(fn){visibility=fn;return()=>{visibility=null;};},load:async(c,key)=>{assert.equal(c,ctx);loadCount++;requests.push(key);if(delayed)await pending;return {duration:key==='cheer'?1.48:4};}});
  return {sources,requests,stop,stats:()=>({loadCount,registered:!!stopper,listening:!!visibility}),hide(){visible=false;visibility?.();},retire(){owner=false;stopper?.();},resolve(ms=0){elapsed=ms;resolve();}};
}
test('celebration uses bounded, faded sounds through existing output; navigation and background stop every source',async()=>{
  for(const action of ['stop','hide','retire']){const s=setup();await flush();assert.equal(s.sources.length,3);assert.deepEqual(s.requests,['roar','cheer','hooves']);assert.ok(s.sources.every(n=>n.until<=15.1));assert.equal(s.sources[2].loop,true);s[action]();assert.ok(s.sources.every(n=>n.stopped));assert.deepEqual(s.stats(),{loadCount:3,registered:false,listening:false});}
});
test('mute, caller-only and locked audio skip cheers; stale downloads and retired contexts cannot restart sound',async()=>{
  for(const options of [{enabled:false},{running:false},{mix:'caller'}]){const s=setup(options);await flush();assert.equal(s.stats().loadCount,0);assert.equal(s.sources.length,0);}
  for(const action of ['stop','hide','retire']){const s=setup({delayed:true});s[action]();s.resolve();await flush();assert.equal(s.sources.length,0);}
  const late=setup({delayed:true});late.resolve(1000);await flush();assert.equal(late.sources.length,0);assert.equal(late.stats().registered,false);
});
