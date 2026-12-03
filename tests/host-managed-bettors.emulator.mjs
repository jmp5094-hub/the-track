import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword,signInAnonymously} from 'firebase/auth';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';

test('host-entered family bettors: authenticated privacy, cutoff, results, redemption and next race',async t=>{
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
  const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin'),adminApp=admin.initializeApp({projectId:'demo-track'},'manual-'+Date.now()),db=adminApp.firestore(),clients=[];
  const code='MANUAL',config={name:'Family',raceType:'standard',condition:'sunny',entryMode:'bets',horses:['A','B','C','D','E','F']};
  const act=(client,action,payload={})=>client.call('raceNightAction',{code,action,payload});
  const read=(client,view,token)=>client.call('readRaceNight',{code,view,token});
  const raw=async n=>Object.values((await db.doc(`privateNights/${code}/rounds/${n}`).get()).data().races)[0];
  const denied=error=>/permission-denied/.test(error.code);
  try{
    await db.recursiveDelete(db.doc('privateNights/'+code));
    for(const name of ['host','member','guest']){
      const app=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},name+Date.now()),auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      if(name==='guest')await signInAnonymously(auth);else await createUserWithEmailAndPassword(auth,`manual-${name}-${Date.now()}@track.test`,'Local-only-2026!');
      const functions=getFunctions(app);connectFunctionsEmulator(functions,'127.0.0.1',5001);clients.push({app,uid:auth.currentUser.uid,call:async(fn,data)=>(await httpsCallable(functions,fn)(data)).data});
      if(name!=='guest')await db.doc('users/'+auth.currentUser.uid).set({username:name,balance:777});
    }
    const [host,member,guest]=clients;
    const created=await act(host,'create',{name:'Family room',race:config}),invite=created.night.inviteToken,display=created.night.displayToken;
    await act(member,'join');await act(guest,'join',{token:invite,name:'Guest'});
    const add={roundNumber:1,data:{name:'Grandma',requestId:'family-entry-123456'}};
    await t.test('host-only identity, idempotent add, privacy and no bank records',async()=>{
      for(const client of [member,guest])await assert.rejects(()=>act(client,'manualAdd',add),denied);
      await Promise.all([act(host,'manualAdd',add),act(host,'manualAdd',add)]);
      assert.equal(Object.keys((await raw(1)).members).length,4);
      await act(host,'manualConfirm',{roundNumber:1,data:{memberName:'Grandma',bets:{0:10,1:10,2:10,3:10,4:10,5:10}}});
      await act(guest,'confirm',{roundNumber:1,data:{0:1,1:1,2:1,3:1,4:1,5:1}});
      for(const client of [member,guest]){
        for(const field of ['bets','pot','hostManaged','uid'])assert.equal((await read(client)).race.members.Grandma[field],undefined);
        await assert.rejects(()=>act(client,'manualConfirm',{roundNumber:1,data:{memberName:'Grandma',bets:{0:100}}}),denied);
      }
      assert.equal((await read(host)).race.oddsView.totalPool,66);assert.equal((await read(host,'display',display)).race.members,undefined);
      await assert.rejects(()=>act(host,'manualConfirm',{roundNumber:1,data:{memberName:'Guest',bets:{0:100}}}),denied);
      const offline=(await raw(1)).members.Grandma.uid;
      for(const collection of ['users','bets','bank','history'])assert.equal((await db.doc(collection+'/'+offline).get()).exists,false);
      assert.equal((await db.collection(`privateNightMemberships/${offline}/nights`).get()).size,0);
    });
    await t.test('bets lock at start; exact payouts and concurrent redemption are preserved',async()=>{
      await act(host,'start',{roundNumber:1});
      await assert.rejects(()=>act(host,'manualConfirm',{roundNumber:1,data:{memberName:'Grandma',bets:{0:100}}}),/closed/);
      await assert.rejects(()=>act(host,'manualAdd',{roundNumber:1,data:{name:'Late',requestId:'family-entry-654321'}}),/closed/);
      await db.doc(`privateNights/${code}/rounds/1`).update({[`races.${code}-1.startedAt`]:Date.now()-1000000});await act(host,'settle',{roundNumber:1});
      const result=(await read(host)).race.memberResults.Grandma;assert.equal(result.payout,60);
      assert.equal((await read(guest)).race.memberResults.Grandma,undefined);
      await assert.rejects(()=>act(guest,'redeem',{roundNumber:1,data:{memberName:'Grandma'}}),denied);
      const claims=await Promise.all([act(host,'redeem',{roundNumber:1,data:{memberName:'Grandma'}}),act(host,'redeem',{roundNumber:1,data:{memberName:'Grandma'}})]);
      assert.deepEqual(claims.map(c=>c.alreadyRedeemed).sort(),[false,true]);
    });
    await t.test('next race retains bettors, clears bets, rejects stale entries and supports auction race betting',async()=>{
      const old=await raw(1);await act(host,'next',{expectedRound:1,race:{...config,entryMode:'auction'}});
      const next=(await read(host)).race;assert.equal(next.members.Grandma.hostManaged,true);assert.deepEqual(next.members.Grandma.bets,{});assert.equal(next.members.Grandma.confirmed,false);
      await assert.rejects(()=>act(host,'manualConfirm',{roundNumber:1,data:{memberName:'Grandma',bets:{0:30}}}),/new race/);
      await act(host,'manualConfirm',{roundNumber:2,data:{memberName:'Grandma',bets:{0:5,1:5,2:5,3:5,4:5,5:5}}});
      await act(host,'openAuction',{roundNumber:2});await db.doc(`privateNights/${code}/rounds/2`).update({[`races.${code}-2.auction.startedAt`]:Date.now()-199000});await act(host,'start',{roundNumber:2});
      await db.doc(`privateNights/${code}/rounds/2`).update({[`races.${code}-2.startedAt`]:Date.now()-1000000});await act(host,'settle',{roundNumber:2});
      assert.equal((await read(host)).race.memberResults.Grandma.payout,30);assert.deepEqual(await raw(1),old);
      assert.equal((await db.doc('users/'+host.uid).get()).data().balance,777);assert.equal((await db.doc('users/'+member.uid).get()).data().balance,777);
      assert.ok((await read(host,'tickets')).tickets.find(r=>r.roundNumber===1).redemptions.Grandma);
    });
  }finally{for(const client of clients)await deleteApp(client.app);await adminApp.delete();}
});
