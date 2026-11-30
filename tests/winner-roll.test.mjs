import {test} from 'node:test';
import assert from 'node:assert/strict';
import {winnerRollEntries,WINNER_CIRCLE_HOLD_MS} from '../src/site/winner-roll.mjs';

test('host winners roll uses settled prizes only, without exposing losing tickets or stakes',()=>{
  const race={isHost:true,finished:true,memberResults:{Winner:{payout:61.37,pot:5000,bets:{0:5000}},Loser:{payout:0,pot:9000},Watching:{payout:0}}};
  assert.deepEqual(winnerRollEntries(race),[{name:'Winner',total:61.37,betPayout:61.37,ownerPayout:0}]);
  assert.equal(WINNER_CIRCLE_HOLD_MS,4000);
});
test('auction owner is first and a combined prize has one player entry with its exact breakdown',()=>{
  const race={isHost:true,finished:true,entryMode:'auction',memberResults:{Bettor:{payout:300.28,betPayout:300.28,ownerPayout:0},Owner:{payout:81.53,betPayout:31.28,ownerPayout:50.25},Loser:{payout:0}}};
  assert.deepEqual(winnerRollEntries(race),[{name:'Owner',total:81.53,betPayout:31.28,ownerPayout:50.25},{name:'Bettor',total:300.28,betPayout:300.28,ownerPayout:0}]);
});
test('an owner-only win and a regular betting win do not use auction bid amounts as winnings',()=>{
  assert.deepEqual(winnerRollEntries({isHost:true,finished:true,auction:{pot:9999},memberResults:{Owner:{payout:45,ownerPayout:45,betPayout:0,auctionSpent:5}}}),[{name:'Owner',total:45,ownerPayout:45,betPayout:0}]);
});
test('guests, unfinished races and invalid prizes never produce a shared winners roll',()=>{
  const race={isHost:true,finished:true,memberResults:{Winner:{payout:10}}};
  assert.deepEqual(winnerRollEntries({...race,isHost:false}),[]);
  assert.deepEqual(winnerRollEntries({...race,finished:false}),[]);
  assert.deepEqual(winnerRollEntries({isHost:true,finished:true}),[]);
  assert.deepEqual(winnerRollEntries({...race,memberResults:{A:{payout:NaN},B:{payout:Infinity},C:{payout:-5}}}),[]);
});
test('every winning player is included with no fixed player limit and deterministic ordering',()=>{
  const rows=winnerRollEntries({isHost:true,finished:true,memberResults:Object.fromEntries(Array.from({length:150},(_,i)=>['Player '+String(i).padStart(3,'0'),{payout:2.5}]))});
  assert.equal(rows.length,150);assert.equal(rows[0].name,'Player 000');assert.equal(rows.at(-1).name,'Player 149');
});
