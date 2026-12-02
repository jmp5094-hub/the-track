import test from 'node:test';
import assert from 'node:assert/strict';
import {createFinishHandoff} from './finish-handoff.mjs';

function setup(){
  let id=0;const jobs=new Map(),microtasks=[];
  const handoff=createFinishHandoff({schedule(fn,ms){jobs.set(++id,{fn,ms});return id;},cancel:id=>jobs.delete(id),defer:fn=>microtasks.push(fn)});
  const layer=()=>({fades:0,disposed:0,fade(){this.fades++;return 420;},dispose(){this.disposed++;}});
  return {handoff,jobs,layer,flush:()=>{while(microtasks.length)microtasks.shift()();}};
}
test('finish holds until the matching scene is ready, fades once, then frees its snapshot',()=>{
  const s=setup(),image=s.layer();s.handoff.begin('race-1',image);
  s.handoff.claim('other-race').ready();assert.equal(image.fades,0);
  const view=s.handoff.claim('race-1');view.ready();view.ready();assert.equal(image.fades,1);assert.equal(image.disposed,0);
  assert.equal([...s.jobs.values()][0].ms,460);[...s.jobs.values()][0].fn();assert.equal(image.disposed,1);
});
test('stale callbacks and Strict Mode cleanup cannot dismiss a new scene or a later race',()=>{
  const s=setup(),first=s.layer(),second=s.layer();s.handoff.begin('first',first);
  const old=s.handoff.claim('first');old.release();const renewed=s.handoff.claim('first');s.flush();assert.equal(first.disposed,0);
  old.ready();assert.equal(first.fades,0);renewed.ready();assert.equal(first.fades,1);
  s.handoff.begin('second',second);assert.equal(first.disposed,1);renewed.ready();renewed.release();s.flush();s.handoff.clear('first');assert.equal(second.disposed,0);
  s.handoff.claim('second').release();s.flush();assert.equal(second.disposed,1);
});
test('a missing view, navigation or unsupported fade cannot leave a cover behind',()=>{
  for(const reason of ['timeout','navigation','failed-animation']){
    const s=setup(),image=s.layer();s.handoff.begin('race',image);
    if(reason==='timeout'){assert.equal([...s.jobs.values()][0].ms,12000);[...s.jobs.values()][0].fn();}
    if(reason==='navigation')s.handoff.clear();
    if(reason==='failed-animation'){image.fade=()=>{throw Error('Animation unavailable');};s.handoff.claim('race').ready();}
    assert.equal(image.disposed,1);assert.equal(s.jobs.size,0);
  }
});
