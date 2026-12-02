import test from 'node:test';
import assert from 'node:assert/strict';
import {announceNamedWinner,winnerRequest,winnerAnnouncementKey} from './named-winner.mjs';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup({enabled=true,running=true,load=Promise.resolve([{bytes:new ArrayBuffer(8)}]),duration=7,decode}={}){
  let time=0,visible=true,done=0,source,play=0,stop=0,options,context;
  const jobs=new Map(),subscribers=new Set(),listeners=new Set();let id=0;
  context={decodeAudioData:decode||(async()=>({duration}))};
  const state={enabled,running};
  const audio={getSnapshot:()=>state,getContext:()=>context,ownsContext:c=>c===context,
    subscribe(fn){subscribers.add(fn);return()=>subscribers.delete(fn);},
    playVoice(buffer,opts){play++;options=opts;return source={stop(){stop++;}};}};
  const cancel=announceNamedWinner({audio,load,winner:0,onDone:()=>done++,visible:()=>visible,now:()=>time,
    subscribeVisibility:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},schedule:(fn,ms)=>{const key=++id;jobs.set(key,{fn,at:time+ms});return key;},cancel:key=>jobs.delete(key)});
  const advance=async ms=>{const until=time+ms;while(true){const next=[...jobs].filter(([,j])=>j.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;time=next[1].at;jobs.delete(next[0]);next[1].fn();await flush();}time=until;await flush();};
  return {cancel,advance,state,stats:()=>({done,play,stop,jobs:jobs.size,subscriptions:subscribers.size}),finish:()=>options?.onEnded(),options:()=>options,
    hide(){visible=false;listeners.forEach(fn=>fn());},update(values){Object.assign(state,values);subscribers.forEach(fn=>fn());},replaceContext(){context={decodeAudioData:async()=>({duration})};subscribers.forEach(fn=>fn());}};
}
test('private request is identical from race and winner screens, with no supplied name/winner',()=>{
  assert.deepEqual(winnerRequest({id:'private_ABCDEF-2'}),winnerRequest({code:'ABCDEF-2'}));
  assert.deepEqual(winnerRequest({id:'public-1'}),{raceId:'public-1'});
  assert.deepEqual(winnerRequest({id:'anything'},true),{demo:true});
  assert.equal(winnerAnnouncementKey({code:'ABCDEF-2'}),winnerAnnouncementKey({id:'private_ABCDEF-2'}));
});
test('named winner uses shared voice without interrupting; completion waits for speech',async()=>{
  const s=setup();await flush();assert.equal(s.stats().play,1);assert.equal(s.options().interrupt,false);
  await s.advance(6000);assert.equal(s.stats().done,0);s.finish();assert.equal(s.stats().done,1);assert.equal(s.stats().subscriptions,0);
});
test('muted or hidden results never play, and hiding/muting mid-call stops it',async()=>{
  const muted=setup({enabled:false});await flush();assert.equal(muted.stats().play,0);assert.equal(muted.stats().done,1);
  for(const action of ['hide','mute']){const s=setup();await flush();if(action==='hide')s.hide();else s.update({enabled:false});assert.equal(s.stats().stop,1);assert.equal(s.stats().done,1);await s.advance(10000);assert.equal(s.stats().play,1);}
});
test('late network/decode never holds winner payouts indefinitely',async()=>{
  let resolve;const s=setup({load:new Promise(r=>resolve=r)});await s.advance(2100);assert.equal(s.stats().done,1);
  resolve([{bytes:new ArrayBuffer(8)}]);await flush();assert.equal(s.stats().play,0);
  const long=setup({duration:30});await flush();assert.equal(long.stats().play,0);assert.equal(long.stats().done,1);
});
test('navigation cancels speech; recovered context stops a stale call and next race can speak',async()=>{
  const s=setup();await flush();s.cancel();assert.equal(s.stats().stop,1);assert.equal(s.stats().jobs,0);
  const old=setup();await flush();old.replaceContext();assert.equal(old.stats().done,1);assert.equal(old.stats().stop,1);
  const next=setup();await flush();assert.equal(next.stats().play,1);next.cancel();
});
test('temporarily recovering output may start within two seconds, with a bounded finish fallback',async()=>{
  const s=setup({running:false});await flush();assert.equal(s.stats().play,0);await s.advance(300);s.update({running:true});await flush();assert.equal(s.stats().play,1);await s.advance(7600);assert.equal(s.stats().done,1);
});
test('a decode that finishes after the deadline or on a retired context cannot play',async()=>{
  let resolve;const late=setup({decode:()=>new Promise(r=>resolve=r)});await flush();await late.advance(2200);resolve({duration:5});await flush();assert.equal(late.stats().play,0);assert.equal(late.stats().done,1);
  let finishOld;const changed=setup({decode:()=>new Promise(r=>finishOld=r)});await flush();changed.replaceContext();finishOld({duration:5});await flush();assert.equal(changed.stats().play,0);await changed.advance(200);assert.equal(changed.stats().play,1);changed.cancel();
});
