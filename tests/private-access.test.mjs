import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateRoomView,privateRoomsView,publicRaceActivity} from '../functions/private-access.mjs';
import {createPrivateRoomCache} from '../src/data/private-room-cache.mjs';

const fixture=()=>({code:'ABCDEF',name:'Access fixture',hostUid:'host-id',hostUsername:'host',started:false,finished:false,
  adminNotes:'must never be sent',members:{
    host:{uid:'host-id',bets:{0:17},pot:17,confirmed:true,joinedAt:1,internal:'secret'},
    guest:{uid:'guest-id',bets:{1:23},pot:23,confirmed:true,joinedAt:2},
    other:{uid:'other-id',bets:{2:41},pot:41,confirmed:true,joinedAt:3}
  }});

test('creator can read all entries; each guest can read only their own entry',()=>{
  const room=fixture(),host=privateRoomView(room,'host-id'),guest=privateRoomView(room,'guest-id');
  assert.equal(host.isHost,true);assert.deepEqual(host.members.other.bets,{2:41});
  assert.deepEqual(guest.members.guest.bets,{1:23});assert.equal(guest.isHost,false);
  for(const name of ['host','other'])assert.deepEqual(guest.members[name],{confirmed:true,joinedAt:name==='host'?1:3});
  assert.equal(guest.oddsView,undefined);assert.equal(host.adminNotes,undefined);assert.equal(host.members.host.internal,undefined);
  assert.equal(host.members.host.uid,undefined);
});

test('anonymous viewers and unrelated accounts receive no room, even with its code',()=>{
  const room=fixture();
  assert.equal(privateRoomView(room,undefined),null);assert.equal(privateRoomView(room,'stranger-id'),null);
  assert.deepEqual(privateRoomsView({ABCDEF:room},'stranger-id'),{});
});

test('ownership uses UID, including legacy memberships; usernames cannot grant ownership',()=>{
  const room=fixture();delete room.hostUid;
  assert.equal(privateRoomView(room,'host-id').isHost,true);
  assert.equal(privateRoomView(room,'guest-id').isHost,false);
  delete room.members.host.uid;
  assert.equal(privateRoomView(room,'host-id'),null);
  assert.equal(privateRoomView(room,'host'),null);
});

test('unreleased aggregates are absent, and release never reveals other individual entries',()=>{
  for(const countdownSeconds of [20,30]) {
    const room={...fixture(),started:true,startedAt:100000,countdownSeconds};
    const reveal=100000+countdownSeconds*1000-10000;
    assert.equal(privateRoomView(room,'guest-id',reveal-1).oddsView,undefined);
    const view=privateRoomView(room,'guest-id',reveal);
    assert.equal(view.oddsView.totalPool,81);
    assert.ok(view.oddsView.horses.every(row=>!('totalOnHorse' in row)));
    assert.equal(view.members.other.bets,undefined);
    assert.equal(privateRoomView(room,'host-id',0).oddsView.totalPool,81);
  }
});

test('finished-room responses never expose other guests’ individual results or receipt fields',()=>{
  const room=fixture();room.finished=true;
  room.memberResults=Object.fromEntries(Object.entries(room.members).map(([name,m])=>[name,{bets:m.bets,pot:m.pot,payout:0,won:false,privateMetadata:'secret'}]));
  const guest=privateRoomView(room,'guest-id'),host=privateRoomView(room,'host-id');
  assert.deepEqual(Object.keys(guest.memberResults),['guest']);
  assert.deepEqual(Object.keys(host.memberResults),['host','guest','other']);
  assert.equal(guest.memberResults.guest.privateMetadata,undefined);
});

test('public activity contains only known public race IDs and no ticket content',()=>{
  const confirmed={scheduled:{bets:{0:17}},private_ABCDEF:{bets:{1:23}},orphan:{bets:{2:41}}};
  assert.deepEqual(publicRaceActivity(confirmed,new Set(Object.keys(confirmed))),{scheduled:true,orphan:true});
  assert.deepEqual(publicRaceActivity(confirmed,new Set(['scheduled'])),{scheduled:true});
});

test('private cache is session-scoped and discards stale responses from another account',()=>{
  let uid='host-id';const cache=createPrivateRoomCache(()=>uid);
  cache.set({ABCDEF:privateRoomView(fixture(),uid)},uid);assert.equal(cache.get().ABCDEF.isHost,true);
  uid='guest-id';assert.deepEqual(cache.get(),{});
  cache.set({ABCDEF:privateRoomView(fixture(),'host-id')},'host-id');assert.deepEqual(cache.get(),{});
  cache.set({ABCDEF:privateRoomView(fixture(),uid)},uid);assert.equal(cache.get().ABCDEF.members.host.bets,undefined);
  cache.clear();uid='host-id';assert.deepEqual(cache.get(),{});
});
