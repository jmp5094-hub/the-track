import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privateBettingPool,privateReturnsForWinner} from '../functions/private-payouts.mjs';
import {privateRoomView} from '../functions/private-access.mjs';
import {nightDisplayRound} from '../functions/race-night.mjs';

const bettor=(uid,bets)=>({uid,bets,confirmed:true,pot:Object.values(bets).reduce((sum,stake)=>sum+stake,0)});
const recipients=returns=>Object.fromEntries([...returns].map(([name,result])=>[name,result.payout]));
const totalCents=returns=>[...returns.values()].reduce((sum,result)=>sum+Math.round(result.payout*100),0);

test('whole-credit prize shares round together and give tied remainders a stable order',()=>{
  const members={C:bettor('c',{0:1}),B:bettor('b',{0:1}),A:bettor('a',{0:1}),D:bettor('d',{2:97})};
  const expected={A:34,B:33,C:33,D:0};
  assert.deepEqual(recipients(privateReturnsForWinner(privateBettingPool(members),null,0,true)),expected);
  const reversed=Object.fromEntries(Object.entries(members).reverse());
  assert.deepEqual(recipients(privateReturnsForWinner(privateBettingPool(reversed),null,0,true)),expected);
});

test('fractional wagers settle to the cent and preserve the pool for any winning horse',()=>{
  for(let value=1;value<=100;value++){
    const members={A:bettor('a',{0:value,1:0.02}),B:bettor('b',{0:value,2:7.51}),C:bettor('c',{0:value,3:5.92})};
    const pool=privateBettingPool(members);
    for(let winner=0;winner<6;winner++)assert.equal(totalCents(privateReturnsForWinner(pool,null,winner,true)),Number(pool.total));
  }
});

test('unawarded betting and auction pools return to the players who funded each pool',()=>{
  const members={A:bettor('a',{0:3,2:4.25}),B:bettor('b',{1:4})};
  const pool=privateBettingPool(members);
  const auction={owners:{0:{uid:'a',amount:20.5},1:{uid:'b',amount:5}},pot:25.5};
  const returns=privateReturnsForWinner(pool,auction,4,true);
  assert.deepEqual(recipients(returns),{A:27.75,B:9});
  assert.equal(returns.get('A').betRefund,7.25);
  assert.equal(returns.get('A').auctionRefund,20.5);
  assert.equal(returns.get('A').betPayout+returns.get('A').ownerPayout,0);
  assert.equal(totalCents(returns),3675);
  assert.equal(totalCents(privateReturnsForWinner(pool,auction,0,true)),3675);
  assert.equal(totalCents(privateReturnsForWinner(pool,auction,2,true)),3675);
  assert.deepEqual(recipients(privateReturnsForWinner(pool,auction,4,false)),{A:0,B:0});
});

test('the final quote uses the same shares as settlement and is visible only on the bettor’s screen',()=>{
  const members={A:bettor('a',{0:2}),B:bettor('b',{0:1}),C:bettor('c',{2:7})};
  const race={hostUid:'a',hostUsername:'A',entryMode:'auction',balancedPayouts:true,started:true,startedAt:1000,countdownSeconds:20,members,
    horses:['A','B','C','D','E','F'],auction:{startedAt:-200000,highBids:{0:{uid:'a',username:'A',amount:25},1:{uid:'b',username:'B',amount:10}}}};
  assert.deepEqual(privateRoomView(race,'a',1000).ticketPayouts,{0:42});
  const viewer=privateRoomView(race,'b',1000);
  assert.deepEqual(viewer.ticketPayouts,{0:3,1:36});
  assert.equal(viewer.members.A.bets,undefined);
  assert.equal(privateRoomView({...race,started:false},'b',1000).ticketPayouts,undefined);
  assert.equal(nightDisplayRound(race,1000).ticketPayouts,undefined);
});
