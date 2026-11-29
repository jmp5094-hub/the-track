import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInAnonymously,createUserWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
import {getFirestore,connectFirestoreEmulator,doc,getDoc} from 'firebase/firestore';
test('unused race deletion: creator authorization, revoked invites, atomic start, preserved tickets and bank',async t=>{
 process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin'),adminApp=admin.initializeApp({projectId:'demo-track'},'delete-'+Date.now()),db=adminApp.firestore(),clients=[];
 const config={name:'Unused QA race',raceType:'standard',condition:'sunny',entryMode:'bets',horses:['A','B','C','D','E','F']};
 const denied=e=>['functions/permission-denied','permission-denied'].includes(e.code);
 try{
  for(const name of ['host','member','guest']){const app=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},name+Date.now()),auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});if(name==='guest')await signInAnonymously(auth);else await createUserWithEmailAndPassword(auth,'delete-'+name+Date.now()+'@track.test','Delete-local-2026!');const functions=getFunctions(app);connectFunctionsEmulator(functions,'127.0.0.1',5001);const firestore=getFirestore(app);connectFirestoreEmulator(firestore,'127.0.0.1',8080);clients.push({app,db:firestore,uid:auth.currentUser.uid,name,call:async(fn,data={})=>(await httpsCallable(functions,fn)(data)).data});if(name!=='guest')await db.doc('users/'+auth.currentUser.uid).set({username:name,balance:321});}
  const [host,member,guest]=clients,privateAct=(c,code,action,payload={})=>c.call('privateRoomAction',{code,action,payload}),nightAct=(c,code,action,payload={})=>c.call('raceNightAction',{code,action,payload});
  await t.test('private rooms: only the host deletes; pending bets disappear and old invites fail',async()=>{
   const code='DELTPR';await db.doc('privateRaceArchives/'+code).delete();await db.doc('global/privateRaces').set({races:{}});const created=await privateAct(host,code,'create',config),token=created.race.inviteToken;
   await privateAct(member,code,'join');await guest.call('joinPrivateInvite',{code,token,name:'Cousin'});await privateAct(guest,code,'confirm',{2:17});
   for(const c of [member,guest])await assert.rejects(()=>privateAct(c,code,'delete'),denied);
   const calls=await Promise.all([privateAct(host,code,'delete'),privateAct(host,code,'delete')]);assert.ok(calls.every(r=>r.deleted&&!r.race));
   for(const c of clients){assert.equal((await c.call('readPrivateRooms')).races[code],undefined);await assert.rejects(()=>c.call('previewPrivateInvite',{code,token}),/unavailable/);await assert.rejects(()=>getDoc(doc(c.db,'privateRaceArchives',code)),denied);}
   await assert.rejects(()=>privateAct(member,code,'join'),/not found/);await assert.rejects(()=>privateAct(guest,code,'confirm',{0:50}),/denied/);await assert.rejects(()=>privateAct(host,code,'create',config),/already exists/);
   assert.equal((await db.doc('privateRaceArchives/'+code).get()).data().race.members.Cousin.pot,17);assert.equal((await db.doc('users/'+host.uid).get()).data().balance,321);
  });
  await t.test('Race Night deletion removes every membership and disables invite/display capabilities',async()=>{
   const code='DELTNT';await db.recursiveDelete(db.doc('privateNights/'+code));const made=await nightAct(host,code,'create',{name:'Unused night',race:{...config,entryMode:'auction'}}),token=made.night.inviteToken,display=made.night.displayToken;
   await nightAct(member,code,'join');await nightAct(guest,code,'join',{token,name:'Cousin'});await nightAct(guest,code,'confirm',{roundNumber:1,data:{1:9}});await nightAct(host,code,'openAuction',{roundNumber:1});await nightAct(guest,code,'auctionBid',{roundNumber:1,data:{horse:0,amount:15}});
   for(const c of [member,guest])await assert.rejects(()=>nightAct(c,code,'delete'),denied);await nightAct(host,code,'end');
   assert.equal((await nightAct(host,code,'delete')).deleted,true);assert.equal((await nightAct(host,code,'delete')).deleted,true);
   for(const c of clients){assert.ok(!(await c.call('readRaceNight',{view:'list'})).nights.some(n=>n.code===code));assert.equal((await db.doc(`privateNightMemberships/${c.uid}/nights/${code}`).get()).exists,false);await assert.rejects(()=>c.call('readRaceNight',{code,view:'preview',token}),/unavailable/);await assert.rejects(()=>nightAct(c,code,'join',{token,name:'Cousin'}),/deleted/);}
   await assert.rejects(()=>host.call('readRaceNight',{code,view:'display',token:display}),/unavailable/);await assert.rejects(()=>nightAct(host,code,'create',{name:'Reuse',race:config}),/already in use/);
   assert.equal((await db.doc('users/'+member.uid).get()).data().balance,321);
  });
  await t.test('concurrent start/delete has one winner; no running race is removed',async()=>{
   for(const kind of ['private','night']){const code=kind==='private'?'DELTPX':'DELTNX';await db.doc('privateRaceArchives/'+code).delete();await db.recursiveDelete(db.doc('privateNights/'+code));const act=kind==='private'?privateAct:nightAct;await act(host,code,'create',kind==='private'?config:{name:'Start race conflict',race:config});const results=await Promise.allSettled([act(host,code,'start',{roundNumber:1}),act(host,code,'delete')]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);if(results[0].status==='fulfilled')await assert.rejects(()=>act(host,code,'delete'),/not started|unused/);else await assert.rejects(()=>act(host,code,'start',{roundNumber:1}),/not found|deleted/);}
  });
  await t.test('existing Race Night history and redemption remain intact when deletion is rejected',async()=>{
   const code='DELTPH';await db.recursiveDelete(db.doc('privateNights/'+code));await nightAct(host,code,'create',{name:'Keep history',race:config});await db.doc('privateNights/'+code).update({roundNumber:2});const previous={number:1,races:{old:{code:'old',finished:true,memberResults:{host:{payout:50}},redemptions:{host:{redeemedAt:123}}}}};await db.doc(`privateNights/${code}/rounds/1`).set(previous);await db.doc(`privateNights/${code}/rounds/2`).set({number:2,races:{next:{code:'next',started:false,finished:false}}});await assert.rejects(()=>nightAct(host,code,'delete'),/unused/);assert.deepEqual((await db.doc(`privateNights/${code}/rounds/1`).get()).data(),previous);
  });
 }finally{for(const c of clients)await deleteApp(c.app);await adminApp.delete();}
});
