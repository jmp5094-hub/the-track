import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInAnonymously,createUserWithEmailAndPassword} from 'firebase/auth';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
test('Christmas creation, invites, private views, tickets and switching back to Classic',async()=>{
 process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin'),adminApp=admin.initializeApp({projectId:'demo-track'},'theme-'+Date.now()),db=adminApp.firestore(),clients=[];
 try{
  for(const role of ['host','guest']){const app=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},'theme-'+role+Date.now()),auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});if(role==='host')await createUserWithEmailAndPassword(auth,'theme-host'+Date.now()+'@track.test','Theme-local-2026!');else await signInAnonymously(auth);const fn=getFunctions(app);connectFunctionsEmulator(fn,'127.0.0.1',5001);clients.push({app,uid:auth.currentUser.uid,call:async(name,data)=>(await httpsCallable(fn,name)(data)).data});}
  const [host,guest]=clients,code='XMASQA',race={name:'Christmas family race',raceType:'triple_dice',condition:'fog',entryMode:'bets',theme:'christmas',horses:['A','B','C','D','E','F']},act=(client,action,payload={})=>client.call('raceNightAction',{code,action,payload});
  await db.doc('users/'+host.uid).set({username:'ThemeHost',balance:321});await db.recursiveDelete(db.doc('privateNights/'+code));
  await assert.rejects(()=>act(host,'create',{name:'Christmas',race:{...race,theme:'unknown'}}),/theme/);
  const created=await act(host,'create',{name:'Christmas',race});assert.equal(created.race.theme,'christmas');
  await assert.rejects(()=>guest.call('readRaceNight',{code,view:'preview',token:'bad'}),/unavailable/);
  const preview=await guest.call('readRaceNight',{code,view:'preview',token:created.night.inviteToken});assert.equal(preview.preview.theme,'christmas');assert.equal(preview.race,undefined);
  await act(guest,'join',{token:created.night.inviteToken,name:'Guest'});await act(host,'confirm',{roundNumber:1,data:{0:2}});await act(guest,'confirm',{roundNumber:1,data:{0:1,1:1,2:1,3:1,4:1,5:1}});
  const own=await guest.call('readRaceNight',{code});assert.equal(own.race.theme,'christmas');assert.equal(own.race.members.ThemeHost.bets,undefined);assert.equal(own.race.seed,undefined);
  const display=await host.call('readRaceNight',{code,view:'display',token:created.night.displayToken});assert.equal(display.race.theme,'christmas');assert.equal(display.race.members,undefined);
  await act(host,'start',{roundNumber:1});await db.doc(`privateNights/${code}/rounds/1`).update({[`races.${code}-1.startedAt`]:Date.now()-1000000});await act(host,'settle',{roundNumber:1});
  const ticket=await guest.call('readRaceNight',{code,view:'tickets'});assert.equal(ticket.tickets[0].theme,'christmas');assert.ok(ticket.tickets[0].memberResults.Guest.payout>0);
  const {theme,...classic}=race;await act(host,'next',{expectedRound:1,race:{...classic,entryMode:'auction'}});assert.equal((await guest.call('readRaceNight',{code})).race.theme,'classic');assert.equal((await guest.call('readRaceNight',{code,view:'tickets'})).tickets[0].theme,'christmas');
  const claims=await Promise.all([act(host,'redeem',{roundNumber:1,data:{memberName:'Guest'}}),act(guest,'redeem',{roundNumber:1})]);assert.deepEqual(claims.map(c=>c.alreadyRedeemed).sort(),[false,true]);assert.equal((await db.doc('users/'+host.uid).get()).data().balance,321);
 }finally{for(const c of clients)await deleteApp(c.app);await adminApp.delete();}
});
