import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hostManagedEntry} from '../functions/host-managed-bettors.mjs';
import {newNightRound,nightRoundView,nightDisplayRound} from '../functions/race-night.mjs';
import {privateMemberName} from '../functions/private-access.mjs';
import {privateReadiness} from '../functions/private-ready.mjs';
const config={name:'Family race',raceType:'standard',condition:'sunny',entryMode:'bets',horses:['A','B','C','D','E','F']};
function fixture(){const night={code:'MANUAL',hostUid:'host',hostUsername:'Host',members:{Host:{uid:'host'},Guest:{uid:'guest',isGuest:true}}},race=newNightRound(night,1,config,100);return {night,race};}
const add=(state,extra={})=>hostManagedEntry({...state,uid:'host',action:'manualAdd',data:{name:'Grandma',requestId:'first-request-123456'},now:200,entryUid:'host-entry-123',...extra});
const confirm=(state,bets={0:10,1:20})=>hostManagedEntry({...state,uid:'host',action:'manualConfirm',data:{memberName:'Grandma',bets},now:300});
test('only host creates distinct offline identities; retries and name collisions cannot overwrite players',()=>{
  const state=fixture();assert.throws(()=>add(state,{uid:'guest'}),/Only the host/);add(state);add(state);
  assert.equal(Object.keys(state.night.members).length,3);assert.notEqual(state.night.members.Grandma.uid,'host');
  assert.throws(()=>add(state,{data:{name:'guest',requestId:'second-request-123'}}),/already/);
  for(const name of ['__proto__','<script>','x'])assert.throws(()=>add(state,{data:{name,requestId:'second-request-123'}}));
  assert.equal(privateMemberName(state.night,'host-entry-123'),undefined);
});
test('host entry is private, contributes to real odds and readiness, and carries only identity to next round',()=>{
  const state=fixture();add(state);confirm(state);
  const host=nightRoundView(state.race,'host',400),guest=nightRoundView(state.race,'guest',400);
  assert.equal(host.members.Grandma.hostManaged,true);assert.equal(host.members.Grandma.pot,30);assert.equal(host.oddsView.totalPool,30);assert.equal(host.oddsView.horses[0].odds,3);
  for(const field of ['bets','pot','hostManaged','uid','addRequestId'])assert.equal(guest.members.Grandma[field],undefined);
  assert.equal(nightDisplayRound(state.race,400).members,undefined);assert.equal(privateReadiness(state.race).ready,1);
  const next=newNightRound(state.night,2,config,500);assert.equal(next.members.Grandma.hostManaged,true);assert.deepEqual(next.members.Grandma.bets,{});assert.equal(next.members.Grandma.confirmed,false);assert.equal(next.members.Grandma.pot,0);
  assert.equal(state.race.members.Grandma.pot,30);
});
test('host cannot edit a phone player and malformed or closed-race entries are rejected',()=>{
  const state=fixture();add(state);
  assert.throws(()=>hostManagedEntry({...state,uid:'host',action:'manualConfirm',data:{memberName:'Guest',bets:{0:10}}}),/added by the host/);
  for(const bets of [{},{6:10},{0:-1},{0:1.001},{0:Infinity},{0:1000001},{'00':10},[10],{0:'10'}])assert.throws(()=>confirm(state,bets));
  for(const phase of ['started','finished']){state.race[phase]=true;assert.throws(()=>confirm(state),/closed/);state.race[phase]=false;}
  state.night.closed=true;assert.throws(()=>add(state),/closed/);
});
test('watching and edits remain separate from confirmed tickets',()=>{
  const state=fixture();add(state);
  const watch=watching=>hostManagedEntry({...state,uid:'host',action:'manualWatch',data:{memberName:'Grandma',watching}});
  watch(true);assert.equal(state.race.members.Grandma.watching,true);watch(false);confirm(state);confirm(state,{2:15.75});
  assert.deepEqual(state.race.members.Grandma.bets,{2:15.75});assert.equal(state.race.members.Grandma.pot,15.75);assert.equal(state.race.members.Grandma.debited,false);assert.throws(()=>watch(true),/confirmed/);
});
