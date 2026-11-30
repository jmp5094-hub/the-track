import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRaceStore} from '../functions/race-store.mjs';
import {privateRoomView} from '../functions/private-access.mjs';
import {privateAuctionState} from '../functions/private-auction.mjs';
import {nightDisplayRound} from '../functions/race-night.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../functions/race-rules.mjs';
import {raceTimeline} from '../functions/race-timeline.mjs';
function fixture(){
  let time=1000000;const users=Array.from({length:6},(_,i)=>({uid:'player-'+i,username:'Player '+i}));
  const records=new Map(users.flatMap(u=>['users','bank','bets','history'].map(c=>[c+'/'+u.uid,c==='users'?{balance:0,username:u.username}:{untouched:true}]))),before=structuredClone(records),writes=[];
  const store=createRaceStore({ref:(c,id)=>c+'/'+id,transact:async fn=>fn({get:async key=>({exists:()=>records.has(key),data:()=>structuredClone(records.get(key))}),set:(key,value)=>{writes.push(key);records.set(key,structuredClone(value));}})},{clock:()=>time});
  const act=(who,action,payload)=>store.privateRace(users[who],'AUCTQA',action,payload),room=()=>records.get('global/privateRaces').races.AUCTQA;
  return {users,records,before,writes,act,room,now:()=>time,advance:n=>{time+=n;}};
}
test('accepted bid receipt survives outbids and reconnects without exposing other bids or identities',async()=>{
  const f=fixture();await f.act(0,'create',{entryMode:'auction',raceType:'standard',condition:'sunny',name:'Receipt QA'});
  await f.act(1,'join');await f.act(2,'join');await f.act(0,'openAuction');await f.act(1,'auctionBid',{horse:0,amount:15});await f.act(2,'auctionBid',{horse:0,amount:20});
  const one=privateRoomView(f.room(),f.users[1].uid,f.now()),two=privateRoomView(f.room(),f.users[2].uid,f.now());
  assert.deepEqual(one.auction.yourBid,{horseId:0,amount:15,at:f.now()});assert.equal(two.auction.yourBid.amount,20);assert.equal(one.auction.topBid.username,f.users[2].username);
  assert.equal(one.auction.bidderLastBids,undefined);assert.equal(JSON.stringify(one).includes(f.users[2].uid),false);assert.equal(nightDisplayRound(f.room(),f.now()).auction.yourBid,undefined);
  await assert.rejects(()=>f.act(1,'auctionBid',{horse:0,amount:19}));assert.equal(privateRoomView(f.room(),f.users[1].uid,f.now()).auction.yourBid.amount,15);
});
for(const type of Object.keys(RACE_FORMATS))for(const condition of validConditions(type))test(`private auction ${type}/${condition}: timed lots, separate bets, owner prize and one redemption`,async()=>{
  const f=fixture(),{act,room,advance,users}=f;
  await act(0,'create',{entryMode:'auction',raceType:type,condition,name:'Private auction',started:false});for(let i=1;i<6;i++)await act(i,'join');
  await assert.rejects(()=>act(1,'openAuction'),/host/);await assert.rejects(()=>act(0,'start'),/six auction lots/);await assert.rejects(()=>act(1,'auctionBid',{horse:0,amount:10}),/closed/);
  await act(0,'openAuction');const opened=room().auction.startedAt;await act(0,'openAuction');assert.equal(room().auction.startedAt,opened);
  for(let id=0;id<6;id++){
    await assert.rejects(()=>act(id,'auctionBid',{horse:(id+1)%6,amount:10}),/closed/);
    await act(id,'auctionBid',{horse:id,amount:5+id});
    await assert.rejects(()=>act((id+1)%6,'auctionBid',{horse:id,amount:5+id}),/higher|own/);
    if(id>0)await assert.rejects(()=>act(0,'auctionBid',{horse:id,amount:100}),/own/);
    await act(id,'confirm',{0:1,1:1,2:1,3:1,4:1,5:1});advance(33000);
  }
  const auction=privateAuctionState(room(),f.now());assert.equal(auction.phase,'complete');assert.equal(auction.pot,45);assert.equal(Object.keys(auction.owners).length,6);
  const guestView=privateRoomView(room(),users[1].uid,f.now());assert.equal(guestView.auction.owners[0].uid,undefined);assert.equal(guestView.members[users[0].username].bets,undefined);assert.equal(guestView.oddsView,undefined);
  await act(0,'start');const result=simulateV4(type,condition,room().seed);assert.equal(room().countdownSeconds,20);
  assert.equal(room().openingSeconds,2.4);
  advance(20000+raceTimeline({...result,openingSeconds:room().openingSeconds}).duration-1);await assert.rejects(()=>act(1,'settle'),/running/);advance(1);
  await act(1,'settle');const final=room();assert.equal(final.winner,result.winner);
  for(let id=0;id<6;id++){const ticket=final.memberResults[users[id].username];assert.equal(ticket.betPayout,6);assert.equal(ticket.auctionSpent,5+id);assert.equal(ticket.ownedHorseId,id);assert.equal(ticket.ownerPayout,id===result.winner?45:0);assert.equal(ticket.payout,id===result.winner?51:6);}
  const owner=result.winner;await act(owner,'redeem');const repeat=await act(0,'redeem',{memberName:users[owner].username});assert.equal(repeat.alreadyRedeemed,true);
  await act(0,'settle');assert.ok(room().redemptions[users[owner].username]);
  for(const [key,value] of f.before)assert.deepEqual(f.records.get(key),value);assert.ok(f.writes.every(key=>key==='global/privateRaces'));
});
test('unsold lots, invalid values and late bids cannot change auction prizes',async()=>{
  const f=fixture();await f.act(0,'create',{entryMode:'auction',raceType:'standard',condition:'sunny',started:false});await f.act(1,'join');await f.act(0,'openAuction');
  for(const amount of [NaN,Infinity,-1,4,1000001])await assert.rejects(()=>f.act(1,'auctionBid',{horse:0,amount}),/higher/);
  f.advance(30000);await assert.rejects(()=>f.act(1,'auctionBid',{horse:0,amount:100}),/closed/);f.advance(168000);
  const auction=privateAuctionState(f.room(),f.now());assert.equal(auction.pot,0);assert.ok(Object.values(auction.owners).every(owner=>owner===null));await f.act(0,'start');
  await assert.rejects(()=>f.act(0,'openAuction'),/cannot/);await assert.rejects(()=>f.act(1,'auctionBid',{horse:5,amount:10}),/closed/);
});

