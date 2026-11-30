import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateRequest} from '../src/data/private-request.mjs';
test('stalled private reads time out so a later read can reconnect',async()=>{
  let finish;const stalled=new Promise(resolve=>{finish=resolve;});
  await assert.rejects(privateRequest(stalled,15),e=>e.code==='functions/unavailable');
  assert.deepEqual(await privateRequest(Promise.resolve({connected:true}),15),{connected:true});
  finish({stale:true});
});
test('uncertain mutations are never automatically submitted twice',async()=>{
  let attempts=0;const request=()=>{attempts++;return new Promise(()=>{});};
  await assert.rejects(privateRequest(request(),15));assert.equal(attempts,1);
  await assert.rejects(privateRequest(Promise.reject(Object.assign(Error('Bid too low'),{code:'functions/failed-precondition'}))),e=>e.message==='Bid too low');
});
