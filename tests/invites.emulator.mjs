import {createRequire} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInAnonymously,createUserWithEmailAndPassword,linkWithCredential,EmailAuthProvider} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,setDoc,terminate} from 'firebase/firestore';
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';

test('invite guests and accounts retain private, isolated and redeemable tickets',async t=>{
  process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
  const require=createRequire(import.meta.url),admin=require('../functions/node_modules/firebase-admin');
  const adminApp=admin.initializeApp({projectId:'demo-track'},'invites-'+Date.now()),db=adminApp.firestore(),clients=[];
  const denied=e=>['permission-denied','functions/permission-denied'].includes(e.code);
  const act=(client,action,payload={})=>client.call('privateRoomAction',{code:'FAMILY',action,payload});
  let token;
  try{
    for(const name of ['host','account','guest','other','outsider','visitor']){
      const app=initializeApp({projectId:'demo-track',apiKey:'demo-track-key'},name+Date.now());
      const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
      if(['host','account'].includes(name))await createUserWithEmailAndPassword(auth,name+Date.now()+'@track.test','Local-test-2026!');
      else if(name!=='visitor')await signInAnonymously(auth);
      const clientDb=getFirestore(app);connectFirestoreEmulator(clientDb,'127.0.0.1',8080);
      const functions=getFunctions(app);connectFunctionsEmulator(functions,'127.0.0.1',5001);
      clients.push({name,app,auth,db:clientDb,uid:auth.currentUser?.uid,call:async(fn,data={})=>(await httpsCallable(functions,fn)(data)).data});
      if(['host','account'].includes(name))await db.doc('users/'+auth.currentUser.uid).set({username:name,balance:0});
    }
    const [host,account,guest,other,outsider,visitor]=clients;
    await db.doc('global/privateRaces').set({races:{}});
    await t.test('host creates secret invite; outsiders receive only safe preview',async()=>{
      const created=await act(host,'create',{name:'Family invite test',raceType:'hurdle',condition:'sunny',horses:['A','B','C','D','E','F']});
      token=created.race.inviteToken;assert.match(token,/^[A-Za-z0-9_-]{32}$/);
      const preview=await visitor.call('previewPrivateInvite',{code:'FAMILY',token});
      assert.deepEqual(Object.keys(preview).sort(),['preview','serverNow']);
      assert.deepEqual(preview.preview,{code:'FAMILY',name:'Family invite test',hostName:'host',canJoin:true});
      await assert.rejects(()=>visitor.call('previewPrivateInvite',{code:'FAMILY',token:'x'.repeat(32)}),e=>e.code==='functions/not-found');
      await assert.rejects(()=>outsider.call('joinPrivateInvite',{code:'FAMILY',token:'x'.repeat(32),name:'host'}),denied);
    });
    await t.test('anonymous and registered players join; names cannot steal identity',async()=>{
      for(const client of [guest,other,account]){
        const joined=await client.call('joinPrivateInvite',{code:'FAMILY',token,name:'host',uid:host.uid,isHost:true});
        client.member=joined.race.viewerName;
        assert.equal(joined.race.isHost,false);assert.equal(joined.race.inviteToken,undefined);
      }
      assert.equal(guest.member,'host (2)');assert.equal(other.member,'host (3)');assert.equal(account.member,'account');
      const resumed=await guest.call('joinPrivateInvite',{code:'FAMILY',token,name:'Different name'});
      assert.equal(resumed.race.viewerName,guest.member);assert.equal(Object.keys(resumed.race.members).length,4);
      for(const name of ['__proto__','<host>','a'])await assert.rejects(()=>outsider.call('joinPrivateInvite',{code:'FAMILY',token,name}),e=>e.code==='functions/invalid-argument');
      assert.equal((await db.doc('users/'+guest.uid).get()).exists,false);
    });
    await t.test('guest access cannot escape into registered account features',async()=>{
      for(const collection of ['users','bets','bank','history','global','chat','friends','userindex','raceRolls']){
        const id=collection==='global'?'schedule':guest.uid;
        await assert.rejects(()=>getDoc(doc(guest.db,collection,id)),denied);
        await assert.rejects(()=>setDoc(doc(guest.db,collection,id),{username:'host',balance:9999,isAdmin:true}),denied);
      }
      for(const action of ['create','join','start','invite','lockJoins'])await assert.rejects(()=>act(guest,action),denied);
      await assert.rejects(()=>guest.call('readPublicRaceActivity',{uid:host.uid}),denied);
      await assert.rejects(()=>guest.call('placeAuctionBid',{raceId:'fake',horse:0,amount:1}),denied);
      for(const client of clients){await assert.rejects(()=>getDoc(doc(client.db,'global','privateRaces')),denied);}
      assert.ok((await getDoc(doc(account.db,'users',account.uid))).exists());
    });
    await t.test('host lock blocks newcomers but not returning members',async()=>{
      await act(host,'lockJoins',{locked:true});
      assert.equal((await visitor.call('previewPrivateInvite',{code:'FAMILY',token})).preview.canJoin,false);
      await assert.rejects(()=>outsider.call('joinPrivateInvite',{code:'FAMILY',token,name:'New guest'}),/closed new joins/);
      assert.equal((await guest.call('previewPrivateInvite',{code:'FAMILY'})).race.viewerName,guest.member);
      await act(host,'lockJoins',{locked:false});
    });
    await t.test('entries stay owner-only, final odds publish at betting close, and bank stays untouched',async()=>{
      for(const client of [host,guest,other,account])await act(client,'confirm',{0:2,1:2,2:2,3:2,4:2,5:2});
      const view=(await guest.call('readPrivateRooms')).races.FAMILY;
      assert.deepEqual(view.members[guest.member].bets,{0:2,1:2,2:2,3:2,4:2,5:2});
      for(const name of ['host',other.member,account.member])assert.equal(view.members[name].bets,undefined);
      assert.equal(view.oddsView,undefined);
      assert.equal((await host.call('readPrivateRooms')).races.FAMILY.members[guest.member].pot,12);
      await act(host,'start');
      const started=(await guest.call('readPrivateRooms')).races.FAMILY;
      assert.equal(started.countdownSeconds,20);assert.equal(started.oddsView.totalPool,48);
      assert.ok(started.oddsView.horses.every(row=>row.odds===6&&!('totalOnHorse' in row)));
      assert.equal(started.members.host.bets,undefined);
      await assert.rejects(()=>act(guest,'confirm',{0:100}),/closed/);
      await assert.rejects(()=>outsider.call('joinPrivateInvite',{code:'FAMILY',token,name:'Late guest'}),/started/);
      await db.doc('global/privateRaces').update({'races.FAMILY.startedAt':Date.now()-900000});
      const result=await act(guest,'settle');
      assert.equal(result.balance,undefined);assert.deepEqual(Object.keys(result.race.memberResults),[guest.member]);
      assert.ok(result.race.memberResults[guest.member].payout>0);
      for(const client of [host,account])assert.equal((await db.doc('users/'+client.uid).get()).data().balance,0);
      for(const collection of ['users','bank','bets','history'])assert.equal((await db.doc(collection+'/'+guest.uid).get()).exists,false);
    });
    await t.test('only owner or host redeems; simultaneous attempts create one permanent receipt',async()=>{
      await assert.rejects(()=>act(other,'redeem',{memberName:guest.member}),denied);
      await assert.rejects(()=>act(outsider,'redeem',{memberName:guest.member}),denied);
      const results=await Promise.all([act(host,'redeem',{memberName:guest.member}),act(guest,'redeem',{memberName:guest.member})]);
      assert.deepEqual(results.map(r=>r.alreadyRedeemed).sort(),[false,true]);
      const receipt=results[0].race.redemptions[guest.member];
      assert.deepEqual(results[1].race.redemptions[guest.member],receipt);
      await act(other,'redeem',{memberName:other.member});
      const returned=await guest.call('joinPrivateInvite',{code:'FAMILY',name:'Renamed'});
      assert.deepEqual(returned.race.redemptions,{[guest.member]:receipt});
      const retry=await act(guest,'redeem',{memberName:guest.member});assert.equal(retry.alreadyRedeemed,true);
      assert.deepEqual(retry.race.redemptions[guest.member],receipt);
    });
    await t.test('guest can register without losing UID, ticket or redemption',async()=>{
      const uid=guest.uid;
      await linkWithCredential(guest.auth.currentUser,EmailAuthProvider.credential('upgrade'+Date.now()+'@track.test','Local-test-2026!'));
      await guest.auth.currentUser.getIdToken(true);
      assert.equal(guest.auth.currentUser.uid,uid);assert.equal(guest.auth.currentUser.isAnonymous,false);
      await setDoc(doc(guest.db,'users',uid),{username:'new_account_name',balance:1000});
      assert.ok((await getDoc(doc(guest.db,'users',uid))).exists());
      const resumed=await guest.call('joinPrivateInvite',{code:'FAMILY'});
      assert.equal(resumed.race.viewerName,guest.member);assert.ok(resumed.race.redemptions[guest.member]);
      assert.equal(resumed.race.members[other.member].bets,undefined);
      assert.equal((await act(guest,'redeem',{memberName:guest.member})).alreadyRedeemed,true);
    });
  }finally{for(const c of clients){await terminate(c.db);await deleteApp(c.app);}await adminApp.delete();}
});
