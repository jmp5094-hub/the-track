import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visiblePrivateRooms,FINISHED_ROOM_VISIBILITY_MS} from '../src/data/private-room-list.mjs';
import {createRaceStore} from '../functions/race-store.mjs';

test('completed rooms leave the list at five minutes without deleting their records',()=>{
  const rooms={old:{code:'OLD',finished:true,finishedAt:100000},waiting:{code:'WAIT',finished:false},live:{code:'LIVE',started:true,finished:false}};
  assert.equal(FINISHED_ROOM_VISIBILITY_MS,300000);
  assert.equal(visiblePrivateRooms(rooms,399999).length,3);
  assert.deepEqual(visiblePrivateRooms(rooms,400000).map(r=>r.code),['WAIT','LIVE']);
  assert.equal(Object.keys(rooms).length,3);
});

test('unfinished rooms sort first; completed rooms without a usable finish timestamp stay out of the current list',()=>{
  const rooms={recent:{code:'RECENT',finished:true,finishedAt:200000},legacy:{code:'LEGACY',finished:true},older:{code:'OLDER',created:10},newer:{code:'NEWER',created:20}};
  assert.deepEqual(visiblePrivateRooms(rooms,210000).map(r=>r.code),['NEWER','OLDER','RECENT']);
});

test('revisiting an empty completed race preserves its original finish timestamp',async()=>{
  let now=1000000;
  const room={code:'TIMING',hostUid:'owner',hostUsername:'owner',raceType:'standard',condition:'sunny',seed:33,engineVersion:3,started:true,startedAt:100000,countdownSeconds:20,members:{owner:{uid:'owner',bets:{},pot:0}}};
  const records=new Map([['global/privateRaces',{races:{TIMING:room}}],['users/owner',{balance:0}]]);
  const store=createRaceStore({ref:(collection,id)=>collection+'/'+id,transact:async fn=>fn({
    get:async key=>({exists:()=>records.has(key),data:()=>structuredClone(records.get(key))}),
    set:(key,value)=>records.set(key,structuredClone(value)),
    update:(key,value)=>records.set(key,{...records.get(key),...value})
  })},{clock:()=>now});
  const user={uid:'owner',username:'owner'};
  const first=await store.privateRace(user,'TIMING','settle');
  now+=600000;
  const revisit=await store.privateRace(user,'TIMING','settle');
  assert.equal(revisit.race.finishedAt,first.race.finishedAt);
  assert.equal(revisit.balance,0);
  assert.deepEqual(visiblePrivateRooms({TIMING:revisit.race},now),[]);
});
