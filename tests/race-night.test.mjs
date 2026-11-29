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
