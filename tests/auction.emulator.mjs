import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInAnonymously,createUserWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
import {simulateV4} from '../functions/race-rules.mjs';
test('private auction callable protects guest identities, concurrent bids, bank isolation and prizes',async t=>{
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
  const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin'),app=admin.initializeApp({projectId:'demo-track'},'auction-'+Date.now()),db=app.firestore(),clients=[];
  const denied=e=>e.code==='functions/permission-denied';
  const act=(c,action,payload={})=>c.call('privateRoomAction',{code:'AUCTQA',action,payload});
  try{
    for(const name of ['host','guest','other','outsider']){
      const app=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},name+Date.now()),auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      if(name==='host')await createUserWithEmailAndPassword(auth,'auction-host-'+Date.now()+'@track.test','Local-test-2026!');else await signInAnonymously(auth);
      const functions=getFunctions(app);connectFunctionsEmulator(functions,'127.0.0.1',5001);clients.push({app,uid:auth.currentUser.uid,name,call:async(fn,data={})=>(await httpsCallable(functions,fn)(data)).data});
      if(name==='host')await db.doc('users/'+auth.currentUser.uid).set({username:name,balance:0});
    }
    const [host,guest,other,outsider]=clients;
    await db.doc('global/privateRaces').set({races:{}});
    const created=await act(host,'create',{name:'Private auction QA',raceType:'triple_dice',condition:'fog',entryMode:'auction',horses:['A','B','C','D','E','F']});
    assert.equal(created.race.entryMode,'auction');assert.equal(created.race.engineVersion,4);
    for(const c of [guest,other])await c.call('joinPrivateInvite',{code:'AUCTQA',token:created.race.inviteToken,name:c.name});
    await t.test('only creator opens the auction and starts the race',async()=>{
      await assert.rejects(()=>act(guest,'openAuction'),denied);await assert.rejects(()=>act(outsider,'auctionBid',{horse:0,amount:5}),denied);await assert.rejects(()=>act(host,'start'),/six auction lots/);
      await act(host,'openAuction');
    });
    await t.test('simultaneous late equal bids accept one bidder and one extension',async()=>{
      await db.doc('global/privateRaces').update({'races.AUCTQA.auction.startedAt':Date.now()-21000});
      const attempts=await Promise.allSettled([act(guest,'auctionBid',{horse:0,amount:15,uid:host.uid}),act(other,'auctionBid',{horse:0,amount:15,uid:host.uid})]);
      assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
      const race=(await db.doc('global/privateRaces').get()).data().races.AUCTQA,top=race.auction.highBids[0];
      assert.ok([guest.uid,other.uid].includes(top.uid));assert.equal(top.amount,15);assert.equal(race.auction.extensions[0],3000);
      const view=(await guest.call('readPrivateRooms')).races.AUCTQA;assert.equal(view.auction.topBid.uid,undefined);assert.equal(view.auction.highBids,undefined);
      await db.doc('global/privateRaces').update({'races.AUCTQA.auction.startedAt':Date.now()-37000});
      await assert.rejects(()=>act(guest,'auctionBid',{horse:0,amount:100}),/closed/);
      const winner=clients.find(c=>c.uid===top.uid);await assert.rejects(()=>act(winner,'auctionBid',{horse:1,amount:20}),/own/);
    });
    await t.test('guest bets stay private and settlement includes only authorized prizes',async()=>{
      for(const c of [guest,other])await act(c,'confirm',{0:1,1:1,2:1,3:1,4:1,5:1});
      let raw=(await db.doc('global/privateRaces').get()).data().races.AUCTQA;
      const outcome=simulateV4(raw.raceType,raw.condition,raw.seed);
      if(outcome.winner!==0){await db.doc('global/privateRaces').update({'races.AUCTQA.auction.startedAt':Date.now()-outcome.winner*33000-4000});await act(host,'auctionBid',{horse:outcome.winner,amount:5});}
      await db.doc('global/privateRaces').update({'races.AUCTQA.auction.startedAt':Date.now()-202000});
      const started=await act(host,'start');assert.equal(started.race.countdownSeconds,20);
      const view=(await guest.call('readPrivateRooms')).races.AUCTQA;assert.equal(view.members.other.bets,undefined);assert.equal(view.oddsView.totalPool,12);assert.ok(view.oddsView.horses.every(row=>row.odds===6&&!('totalOnHorse' in row)));assert.equal(view.auction.phase,'complete');
      await db.doc('global/privateRaces').update({'races.AUCTQA.startedAt':Date.now()-1000000});
      const settled=await act(guest,'settle');assert.deepEqual(Object.keys(settled.race.memberResults),['guest']);assert.equal(settled.race.memberResults.guest.betPayout,6);
      raw=(await db.doc('global/privateRaces').get()).data().races.AUCTQA;
      const winnerName=raw.auction.highBids[outcome.winner].username;
      assert.equal(raw.memberResults[winnerName].ownerPayout,15+(outcome.winner===0?0:5));
      const claims=await Promise.all([act(host,'redeem',{memberName:'guest'}),act(guest,'redeem')]);assert.deepEqual(claims.map(x=>x.alreadyRedeemed).sort(),[false,true]);
      await assert.rejects(()=>act(other,'redeem',{memberName:'guest'}),denied);
      for(const c of [guest,other])for(const collection of ['users','bank','bets','history'])assert.equal((await db.doc(collection+'/'+c.uid).get()).exists,false);
      assert.equal((await db.doc('users/'+host.uid).get()).data().balance,0);
    });
  }finally{for(const c of clients)await deleteApp(c.app);await app.delete();}
});
