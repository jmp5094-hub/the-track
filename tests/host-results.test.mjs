import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hostResultRows} from '../src/site/host-results.mjs';
import {privateRoomView} from '../functions/private-access.mjs';

const fixture=()=>({hostUid:'host',hostUsername:'Host',finished:true,winner:1,entryMode:'auction',members:{Host:{uid:'host',watching:true},Alice:{uid:'alice',confirmed:true,bets:{0:10,1:20}},Bob:{uid:'bob',confirmed:true,bets:{3:30}},Carol:{uid:'carol',confirmed:true,bets:{1:15}}},auction:{owners:{1:{uid:'alice',username:'Alice',amount:25},3:{uid:'bob',username:'Bob',amount:40}}},memberResults:{Host:{payout:0,bets:{}},Alice:{bets:{0:10,1:20},payout:107.86,betPayout:42.86,ownerPayout:65,auctionSpent:25,ownedHorseId:1},Bob:{bets:{3:30},payout:0,betPayout:0,ownerPayout:0,auctionSpent:40,ownedHorseId:3},Carol:{bets:{1:15},payout:32.14,betPayout:32.14,ownerPayout:0}},redemptions:{Alice:{redeemedAt:123,redeemedByRole:'host'}}});
test('host sees losing and winning bets, auction purchases, authoritative prizes and redemption',()=>{
 const race=privateRoomView(fixture(),'host'),rows=hostResultRows(race);
 assert.equal(rows.length,4);
 const alice=rows.find(r=>r.name==='Alice'),bob=rows.find(r=>r.name==='Bob');
 assert.equal(alice.total,107.86);assert.equal(alice.receipt.redeemedAt,123);
 assert.deepEqual(alice.entries,[{kind:'Bet',horseId:0,amount:10,payout:0},{kind:'Bet',horseId:1,amount:20,payout:42.86},{kind:'Auction',horseId:1,amount:25,payout:65}]);
 assert.deepEqual(bob.entries,[{kind:'Bet',horseId:3,amount:30,payout:0},{kind:'Auction',horseId:3,amount:40,payout:0}]);
 assert.equal(rows.find(r=>r.name==='Host').entries.length,0);
});
test('regular results preserve recorded amounts even when displayed odds are rounded',()=>{
 const [row]=hostResultRows({isHost:true,finished:true,winner:0,memberResults:{A:{bets:{0:3,1:7},odds:{0:3.33},payout:10}}});
 assert.equal(row.entries[0].payout,10);assert.equal(row.entries[1].payout,0);assert.equal(row.total,10);
});
test('pending results are never labeled lost and unconfirmed drafts are excluded',()=>{
 const [row]=hostResultRows({isHost:true,finished:false,members:{A:{confirmed:true,bets:{0:10}}}});
 assert.equal(row.total,null);assert.equal(row.entries[0].payout,null);
 assert.deepEqual(hostResultRows({isHost:true,members:{A:{confirmed:false,bets:{0:10}}}})[0].entries,[]);
});
test('guests never receive other players bets/results or render host records',()=>{
 const guest=privateRoomView(fixture(),'alice');assert.deepEqual(Object.keys(guest.memberResults),['Alice']);assert.equal(guest.members.Bob.bets,undefined);assert.deepEqual(hostResultRows(guest),[]);
 assert.deepEqual(hostResultRows({...fixture(),isHost:false}),[]);assert.deepEqual(hostResultRows(null),[]);
});
test('older results can show recorded auction purchases without an owners map',()=>{
 const [row]=hostResultRows({isHost:true,finished:true,winner:2,memberResults:{A:{ownedHorseId:2,auctionSpent:20,payout:80,ownerPayout:80}}});
 assert.deepEqual(row.entries,[{kind:'Auction',horseId:2,amount:20,payout:80}]);
});
test('unsold auction horses have no owner or purchase row',()=>{
 const rows=hostResultRows({isHost:true,auction:{owners:{0:null,1:null}},members:{Host:{watching:true}}});assert.equal(rows.length,1);assert.deepEqual(rows[0].entries,[]);
});

test('recorded refunds appear against the original entries and stay out of winnings',()=>{
  const race={isHost:true,finished:true,winner:1,auction:{owners:{2:{username:'A',amount:20.25}}},
    memberResults:{A:{bets:{0:3,2:4},payout:27.25,betPayout:0,ownerPayout:0,betRefund:7,auctionRefund:20.25}}};
  const [row]=hostResultRows(race);
  assert.equal(row.refund,27.25);
  assert.deepEqual(row.entries.map(({refunded,payout})=>[refunded,payout]),[[true,3],[true,4],[true,20.25]]);
});
