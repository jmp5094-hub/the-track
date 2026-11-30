import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickBids,personalAuctionStatus} from '../src/site/auction-experience.mjs';
import {createAuctionCaller,auctionCueParts} from '../src/broadcast/auction-calls.mjs';
import {readFileSync} from 'node:fs';
const clips={auction:JSON.parse(readFileSync(new URL('../src/broadcast/voice-auction.json',import.meta.url))),odds:JSON.parse(readFileSync(new URL('../src/broadcast/voice-odds.json',import.meta.url)))};
const live=(changes={})=>({phase:'live',startedAt:10000,currentHorseId:0,lotEndsAt:40000,nextLotAt:43000,topBid:{username:'Sarah',amount:15},...changes});
test('quick bids are distinct explicit totals, handle cents and stop at the server limit',()=>{
 assert.deepEqual(quickBids(),[5,10,15]);assert.deepEqual(quickBids(15),[16,20,25]);assert.deepEqual(quickBids(15.25),[16.25,20,25]);assert.deepEqual(quickBids(999999),[1000000]);assert.deepEqual(quickBids(1000000),[]);
});
test('personal auction state distinguishes leading, outbid after reconnect, owned, and won',()=>{
 const race={viewerName:'Sarah',auction:live({ownHorseId:null,yourBid:{horseId:0,amount:10}})};
 assert.equal(personalAuctionStatus(race).kind,'leading');race.auction.topBid={username:'Mike',amount:20};assert.equal(personalAuctionStatus(race).kind,'outbid');race.auction.currentHorseId=1;assert.equal(personalAuctionStatus(race),null);
 race.auction.ownHorseId='0';assert.equal(personalAuctionStatus(race).kind,'owned');race.auction.phase='result';race.auction.result={horseId:0,winner:{username:'Sarah',amount:15}};assert.equal(personalAuctionStatus(race).kind,'won');race.viewerName='Mike';assert.notEqual(personalAuctionStatus(race).kind,'won');
});
test('late bid cancels closing voice, resets closing calls, and sold waits for server result',()=>{
 const caller=createAuctionCaller(),a=live();caller.tick(a,29000);assert.equal(caller.tick(a,30100).cue.key,'last');assert.equal(caller.tick(a,35000).cue.key,'once');assert.equal(caller.tick(a,37400).cue.key,'twice');
 const extended=live({lotEndsAt:43000,nextLotAt:46000,extendedAt:37500,topBid:{username:'Mike',amount:20}}),update=caller.tick(extended,37600,{busy:true});assert.equal(update.stop,true);assert.equal(update.cue.key,'extension');assert.notEqual(caller.tick(extended,43000).cue?.key,'result');
 const result=caller.tick({...extended,phase:'result',currentHorseId:null,topBid:null,result:{horseId:0,winner:{username:'Mike',amount:20}}},43100);assert.equal(result.cue.key,'result');assert.equal(result.cue.amount,20);assert.equal(result.cue.gavel,true);
});
test('mute and reconnect discard stale calls and rapid bids coalesce to the latest amount',()=>{
 const caller=createAuctionCaller(),a=live();caller.tick(a,15000);caller.tick(live({topBid:{username:'Mike',amount:20}}),16000);caller.tick(live({topBid:{username:'Sarah',amount:25}}),16100);const cue=caller.tick(live({topBid:{username:'Sarah',amount:25}}),16400).cue;assert.equal(cue.amount,25);
 const updated=live({topBid:{username:'Mike',amount:30}});assert.equal(caller.tick(updated,17000,{connected:false}).stop,true);assert.equal(caller.tick(updated,17500).cue,undefined);
 caller.tick(live({phase:'complete',currentHorseId:null}),50000,{audible:false});assert.equal(caller.tick(live({phase:'complete',currentHorseId:null}),50100).cue,undefined);
});
test('result voice fits the three-second hold, exact amounts fit when possible, field introduction happens once',()=>{
 const parts=auctionCueParts({parts:['sold'],amount:15},clips,2.8);assert.ok(parts.length>1);assert.equal(parts.at(-1).text.toLowerCase(),'fifteen.');assert.ok(auctionCueParts({parts:['sold'],amount:999999.99},clips,1).length<=1);
 const caller=createAuctionCaller(),a=live({phase:'complete',currentHorseId:null});assert.equal(caller.tick(a,50000).cue.key,'field');assert.equal(caller.tick(a,50100).cue,undefined);
});
