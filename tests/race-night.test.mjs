import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nightRaceConfig,newNightRound,nightDisplayRound,nightRoundView} from '../functions/race-night.mjs';
import {RACE_FORMATS,validConditions} from '../functions/race-rules.mjs';
const night={code:'NIGHTQ',hostUid:'host',hostUsername:'Host',members:{Host:{uid:'host'},Sarah:{uid:'guest',isGuest:true}}};
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))test(`Race Night ${type}/${condition} resets entries and preserves membership between rounds`,()=>{
  const config=nightRaceConfig({name:'Race 2',raceType:type,condition,entryMode:'auction',horses:['A','B','C','D','E','F']});
  const first=newNightRound(night,1,config,1000);first.members.Sarah.bets={2:10};first.members.Sarah.confirmed=true;first.redemptions={Sarah:{redeemedAt:1234}};first.auction={startedAt:1111,highBids:{}};
  const second=newNightRound(night,2,config,2000);assert.notEqual(first.code,second.code);assert.notEqual(first.seed,second.seed);assert.equal(second.engineVersion,4);assert.deepEqual(second.members.Sarah,{uid:'guest',isGuest:true,joinedAt:2000,bets:{},pot:0,confirmed:false,watching:false});assert.equal(second.redemptions,undefined);assert.equal(second.auction,undefined);assert.equal(first.members.Sarah.bets[2],10);
});
test('TV projection exposes no player entries, tickets, UIDs, or host capabilities at any race phase',()=>{
  const race=newNightRound(night,1,{name:'TV QA',raceType:'standard',condition:'sunny',entryMode:'bets',horses:['A','B','C','D','E','F']},1000);
  race.members.Sarah.bets={1:12345};race.members.Sarah.pot=12345;race.memberResults={Sarah:{payout:12345}};race.redemptions={Sarah:{redeemedAt:1,redeemedByUid:'host'}};race.inviteToken='x'.repeat(32);race.displayToken='y'.repeat(32);
  assert.equal(nightRoundView(race,'guest',2000).seed,undefined);
  for(const time of [2000,3000,15000,25000,100000]){
    race.started=time>2000;race.startedAt=3000;race.countdownSeconds=20;race.finished=time===100000;race.winner=race.finished?1:null;
    const view=nightDisplayRound(race,time);for(const field of ['members','memberResults','redemptions','hostUid','hostUsername','inviteToken','displayToken','isHost','fundingMode'])assert.equal(view[field],undefined);
    assert.equal(view.totalPool,time>=3000?12345:undefined);assert.equal(view.seed!==undefined,time>=23000);assert.equal(view.odds!==undefined,time>=3000);
    assert.ok(!view.odds||view.odds.every(row=>!('totalOnHorse' in row)));
  }
});
test('invalid Race Night formats and conditions are rejected before creating a room',()=>{
  for(const config of [{},{name:'x',raceType:'magic_dice',condition:'fog',entryMode:'bets'},{name:'x',raceType:'__proto__',condition:'sunny',entryMode:'bets'},{name:'x',raceType:'standard',condition:'sunny',entryMode:'other'}])assert.throws(()=>nightRaceConfig(config));
});

test('host reminders target unconfirmed drafts, stay private and leave the start available',async()=>{
  const {createRaceNightGateway}=await import('../functions/race-night.mjs');
  let now=1000;
  const code='NIGHTQ',displayToken='d'.repeat(32);
  const members={Host:{uid:'host'},Jim:{uid:'idle'},Sam:{uid:'sam',isGuest:true}};
  const room={...night,members,roundNumber:1,closed:false,displayToken};
  const race=newNightRound(room,1,nightRaceConfig({name:'Reminder race',raceType:'standard',condition:'sunny',entryMode:'bets'}),now);
  const docs=new Map([
    ['users/host',{username:'Host'}],['users/idle',{username:'Jim'}],
    ['privateNights/'+code,room],['privateNights/'+code+'/rounds/1',{number:1,races:{[race.code]:race}}],
  ]);
  const doc=path=>({path,get:async()=>({exists:docs.has(path),data:()=>structuredClone(docs.get(path))})});
  const gateway=createRaceNightGateway({doc,runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>docs.set(ref.path,structuredClone(value))})},{clock:()=>now});
  const auth=uid=>({uid,token:{firebase:{sign_in_provider:uid==='sam'?'anonymous':'password'}}});
  const send=(uid,action,data,roundNumber=1)=>gateway.act({auth:auth(uid),data:{code,action,payload:{roundNumber,data}}});
  const read=uid=>gateway.read({auth:auth(uid),data:{code}});
  await send('sam','draftStatus',{pending:true});
  assert.equal((await read('host')).race.members.Sam.draftPending,true);
  assert.equal((await read('idle')).race.members.Sam.draftPending,undefined);
  assert.equal((await read('host')).race.members.Sam.pot,0);
  await assert.rejects(()=>send('idle','remindBets'),error=>error.code==='permission-denied');
  await assert.rejects(()=>send('sam','draftStatus',{pending:false},2),error=>error.code==='failed-precondition');
  await send('host','remindBets');
  assert.equal((await read('sam')).race.members.Sam.confirmReminderAt,now);
  assert.equal((await read('idle')).race.members.Jim.confirmReminderAt,undefined);
  assert.equal((await gateway.read({data:{code,view:'display',token:displayToken}})).race.members,undefined);
  await send('sam','confirm',{0:20});
  assert.equal((await read('host')).race.members.Sam.draftPending,false);
  await send('idle','draftStatus',{pending:true});
  now+=500;
  const started=await send('host','start');
  assert.equal(started.race.started,true);
  assert.equal(started.race.oddsView.totalPool,20);
  await assert.rejects(()=>send('idle','confirm',{0:5}),/Betting has closed/);
  await assert.rejects(()=>send('host','remindBets'),/Betting has closed/);
});
