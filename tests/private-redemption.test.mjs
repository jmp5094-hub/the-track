import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRaceStore} from '../functions/race-store.mjs';
import {privateRoomView} from '../functions/private-access.mjs';
import {createPrivateRoomCache} from '../src/data/private-room-cache.mjs';

const fixture=()=>({code:'PRIZES',name:'Free prize game',hostUid:'host-id',hostUsername:'host',raceType:'standard',condition:'sunny',seed:33,engineVersion:3,
  started:true,startedAt:0,countdownSeconds:20,finished:true,finishedAt:900000,
  members:{host:{uid:'host-id',bets:{},pot:0},guest:{uid:'guest-id',bets:{0:1,1:1,2:1,3:1,4:1,5:1},pot:6},other:{uid:'other-id',bets:{0:1,1:1,2:1,3:1,4:1,5:1},pot:6},loser:{uid:'loser-id',bets:{},pot:0}},
  memberResults:{host:{payout:0},guest:{payout:6,won:true},other:{payout:6,won:true},loser:{payout:0,won:false}}});
const user=name=>({uid:name+'-id',username:name});
function setup(room=fixture()){
  let now=1000000;const writes=[];
  const records=new Map([['global/privateRaces',{races:{PRIZES:room}}],...['host','guest','other','loser','outsider'].map(name=>['users/'+name+'-id',{balance:0}])]);
  const store=createRaceStore({ref:(collection,id)=>collection+'/'+id,transact:async fn=>fn({
    get:async key=>({exists:()=>records.has(key),data:()=>structuredClone(records.get(key))}),
    set:(key,value)=>{writes.push(key);records.set(key,structuredClone(value));},
    update:(key,value)=>{writes.push(key);records.set(key,{...records.get(key),...value});}
  })},{clock:()=>now});
  return {store,records,writes,advance:()=>{now+=10000;}};
}

test('host can redeem a winner and the player can redeem only their own ticket',async()=>{
  const {store,records,writes}=setup();
  const first=await store.privateRace(user('host'),'PRIZES','redeem',{memberName:'guest',redeemedAt:1,redeemedByUid:'spoofed'});
  assert.equal(first.alreadyRedeemed,false);
  assert.deepEqual(first.race.redemptions.guest,{redeemedAt:1000000,redeemedByUid:'host-id',redeemedByRole:'host'});
  const own=await store.privateRace({...user('other'),username:'renamed-player'},'PRIZES','redeem');
  assert.equal(own.race.redemptions.other.redeemedByRole,'player');
  assert.deepEqual(writes,['global/privateRaces','global/privateRaces']);
  assert.equal(records.get('users/host-id').balance,0);assert.equal(records.get('users/other-id').balance,0);
});

test('duplicate redemption returns the original receipt without writing or changing its actor',async()=>{
  const {store,writes,advance}=setup();
  const first=await store.privateRace(user('guest'),'PRIZES','redeem');advance();
  const again=await store.privateRace(user('host'),'PRIZES','redeem',{memberName:'guest'});
  assert.equal(again.alreadyRedeemed,true);assert.deepEqual(again.race.redemptions,first.race.redemptions);
  assert.deepEqual(writes,['global/privateRaces']);
});

test('unauthorized viewers, other guests, missing tickets, unfinished races and losing tickets cannot redeem',async()=>{
  const {store,writes}=setup();
  await assert.rejects(()=>store.privateRace(null,'PRIZES','redeem'),/Invalid/);
  await assert.rejects(()=>store.privateRace(user('outsider'),'PRIZES','redeem',{memberName:'guest'}),/access denied/);
  await assert.rejects(()=>store.privateRace(user('guest'),'PRIZES','redeem',{memberName:'other'}),/Only the host or ticket owner/);
  await assert.rejects(()=>store.privateRace(user('host'),'PRIZES','redeem',{memberName:'missing'}),/Ticket not found/);
  await assert.rejects(()=>store.privateRace(user('host'),'PRIZES','redeem',{memberName:'__proto__'}),/Ticket not found/);
  await assert.rejects(()=>store.privateRace(user('loser'),'PRIZES','redeem'),/finished ticket with credits to collect/);
  await assert.rejects(()=>setup({...fixture(),finished:false}).store.privateRace(user('guest'),'PRIZES','redeem'),/finished ticket with credits to collect/);
  assert.deepEqual(writes,[]);
});

test('revisiting a completed race never clears its redemption receipt',async()=>{
  const {store,advance}=setup();
  const redeemed=await store.privateRace(user('host'),'PRIZES','redeem',{memberName:'guest'});advance();
  const revisited=await store.privateRace(user('host'),'PRIZES','settle');
  assert.deepEqual(revisited.race.redemptions,redeemed.race.redemptions);
  assert.equal(revisited.race.finishedAt,900000);
  assert.equal((await store.privateRace(user('guest'),'PRIZES','redeem')).alreadyRedeemed,true);
});

test('receipt visibility follows creator and ticket-owner permissions without leaking account IDs',async()=>{
  const {store}=setup();await store.privateRace(user('host'),'PRIZES','redeem',{memberName:'guest'});
  const {race}=await store.privateRace(user('other'),'PRIZES','redeem');
  const guest=privateRoomView(race,'guest-id'),host=privateRoomView(race,'host-id');
  assert.deepEqual(Object.keys(guest.redemptions),['guest']);assert.deepEqual(Object.keys(host.redemptions),['guest','other']);
  assert.equal(guest.redemptions.guest.redeemedByUid,undefined);assert.equal(host.redemptions.guest.redeemedByUid,undefined);
  assert.equal(privateRoomView(race,'outsider-id'),null);
});

test('an older refresh cannot revive a redeemed ticket and receipts never cross account boundaries',()=>{
  let uid='guest-id';const cache=createPrivateRoomCache(()=>uid),room=privateRoomView(fixture(),uid);
  cache.set({PRIZES:room},uid);
  cache.set({PRIZES:{...room,redemptions:{guest:{redeemedAt:1000000,redeemedByRole:'player'}}}},uid);
  cache.set({PRIZES:room},uid);assert.equal(cache.get().PRIZES.redemptions.guest.redeemedAt,1000000);
  uid='other-id';cache.set({PRIZES:privateRoomView(fixture(),uid)},uid);assert.equal(cache.get().PRIZES.redemptions,undefined);
});
