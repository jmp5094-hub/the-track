import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInAnonymously,createUserWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
import {getFirestore,connectFirestoreEmulator,doc,getDoc} from 'firebase/firestore';
import {simulateV4} from '../functions/race-rules.mjs';
test('Race Night: persistent guests, isolated TV, immutable rounds, auction prizes and single redemption',async t=>{
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin'),adminApp=admin.initializeApp({projectId:'demo-track'},'night-'+Date.now()),db=adminApp.firestore(),clients=[];
  const code='NIGHTQ',config={name:'First race',raceType:'triple_dice',condition:'fog',entryMode:'bets',horses:['A','B','C','D','E','F']};
  const act=(c,action,payload={})=>c.call('raceNightAction',{code,action,payload}),read=(c,view,token,before)=>c.call('readRaceNight',{code,view,token,before});
  const raw=async n=>Object.values((await db.doc(`privateNights/${code}/rounds/${n}`).get()).data().races)[0];
  const denied=e=>['functions/permission-denied','permission-denied'].includes(e.code);
  let invite,display;
  try{
    await db.recursiveDelete(db.doc('privateNights/'+code));
    for(const name of ['host','guest','member','outsider','tv']){
      const app=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},name+Date.now()),auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      if(['host','member'].includes(name))await createUserWithEmailAndPassword(auth,'night-'+name+Date.now()+'@track.test','Local-night-2026!');else if(name!=='tv')await signInAnonymously(auth);
      const functions=getFunctions(app);connectFunctionsEmulator(functions,'127.0.0.1',5001);const firestore=getFirestore(app);connectFirestoreEmulator(firestore,'127.0.0.1',8080);
      clients.push({app,db:firestore,uid:auth.currentUser?.uid,name,call:async(fn,data={})=>(await httpsCallable(functions,fn)(data)).data});if(['host','member'].includes(name))await db.doc('users/'+auth.currentUser.uid).set({username:name,balance:765});
    }
    const [host,guest,member,outsider,tv]=clients;
    await t.test('only accounts create rooms; capabilities are server generated and guests join once',async()=>{
      await assert.rejects(()=>act(guest,'create',{name:'QA',race:config}),denied);
      const created=await act(host,'create',{name:'Family night',race:config,hostUid:guest.uid,displayToken:'x'.repeat(32)});invite=created.night.inviteToken;display=created.night.displayToken;assert.notEqual(invite,display);assert.notEqual(display,'x'.repeat(32));assert.equal(created.race.seed,undefined);
      await act(guest,'join',{token:invite,name:'Cousin Sarah'});await act(member,'join');const resumed=await act(guest,'join',{token:'invalid',name:'Changed name'});assert.equal(resumed.night.viewerName,'Cousin Sarah');
      assert.equal((await read(guest,'list')).nights[0].code,code);await assert.rejects(()=>read(outsider,'preview','bad'),/unavailable/);
      for(const c of [host,guest,outsider])for(const path of ['privateNights/'+code,`privateNights/${code}/rounds/1`,`privateNightMemberships/${host.uid}/nights/${code}`])await assert.rejects(()=>getDoc(doc(c.db,path)),denied);
    });
    await t.test('phone entries are scoped and even an authenticated host gets only the TV projection',async()=>{
      await act(guest,'confirm',{roundNumber:1,data:{0:1,1:1,2:1,3:1,4:1,5:1}});await act(member,'confirm',{roundNumber:1,data:{0:2,1:2,2:2,3:2,4:2,5:2}});
      const own=await read(guest);assert.equal(own.race.members.member.bets,undefined);assert.equal(own.night.inviteToken,undefined);assert.equal(own.night.displayToken,undefined);
      for(const c of [tv,host]){const publicView=await read(c,'display',display);for(const field of ['members','memberResults','redemptions','seed','hostUid'])assert.equal(publicView.race[field],undefined);assert.equal(publicView.night.isHost,undefined);assert.equal(publicView.night.displayToken,undefined);}
      await assert.rejects(()=>read(tv,'display',invite),denied);await assert.rejects(()=>act(outsider,'join',{token:display,name:'Fake guest'}),denied);
      for(const action of ['next','start','openAuction','sound','end','resetDisplay'])await assert.rejects(()=>act(guest,action,{race:config}),denied);
      await assert.rejects(()=>act(host,'next',{expectedRound:1,race:config}),/Finish/);
    });
    await t.test('races use 20 seconds; late arrivals watch, and old entries cannot target a new round',async()=>{
      await act(host,'start',{roundNumber:1});assert.equal((await read(guest)).race.countdownSeconds,20);assert.equal((await read(tv,'display',display)).race.seed,undefined);
      await act(outsider,'join',{token:invite,name:'Late arrival'});assert.equal((await read(outsider)).race.spectating,true);
      await assert.rejects(()=>act(guest,'confirm',{roundNumber:1,data:{0:100}}),/closed/);
      await db.doc(`privateNights/${code}/rounds/1`).update({[`races.${code}-1.startedAt`]:Date.now()-1000000});await act(host,'settle',{roundNumber:1});
      const archived=await raw(1),nextConfig={expectedRound:1,race:{...config,name:'Auction second',entryMode:'auction'}};const calls=await Promise.all([act(host,'next',nextConfig),act(host,'next',nextConfig)]);assert.ok(calls.every(r=>r.night.roundNumber===2));assert.deepEqual(await raw(1),archived);
      const next=(await read(guest)).race;assert.equal(next.roundNumber,2);assert.equal(next.members['Cousin Sarah'].confirmed,false);assert.deepEqual(next.members['Cousin Sarah'].bets,{});assert.ok(next.members['Late arrival']);assert.equal(next.redemptions,undefined);
      await assert.rejects(()=>act(guest,'confirm',{roundNumber:1,data:{0:100}}),/new race/);assert.equal((await read(guest,'tickets')).tickets[0].roundNumber,1);
    });
    await t.test('previous tickets redeem exactly once after the next race opens; other players are denied',async()=>{
      const prize=(await read(guest,'tickets')).tickets[0].memberResults['Cousin Sarah'];assert.equal(prize.payout,6);
      const claims=await Promise.all([act(host,'redeem',{roundNumber:1,data:{memberName:'Cousin Sarah'}}),act(guest,'redeem',{roundNumber:1})]);assert.deepEqual(claims.map(x=>x.alreadyRedeemed).sort(),[false,true]);
      await assert.rejects(()=>act(member,'redeem',{roundNumber:1,data:{memberName:'Cousin Sarah'}}),denied);assert.ok((await read(guest,'tickets')).tickets[0].redemptions['Cousin Sarah']);
    });
    await t.test('carried guests bid in the next auction and their owner prize stays outside the bank',async()=>{
      await act(host,'openAuction',{roundNumber:2});let race=await raw(2);const winner=simulateV4(race.raceType,race.condition,race.seed).winner;
      await db.doc(`privateNights/${code}/rounds/2`).update({[`races.${code}-2.auction.startedAt`]:Date.now()-winner*33000-1000});await act(guest,'auctionBid',{roundNumber:2,data:{horse:winner,amount:25}});
      await db.doc(`privateNights/${code}/rounds/2`).update({[`races.${code}-2.auction.startedAt`]:Date.now()-199000});await act(host,'start',{roundNumber:2});await db.doc(`privateNights/${code}/rounds/2`).update({[`races.${code}-2.startedAt`]:Date.now()-1000000});await act(guest,'settle',{roundNumber:2});
      const result=(await read(guest)).race.memberResults['Cousin Sarah'];assert.equal(result.ownerPayout,25);assert.equal(result.payout,25);assert.equal(result.betPayout,0);
      assert.equal((await db.doc('users/'+host.uid).get()).data().balance,765);assert.equal((await db.doc('users/'+member.uid).get()).data().balance,765);for(const collection of ['users','bets','bank','history'])assert.equal((await db.doc(collection+'/'+guest.uid).get()).exists,false);
    });
    await t.test('sound routing, TV disconnection, end-of-night and persistent tickets',async()=>{
      await act(host,'sound',{output:'phones'});assert.equal((await read(tv,'display',display)).night.soundOutput,'phones');await act(host,'resetDisplay');await assert.rejects(()=>read(tv,'display',display),denied);display=(await read(host)).night.displayToken;
      assert.equal((await read(tv,'display',display)).race.memberResults,undefined);await act(host,'end');assert.equal((await read(guest,'preview',invite)).night.closed,true);await assert.rejects(()=>act(host,'next',{expectedRound:2,race:config}),/Finish/);await act(guest,'redeem',{roundNumber:2});assert.ok((await read(guest,'tickets')).tickets[0].redemptions['Cousin Sarah']);
    });
  }finally{for(const c of clients)await deleteApp(c.app);await adminApp.delete();}
});
