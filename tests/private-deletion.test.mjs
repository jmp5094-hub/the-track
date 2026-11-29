import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRaceStore} from '../functions/race-store.mjs';
import {RACE_FORMATS,validConditions} from '../functions/race-rules.mjs';
import {createPrivateRoomCache} from '../src/data/private-room-cache.mjs';
const host={uid:'host',username:'host'},guest={uid:'guest',username:'guest'};
function fixture(){
  const records=new Map([['users/host',{balance:123}],['bank/host',{txs:[{id:'original'}]}]]),writes=[];
  const store=createRaceStore({ref:(c,id)=>c+'/'+id,transact:async fn=>fn({get:async key=>({exists:()=>records.has(key),data:()=>structuredClone(records.get(key))}),set:(key,value)=>{writes.push(key);records.set(key,structuredClone(value));}})},{clock:()=>12345});
  return {store,records,writes};
}
test('every unused private race format and auction can be deleted without running or touching the bank',async()=>{
  for(const raceType of Object.keys(RACE_FORMATS))for(const condition of validConditions(raceType))for(const entryMode of ['bets','auction']){
    const {store,records,writes}=fixture();await store.privateRace(host,'DELETE','create',{raceType,condition,entryMode,started:false,finished:false});await store.privateRace(guest,'DELETE','join');await store.privateRace(guest,'DELETE','confirm',{2:23});
    if(entryMode==='auction'){await store.privateRace(host,'DELETE','openAuction');await store.privateRace(guest,'DELETE','auctionBid',{horse:0,amount:5});}
    const original=records.get('global/privateRaces').races.DELETE,result=await store.privateRace(host,'DELETE','delete');
    assert.equal(result.deleted,true);assert.equal(records.get('global/privateRaces').races.DELETE,undefined);assert.deepEqual(records.get('privateRaceArchives/DELETE').race,original);
    assert.deepEqual(records.get('users/host'),{balance:123});assert.deepEqual(records.get('bank/host'),{txs:[{id:'original'}]});assert.ok(writes.every(k=>k==='global/privateRaces'||k==='privateRaceArchives/DELETE'));
    const archive=structuredClone(records.get('privateRaceArchives/DELETE'));assert.equal((await store.privateRace(host,'DELETE','delete')).deleted,true);assert.deepEqual(records.get('privateRaceArchives/DELETE'),archive);
    await assert.rejects(()=>store.privateRace(host,'DELETE','create',{}),/already exists/);await assert.rejects(()=>store.privateRace(guest,'DELETE','join'),/not found/);
  }
});
test('deleting requires the creator UID, including repeats and legacy ownership',async()=>{
  const {store,records}=fixture();await store.privateRace(host,'DELETE','create',{started:false});await store.privateRace(guest,'DELETE','join');
  for(const user of [guest,{uid:'stranger',username:'host'}])await assert.rejects(()=>store.privateRace(user,'DELETE','delete'),e=>e.code==='permission-denied');
  delete records.get('global/privateRaces').races.DELETE.hostUid;await store.privateRace(host,'DELETE','delete');await assert.rejects(()=>store.privateRace(guest,'DELETE','delete'),e=>e.code==='permission-denied');
});
test('running and finished races, results and redemption receipts cannot be deleted',async()=>{
  for(const status of [{started:true,finished:false},{started:true,finished:true},{started:false,finished:true}]){
    const {store,records}=fixture();await store.privateRace(host,'DELETE','create',{...status,memberResults:{guest:{payout:30}},redemptions:{guest:{redeemedAt:99}}});const before=structuredClone([...records]);
    await assert.rejects(()=>store.privateRace(host,'DELETE','delete'),/not started/);assert.deepEqual([...records],before);
  }
});
test('deletion retains legacy debit evidence without changing bank records',async()=>{
  const {store,records}=fixture();records.set('global/privateRaces',{races:{DELETE:{code:'DELETE',hostUid:'host',hostUsername:'host',started:false,members:{host:{uid:'host',bets:{0:50},pot:50,debited:true,legacyBankDebit:40}}}}});
  await store.privateRace(host,'DELETE','delete');assert.equal(records.get('privateRaceArchives/DELETE').race.members.host.legacyBankDebit,40);assert.equal(records.get('users/host').balance,123);
});
test('an older in-flight poll cannot revive a deleted room, and deletion markers are session-scoped',()=>{
  let uid='host';const cache=createPrivateRoomCache(()=>uid),races={DELETE:{code:'DELETE'},KEEP:{code:'KEEP'}};cache.set(races,uid);cache.remove('DELETE','stranger');assert.ok(cache.get().DELETE);
  cache.remove('DELETE',uid);cache.set(races,uid);assert.deepEqual(Object.keys(cache.get()),['KEEP']);uid='guest';cache.set(races,uid);assert.ok(cache.get().DELETE);cache.clear();assert.deepEqual(cache.get(),{});
});
