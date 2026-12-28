import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRaceNightGateway,newNightRound} from '../functions/race-night.mjs';
import {privateReadiness} from '../functions/private-ready.mjs';

const code='PLAYER',first=code+'-1';
const config={name:'First race',raceType:'standard',condition:'sunny',theme:'3d',entryMode:'auction',horses:['A','B','C','D','E','F']};
const roomPath='privateNights/'+code;
const roundPath=number=>roomPath+'/rounds/'+number;
const auth=uid=>({uid,token:{firebase:{sign_in_provider:uid==='host'?'password':'anonymous'}}});

function setup(){
  const now=1000000;
  const night={code,name:'Family races',hostUid:'host',hostUsername:'Host',roundNumber:1,closed:false,inviteToken:'i'.repeat(32),
    members:{Host:{uid:'host'},Sam:{uid:'sam',isGuest:true},Jim:{uid:'jim',isGuest:true},Alex:{uid:'alex',isGuest:true}}};
  const race=newNightRound(night,1,config,now);
  race.members.Jim.draftPending=true;
  race.members.Sam={...race.members.Sam,bets:{1:8},pot:8,confirmed:true};
  race.auction={startedAt:now-220000,highBids:{1:{uid:'sam',username:'Sam',amount:14},2:{uid:'alex',username:'Alex',amount:6}}};
  const docs=new Map([['users/host',{username:'Host'}],[roomPath,night],[roundPath(1),{number:1,races:{[first]:race}}]]);
  const snapshot=path=>({exists:docs.has(path),data:()=>structuredClone(docs.get(path))});
  const doc=path=>({path,get:async()=>snapshot(path)});
  const db={doc,runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>docs.set(ref.path,structuredClone(value)),update:(ref,value)=>docs.set(ref.path,{...docs.get(ref.path),...value})}),
    collection:path=>({where:(_key,_operator,boundary)=>({orderBy:()=>({limit:()=>({get:async()=>{
      const rounds=[...docs.keys()].filter(key=>key.startsWith(path+'/')&&docs.get(key).number<boundary).map(snapshot);
      return {docs:rounds,size:rounds.length};
    }})})})})};
  const gateway=createRaceNightGateway(db,{clock:()=>now});
  const act=(uid,action,data,roundNumber=1)=>gateway.act({auth:auth(uid),data:{code,action,payload:{roundNumber,data,...(action==='join'?{token:night.inviteToken,name:'New player'}:{}),...(action==='next'?{expectedRound:roundNumber,race:config}:{})}}});
  const read=(uid,view)=>gateway.read({auth:auth(uid),data:{code,view}});
  return {act,read,race:()=>docs.get(roundPath(1)).races[first],night:()=>docs.get(roomPath)};
}

test('players can rename their own room entry and bids without changing their ticket',async()=>{
  const {act,read,race}=setup();
  await assert.rejects(()=>act('sam','renamePlayer',{name:' jim '}),error=>error.code==='already-exists');
  const renamed=await act('sam','renamePlayer',{name:'  Sam   Junior  ',memberName:'Jim'});
  assert.equal(renamed.night.viewerName,'Sam Junior');
  assert.equal(renamed.race.viewerName,'Sam Junior');
  assert.deepEqual(renamed.race.members['Sam Junior'].bets,{1:8});
  assert.equal(renamed.race.members['Sam Junior'].pot,8);
  assert.deepEqual(race().auction.highBids[1],{uid:'sam',username:'Sam Junior',amount:14});
  assert.equal(race().members.Jim.uid,'jim');
  const host=await read('host');
  assert.deepEqual(host.night.players,['Host','Sam Junior','Jim','Alex']);
  assert.equal((await read('jim')).night.players,undefined);
  assert.equal((await read('jim')).race.members['Sam Junior'].bets,undefined);
  await act('host','renamePlayer',{name:'Race Host'});
  assert.equal(race().hostUsername,'Race Host');
  assert.equal((await read('host')).race.isHost,true);
});

test('renaming after the start keeps the original ticket name and applies to the next race',async()=>{
  const {act,read,race}=setup();
  await act('host','start');
  await act('sam','renamePlayer',{name:'Sam Junior'});
  const view=await read('sam');
  assert.equal(view.night.viewerName,'Sam Junior');
  assert.equal(view.race.viewerName,'Sam');
  assert.equal(race().auction.highBids[1].username,'Sam');
  Object.assign(race(),{finished:true,memberResults:{Sam:{payout:22}}});
  const next=await act('host','next');
  assert.ok(next.race.members['Sam Junior']);
  assert.equal(next.race.members.Sam,undefined);
  await act('sam','redeem',{memberName:'Sam'});
  assert.ok(race().redemptions.Sam);
  const result=(await read('sam','tickets')).tickets[0];
  assert.deepEqual(Object.keys(result.memberResults),['Sam']);
});

test('only the host removes a current roster entry and an idle draft does not follow the player',async()=>{
  const {act,read,race}=setup();
  await assert.rejects(()=>act('sam','removePlayer',{memberName:'Jim',rosterVersion:0}),error=>error.code==='permission-denied');
  await assert.rejects(()=>act('host','removePlayer',{memberName:'Host',rosterVersion:0}),error=>error.code==='failed-precondition');
  await act('alex','renamePlayer',{name:'Alexandra'});
  await assert.rejects(()=>act('host','removePlayer',{memberName:'Jim',rosterVersion:0}),error=>error.code==='failed-precondition');
  await act('host','removePlayer',{memberName:'Jim',rosterVersion:1});
  assert.equal(race().members.Jim,undefined);
  const view=await read('jim','preview');
  assert.equal(view.night.removed,true);
  assert.equal(view.preview.canJoin,false);
  assert.equal(view.race,null);
  await assert.rejects(()=>act('jim','join'),/removed/);
  await assert.rejects(()=>act('jim','confirm',{0:5}),/removed/);
});

test('a removed bidder keeps confirmed stakes, ownership and private prize redemption',async()=>{
  const {act,read,race,night}=setup();
  await act('host','removePlayer',{memberName:'Sam',rosterVersion:0});
  await act('host','removePlayer',{memberName:'Alex',rosterVersion:1});
  assert.equal(night().members.Sam,undefined);
  assert.equal(race().members.Sam.pot,8);
  assert.equal(race().auction.highBids[1].amount,14);
  assert.equal(race().auction.highBids[2].amount,6);
  assert.equal(privateReadiness((await read('host')).race).players.some(player=>player.name==='Alex'),false);
  const started=await act('host','start');
  assert.equal(started.race.oddsView.totalPool,8);
  assert.equal(started.race.auction.pot,20);
  Object.assign(race(),{finished:true,memberResults:{Sam:{payout:28},Alex:{payout:20}}});
  const tickets=(await read('sam','tickets')).tickets;
  assert.deepEqual(Object.keys(tickets[0].memberResults),['Sam']);
  assert.equal(tickets[0].memberResults.Sam.payout,28);
  await act('sam','redeem',{memberName:'Sam'});
  assert.ok(race().redemptions.Sam);
  assert.equal((await read('sam')).night.currentRaceFinished,true);
  const next=await act('host','next');
  assert.equal(next.race.members.Sam,undefined);
  assert.equal(next.race.members.Alex,undefined);
  assert.equal((await read('sam')).race,null);
});
