import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,setDoc,terminate} from 'firebase/firestore';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';

test('private prize redemption is authorized, permanent and atomic',async t=>{
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
  const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin');
  const app=admin.initializeApp({projectId:'demo-track'},'redemption-'+Date.now()),db=app.firestore(),clients=[];
  const denied=e=>e.code==='functions/permission-denied'||e.code==='permission-denied';
  try{
    for(const name of ['host','guest','other','loser','outsider','anonymous']){
      const clientApp=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},'redemption-'+name+'-'+Date.now());
      const auth=getAuth(clientApp);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      if(name!=='anonymous')await createUserWithEmailAndPassword(auth, 'qa-'+name+'-'+Date.now()+'@track.test', 'Local-test-2026!');
      const clientDb=getFirestore(clientApp);connectFirestoreEmulator(clientDb,'127.0.0.1',8080);
      const functions=getFunctions(clientApp);connectFunctionsEmulator(functions,'127.0.0.1',5001);
      clients.push({name,app:clientApp,db:clientDb,uid:auth.currentUser?.uid,call:async(fn,data={})=>(await httpsCallable(functions,fn)(data)).data});
      if(auth.currentUser)await db.doc('users/'+auth.currentUser.uid).set({username:name,balance:0});
    }
    const [host,guest,other,loser,outsider,anonymous]=clients;
    const room={code:'PRIZES',name:'Free family game fixture',hostUid:host.uid,hostUsername:'host',raceType:'standard',condition:'sunny',seed:33,engineVersion:3,
      started:true,startedAt:0,countdownSeconds:20,finished:true,finishedAt:Date.now()-600000,
      members:Object.fromEntries([host,guest,other,loser].map(c=>[c.name,{uid:c.uid,bets:['guest','other'].includes(c.name)?{0:1,1:1,2:1,3:1,4:1,5:1}:{},pot:['guest','other'].includes(c.name)?6:0}])),
      memberResults:{host:{payout:0},guest:{payout:6,won:true},other:{payout:6,won:true},loser:{payout:0,won:false}}};
    await db.doc('global/privateRaces').set({races:{PRIZES:room,DOUBLE:{...room,code:'DOUBLE'},UNFINS:{...room,code:'UNFINS',finished:false}}});
    const redeem=(client,memberName,code='PRIZES',extra={})=>client.call('privateRoomAction',{code,action:'redeem',payload:{memberName,...extra},uid:host.uid,isHost:true});
    await t.test('anonymous, outsiders and guests claiming another player cannot redeem',async()=>{
      await assert.rejects(()=>redeem(anonymous,'guest'),e=>e.code==='functions/unauthenticated');
      await assert.rejects(()=>redeem(outsider,'guest'),denied);
      await assert.rejects(()=>redeem(guest,'other'),denied);
      await db.doc('users/'+outsider.uid).update({username:'host'});
      await assert.rejects(()=>redeem(outsider,'guest'),denied);
      await assert.rejects(()=>redeem(loser,'loser'),e=>e.code==='functions/failed-precondition');
      await assert.rejects(()=>redeem(guest,'guest','UNFINS'),e=>e.code==='functions/failed-precondition');
      await assert.rejects(()=>redeem(host,'missing'),e=>e.code==='functions/not-found');
      assert.equal((await db.doc('global/privateRaces').get()).data().races.PRIZES.redemptions,undefined);
    });
    await t.test('player and host can claim, with server timestamps and unchanged balances',async()=>{
      const own=await redeem(guest,'guest','PRIZES',{redeemedAt:1,redeemedByUid:host.uid});
      const hosted=await redeem(host,'other');
      assert.equal(own.alreadyRedeemed,false);assert.equal(hosted.alreadyRedeemed,false);
      assert.equal(own.race.redemptions.guest.redeemedByRole,'player');assert.equal(hosted.race.redemptions.other.redeemedByRole,'host');
      assert.ok(own.race.redemptions.guest.redeemedAt>1700000000000);
      const saved=(await db.doc('global/privateRaces').get()).data().races.PRIZES;
      assert.equal(saved.redemptions.guest.redeemedByUid,guest.uid);
      for(const client of [host,guest,other])assert.equal((await db.doc('users/'+client.uid).get()).data().balance,0);
    });
    await t.test('simultaneous host and player requests create exactly one receipt',async()=>{
      const attempts=await Promise.all([redeem(host,'guest','DOUBLE'),redeem(guest,'guest','DOUBLE')]);
      assert.deepEqual(attempts.map(r=>r.alreadyRedeemed).sort(),[false,true]);
      assert.deepEqual(attempts[0].race.redemptions.guest,attempts[1].race.redemptions.guest);
      const repeat=await redeem(host,'guest','DOUBLE');assert.equal(repeat.alreadyRedeemed,true);
      assert.deepEqual(repeat.race.redemptions.guest,attempts[0].race.redemptions.guest);
    });
    await t.test('guests see only their receipt and cannot clear redemption through direct writes',async()=>{
      const hostView=(await host.call('readPrivateRooms')).races.PRIZES;
      assert.deepEqual(Object.keys(hostView.redemptions).sort(),['guest','other']);
      for(const client of [guest,other]){
        const view=(await client.call('readPrivateRooms')).races.PRIZES;
        assert.deepEqual(Object.keys(view.redemptions),[client.name]);assert.equal(view.redemptions[client.name].redeemedByUid,undefined);
        await assert.rejects(()=>setDoc(doc(client.db,'global','privateRaces'),{races:{PRIZES:{...room,redemptions:{}}}}),denied);
      }
      assert.deepEqual((await outsider.call('readPrivateRooms')).races,{});
    });
    await t.test('revisiting the result and renaming a profile cannot reset redemption',async()=>{
      const before=(await host.call('readPrivateRooms')).races.PRIZES.redemptions;
      const revisit=await host.call('privateRoomAction',{code:'PRIZES',action:'settle'});
      assert.deepEqual(revisit.race.redemptions,before);
      await db.doc('users/'+guest.uid).update({username:'renamed_guest'});
      const repeat=await redeem(guest,'guest');assert.equal(repeat.alreadyRedeemed,true);
      assert.deepEqual(repeat.race.redemptions.guest,before.guest);
    });
  }finally{for(const client of clients){await terminate(client.db);await deleteApp(client.app);}await app.delete();}
});
