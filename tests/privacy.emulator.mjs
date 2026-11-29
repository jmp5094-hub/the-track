import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,createUserWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,setDoc,collection,getDocs,terminate} from 'firebase/firestore';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';

// Static records only: these checks never submit wagers or calculate payouts.
test('authenticated privacy boundary against deployed emulator handlers and production rules',async t=>{
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
  const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin');
  const app=admin.initializeApp({projectId:'demo-track'},'privacy-'+Date.now()),db=app.firestore(),clients=[];
  const denied=e=>e.code==='permission-denied'||e.code==='functions/permission-denied';
  try{
    for(const name of ['host','guest','other','outsider','anonymous']){
      const clientApp=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},'privacy-'+name+'-'+Date.now());
      const auth=getAuth(clientApp);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      if(name!=='anonymous')await createUserWithEmailAndPassword(auth, 'qa-'+name+'-'+Date.now()+'@track.test', 'Local-test-2026!');
      const clientDb=getFirestore(clientApp);connectFirestoreEmulator(clientDb,'127.0.0.1',8080);
      const functions=getFunctions(clientApp);connectFunctionsEmulator(functions,'127.0.0.1',5001);
      const client={name,app:clientApp,db:clientDb,uid:auth.currentUser?.uid,call:async(fn,data={})=>(await httpsCallable(functions,fn)(data)).data};
      clients.push(client);if(client.uid)await db.doc('users/'+client.uid).set({username:name,balance:1000});
    }
    const [host,guest,other,outsider,anonymous]=clients;
    const room={code:'SECURE',name:'Privacy fixture',hostUsername:'host',hostUid:host.uid,raceType:'standard',condition:'sunny',started:false,finished:false,
      members:{host:{uid:host.uid,bets:{0:17},pot:17,confirmed:true},guest:{uid:guest.uid,bets:{1:23},pot:23,confirmed:true},other:{uid:other.uid,bets:{2:41},pot:41,confirmed:true}}};
    const finished={...room,code:'RESULT',finished:true,memberResults:{host:{bets:{0:17},pot:17,payout:0},guest:{bets:{1:23},pot:23,payout:0},other:{bets:{2:41},pot:41,payout:0}}};
    await db.doc('global/privateRaces').set({races:{SECURE:room,RESULT:finished}});
    await db.doc('bets/'+other.uid).set({confirmed:{publicFixture:{bets:{0:999}},private_SECURE:{bets:{2:41}}},settled:{private_RESULT:finished.memberResults.other}});
    await db.doc('global/schedule').set({races:[{id:'publicFixture'}]});await db.doc('global/auctionSchedule').set({races:[]});
    await t.test('raw room access and broad global queries are denied for every client',async()=>{
      for(const client of clients){
        await assert.rejects(()=>getDoc(doc(client.db,'global','privateRaces')),denied);
        await assert.rejects(()=>setDoc(doc(client.db,'global','privateRaces'),{races:{}}),denied);
        await assert.rejects(()=>getDocs(collection(client.db,'global')),denied);
      }
    });
    await t.test('creator sees all; guests see only their own; outsider and anonymous get none',async()=>{
      const hostResponse=await host.call('readPrivateRooms',{serverNow:1});
      assert.ok(Math.abs(hostResponse.serverNow-Date.now())<2000);
      const h=hostResponse.races.SECURE;
      assert.equal(h.isHost,true);assert.deepEqual(h.members.other.bets,{2:41});
      for(const client of [guest,other]){
        const data=(await client.call('readPrivateRooms',{uid:host.uid,username:'host',isHost:true})).races;
        assert.equal(data.SECURE.isHost,false);assert.deepEqual(data.SECURE.members[client.name].bets,room.members[client.name].bets);
        for(const name of ['host','guest','other'].filter(n=>n!==client.name))assert.equal(data.SECURE.members[name].bets,undefined);
        assert.equal(data.SECURE.oddsView,undefined);assert.deepEqual(Object.keys(data.RESULT.memberResults),[client.name]);
      }
      assert.deepEqual((await outsider.call('readPrivateRooms',{code:'SECURE'})).races,{});
      await assert.rejects(()=>anonymous.call('readPrivateRooms'),e=>e.code==='functions/unauthenticated');
    });
    await t.test('direct ticket reads cannot expose another account’s private receipts',async()=>{
      for(const client of [host,guest,outsider,anonymous])await assert.rejects(()=>getDoc(doc(client.db,'bets',other.uid)),denied);
      assert.ok((await getDoc(doc(other.db,'bets',other.uid))).exists());
      const activity=await guest.call('readPublicRaceActivity',{uid:other.uid});
      assert.deepEqual(activity,{confirmed:{publicFixture:true}});
    });
    await t.test('spoofed ownership and profile names do not authorize private controls',async()=>{
      await assert.rejects(()=>guest.call('privateRoomAction',{code:'SECURE',action:'start',uid:host.uid,username:'host',payload:{hostUid:guest.uid}}),denied);
      await db.doc('users/'+outsider.uid).update({username:'host'});
      assert.deepEqual((await outsider.call('readPrivateRooms')).races,{});
      await assert.rejects(()=>outsider.call('privateRoomAction',{code:'SECURE',action:'start'}),denied);
      await assert.rejects(()=>outsider.call('privateRoomAction',{code:'SECURE',action:'join'}),/name is already/);
      assert.equal((await db.doc('global/privateRaces').get()).data().races.SECURE.started,false);
    });
    await t.test('an allowed membership response is also redacted; injected fields cannot change ownership',async()=>{
      await db.doc('users/'+outsider.uid).update({username:'outsider'});
      const joined=await outsider.call('privateRoomAction',{code:'SECURE',action:'join',payload:{hostUid:outsider.uid,members:room.members}});
      assert.equal(joined.race.isHost,false);assert.equal(joined.race.members.host.bets,undefined);assert.equal(joined.race.members.other.pot,undefined);
      assert.equal((await db.doc('global/privateRaces').get()).data().races.SECURE.hostUid,host.uid);
      assert.equal((await db.doc('users/'+outsider.uid).get()).data().balance,1000);
    });
    await t.test('empty-room creation binds ownership to authenticated UID, not submitted host fields',async()=>{
      const created=await guest.call('privateRoomAction',{code:'NEWACL',action:'create',payload:{name:'Empty access fixture',raceType:'standard',condition:'sunny',hostUid:host.uid,hostUsername:'host',members:room.members,started:true}});
      assert.equal(created.race.isHost,true);assert.equal(created.race.hostUsername,'guest');assert.deepEqual(Object.keys(created.race.members),['guest']);
      assert.equal(created.race.started,false);assert.equal((await db.doc('global/privateRaces').get()).data().races.NEWACL.hostUid,guest.uid);
    });
  }finally{
    for(const client of clients){await terminate(client.db);await deleteApp(client.app);}
    await app.delete();
  }
});
