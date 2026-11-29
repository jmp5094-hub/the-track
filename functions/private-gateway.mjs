import {createRaceStore} from './race-store.mjs';
import {RACE_FORMATS,validConditions} from './race-rules.mjs';
import {privateRoomView,privateRoomsView,publicRaceActivity} from './private-access.mjs';

const fail=(code,message)=>{throw Object.assign(new Error(message),{code});};
const requireUid=request=>request.auth?.uid||fail('unauthenticated','Sign in to access private races');

export function createPrivateGateway(db,{clock=Date.now}={}) {
  const store=createRaceStore({ref:(collection,id)=>db.collection(collection).doc(id),transact:fn=>db.runTransaction(fn)},{clock});
  return {
    async read(request) {
      const uid=requireUid(request),snapshot=await db.doc('global/privateRaces').get();
      const serverNow=clock();
      return {serverNow,races:privateRoomsView(snapshot.data()?.races,uid,serverNow)};
    },
    async act(request) {
      const uid=requireUid(request),{code,action}=request.data||{};
      if(typeof code!=='string'||!/^[A-Z2-9]{6}$/.test(code)||!['create','join','confirm','start','settle','redeem'].includes(action))fail('invalid-argument','Invalid private race request');
      const profile=await db.doc('users/'+uid).get(),username=profile.data()?.username;
      if(!profile.exists||typeof username!=='string'||!username.trim()||['__proto__','constructor','prototype'].includes(username))fail('failed-precondition','Account profile unavailable');
      let payload=request.data?.payload||{};
      if(action==='create') {
        if(typeof payload.name!=='string'||!payload.name.trim()||payload.name.length>120||!Object.hasOwn(RACE_FORMATS,payload.raceType)||!validConditions(payload.raceType).includes(payload.condition))fail('invalid-argument','Invalid private race details');
        payload={code,name:payload.name.trim(),raceType:payload.raceType,condition:payload.condition,created:clock(),started:false,startedAt:null,finished:false,winner:null,
          horses:Array.isArray(payload.horses)?payload.horses.slice(0,6).map(name=>String(name).slice(0,80)):[],
          coats:Array.isArray(payload.coats)?payload.coats.slice(0,6).map(coat=>({name:String(coat?.name||'').slice(0,80),filter:String(coat?.filter||'').slice(0,120)})):[]};
      }
      try {
        const result=await store.privateRace({uid,username},code,action,payload);
        const serverNow=clock();
        return {serverNow,balance:result.balance,race:privateRoomView(result.race,uid,serverNow),...(action==='redeem'?{alreadyRedeemed:result.alreadyRedeemed}:{})};
      } catch(error) {
        fail(error.code||'failed-precondition',error.message||'Private race request failed');
      }
    },
    async publicActivity(request) {
      requireUid(request);
      const uid=request.data?.uid;
      if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/'))fail('invalid-argument','Invalid account');
      const [tickets,schedule,auctions]=await Promise.all([db.doc('bets/'+uid).get(),db.doc('global/schedule').get(),db.doc('global/auctionSchedule').get()]);
      const publicIds=new Set([...(schedule.data()?.races||[]),...(auctions.data()?.races||[])].map(r=>r.id));
      return {confirmed:publicRaceActivity(tickets.data()?.confirmed,publicIds)};
    }
  };
}