test('late accepted bids extend the shared close by three seconds, without changing accepted owners',async()=>{
  const f=fixture();await f.act(0,'create',{entryMode:'auction',raceType:'standard',condition:'sunny',started:false});await f.act(1,'join');await f.act(2,'join');await f.act(0,'openAuction');const start=f.now();
  f.advance(19999);await f.act(1,'auctionBid',{horse:0,amount:5});assert.equal(privateAuctionState(f.room(),f.now()).lotEndsAt,start+30000);
  f.advance(1);await f.act(2,'auctionBid',{horse:0,amount:6});assert.equal(privateAuctionState(f.room(),f.now()).lotEndsAt,start+33000);
  await assert.rejects(()=>f.act(1,'auctionBid',{horse:0,amount:6}),/higher/);assert.equal(f.room().auction.extensions[0],3000);
  await f.act(1,'auctionBid',{horse:0,amount:7});assert.equal(f.room().auction.extensions[0],3000,'remaining time above ten seconds does not extend again');
  f.advance(3000);await f.act(2,'auctionBid',{horse:0,amount:8});assert.equal(privateAuctionState(f.room(),f.now()).lotEndsAt,start+36000);assert.equal(f.room().auction.extensions[0],6000);
  f.advance(12999);assert.equal(privateAuctionState(f.room(),f.now()).phase,'live');f.advance(1);const result=privateAuctionState(f.room(),f.now());assert.equal(result.phase,'result');assert.equal(result.result.winner.username,'Player 2');assert.equal(result.result.winner.amount,8);assert.equal(result.nextLotAt,start+39000);
  await assert.rejects(()=>f.act(1,'auctionBid',{horse:0,amount:100}),/closed/);await assert.rejects(()=>f.act(0,'start'),/six auction lots/);
  const view=privateRoomView(f.room(),f.users[1].uid,f.now()).auction;assert.equal(view.result.winner.uid,undefined);assert.equal(view.owners[0].uid,undefined);assert.equal(view.highBids,undefined);
  f.advance(2999);assert.equal(privateAuctionState(f.room(),f.now()).phase,'result');f.advance(1);const next=privateAuctionState(f.room(),f.now());assert.equal(next.phase,'live');assert.equal(next.currentHorseId,1);assert.equal(next.lotEndsAt,start+69000);await assert.rejects(()=>f.act(2,'auctionBid',{horse:1,amount:10}),/own/);
});

test('all six lots include a three-second sold or unsold presentation, including the final horse',()=>{
  const race={entryMode:'auction',auction:{version:2,startedAt:1000,extensions:{},highBids:{0:{uid:'a',username:'A',amount:5},5:{uid:'b',username:'B',amount:20}}}};
  for(let id=0;id<6;id++){const close=1000+id*33000+30000;assert.equal(privateAuctionState(race,close-1).currentHorseId,id);const result=privateAuctionState(race,close);assert.equal(result.phase,'result');assert.equal(result.result.horseId,id);assert.equal(Object.keys(result.owners).length,id+1);assert.equal(result.result.winner?.amount??null,id===0?5:id===5?20:null);assert.equal(privateAuctionState(race,close+2999).phase,'result');}
  assert.equal(privateAuctionState(race,199000).phase,'complete');assert.equal(privateAuctionState(race,199000).pot,25);
});

test('auctions already open on the old schedule keep their original deadlines and prizes',()=>{
  const race={entryMode:'auction',auction:{startedAt:1000,highBids:{0:{uid:'a',username:'A',amount:9}}}};
  assert.equal(privateAuctionState(race,30999).currentHorseId,0);const next=privateAuctionState(race,31000);assert.equal(next.phase,'live');assert.equal(next.currentHorseId,1);assert.equal(next.lotEndsAt,61000);assert.equal(next.owners[0].amount,9);assert.equal(privateAuctionState(race,181000).phase,'complete');
});
