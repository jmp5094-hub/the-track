import {raceTimeline} from '../functions/race-timeline.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRaceStore} from '../functions/race-store.mjs';
import {RACE_FORMATS,validConditions,privateSeed,simulateV4} from '../functions/race-rules.mjs';

function setup(){
  let now=1000000;const writes=[];
  const financial=new Map(['host','guest'].flatMap(name=>[
    ['users/'+name,{balance:0,username:name}],['bank/'+name,{txs:[{id:'existing',amount:25}]}],
    ['bets/'+name,{confirmed:{publicRace:{bets:{0:5},pot:5}},settled:{olderPublicRace:{payout:9}}}],
    ['history/'+name,{entries:[{raceId:'olderPublicRace',amount:5,payout:9}]}]
  ]));
  const records=new Map(structuredClone([...financial]));
  const store=createRaceStore({ref:(c,id)=>c+'/'+id,transact:async fn=>fn({
    get:async key=>({exists:()=>records.has(key),data:()=>structuredClone(records.get(key))}),
    set:(key,value)=>{writes.push(key);records.set(key,structuredClone(value));},
    update:(key,value)=>{writes.push(key);records.set(key,{...records.get(key),...value});}
  })},{clock:()=>now});
  return {store,records,writes,financial,setTime:time=>{now=time;}};
}
const host={uid:'host',username:'host'},guest={uid:'guest',username:'guest'};
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type)){
  test(`private ${type}/${condition}: zero-bank entries, edits, results and redemption never touch financial records`,async()=>{
    const {store,records,writes,financial,setTime}=setup(),code='FUNDQA';
    const outcome=simulateV4(type,condition,privateSeed(code));
    await store.privateRace(host,code,'create',{name:'Free family game',raceType:type,condition,started:false,finished:false});
    await store.privateRace(guest,code,'join');
    await store.privateRace(host,code,'confirm',{[outcome.winner]:10});
    await store.privateRace(host,code,'confirm',{[outcome.winner]:25});
    await store.privateRace(host,code,'confirm',{[outcome.winner]:10});
    await store.privateRace(guest,code,'confirm',{[outcome.winner]:30});
    const {race}=await store.privateRace(host,code,'start');
    assert.equal(race.fundingMode,'private-play-money');assert.equal(race.countdownSeconds,20);
    assert.equal(race.members.host.debited,false);
    assert.equal(race.openingSeconds,4);
    const finish=race.startedAt+20000+raceTimeline({...outcome,openingSeconds:race.openingSeconds}).duration;
    setTime(finish-1);await assert.rejects(()=>store.privateRace(host,code,'settle'),/still running/);
    setTime(finish);
    const settled=await store.privateRace(host,code,'settle');
    assert.equal(settled.race.memberResults.host.payout,10);assert.equal(settled.race.memberResults.guest.payout,30);
    await store.privateRace(guest,code,'settle');
    await store.privateRace(host,code,'redeem',{memberName:'guest'});
    const repeat=await store.privateRace(guest,code,'redeem');assert.equal(repeat.alreadyRedeemed,true);
    await store.privateRace(host,code,'settle');
    for(const [key,value] of financial)assert.deepEqual(records.get(key),value,key+' must not change');
    assert.ok(writes.every(key=>key==='global/privateRaces'));
  });
}

test('legacy bank-funded entries can be edited without another debit or refund; original deduction remains auditable',async()=>{
  const {store,records}=setup();
  records.set('global/privateRaces',{races:{LEGACY:{code:'LEGACY',hostUid:'host',hostUsername:'host',raceType:'standard',condition:'sunny',started:false,finished:false,members:{host:{uid:'host',bets:{0:50},pot:50,confirmed:true,debited:true}}}}});
  await store.privateRace(host,'LEGACY','confirm',{1:80});
  const edited=await store.privateRace(host,'LEGACY','confirm',{2:100});
  assert.equal(edited.race.members.host.pot,100);assert.equal(edited.race.members.host.legacyBankDebit,50);assert.equal(edited.race.members.host.debited,false);
  assert.equal(records.get('users/host').balance,0);
});

test('private races cannot accidentally enter the public bank-funded ticket path',async()=>{
  const {store,writes}=setup();
  for(const race of [{id:'private_FUNDQA'},{id:'wrong-route',_privateCode:'FUNDQA'}]){
    await assert.rejects(()=>store.confirmTicket(host,race,{0:10}),/separate play money/);
    await assert.rejects(()=>store.settleTicket(host,race),/separate play money/);
  }
  assert.deepEqual(writes,[]);
});

test('free private entries still reject invalid or overflowing amounts',async()=>{
  const {store}=setup();await store.privateRace(host,'FUNDQA','create',{name:'Amounts',raceType:'standard',condition:'sunny',started:false});
  for(const input of [{0:-1},{0:NaN},{0:Infinity},{0:1e308},{7:10},{0:0}])await assert.rejects(()=>store.privateRace(host,'FUNDQA','confirm',input));
});

test('settling an unbacked and unsold winner returns both pools once and keeps a redeemable refund ticket',async()=>{
  const {store,records,setTime}=setup(),code='FUNDQA',outcome=simulateV4('standard','sunny',privateSeed(code));
  const other=(outcome.winner+1)%6;
  await store.privateRace(host,code,'create',{raceType:'standard',condition:'sunny',entryMode:'auction',started:false});
  await store.privateRace(guest,code,'join');
  await store.privateRace(host,code,'openAuction');
  setTime(1000000+other*33000+1000);
  await store.privateRace(guest,code,'auctionBid',{horse:other,amount:20.25});
  await store.privateRace(guest,code,'confirm',{[other]:7});
  await store.privateRace(host,code,'confirm',{[other]:13});
  setTime(1250000);
  const {race}=await store.privateRace(host,code,'start');
  assert.equal(race.balancedPayouts,true);
  setTime(2250000);
  const settled=(await store.privateRace(host,code,'settle')).race;
  const refund=settled.memberResults.guest;
  assert.equal(refund.won,false);
  assert.equal(refund.betRefund,7);
  assert.equal(refund.auctionRefund,20.25);
  assert.equal(refund.payout,27.25);
  assert.equal(settled.memberResults.host.payout,13);
  await store.privateRace(guest,code,'redeem',{});
  await store.privateRace(host,code,'settle');
  assert.deepEqual(records.get('global/privateRaces').races[code].memberResults,settled.memberResults);
  assert.ok(records.get('global/privateRaces').races[code].redemptions.guest);
});
