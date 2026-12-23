import {createRaceStore} from './race-store.mjs';
import {RACE_FORMATS,validConditions} from './race-rules.mjs';
import {privateRoomView,privateRoomsView,privateMemberName,publicRaceActivity} from './private-access.mjs';
import {randomBytes} from 'node:crypto';
import {guestName,validInviteToken} from './private-invites.mjs';
import {isGuestRequest,requireAccount} from './account-access.mjs';
import {createRaceNightGateway} from './race-night.mjs';
import {raceTheme,validateRaceTheme} from './race-theme.mjs';

const fail=(code,message)=>{throw Object.assign(new Error(message),{code});};
const requireUid=request=>request.auth?.uid||fail('unauthenticated','Sign in to access private races');

export function createPrivateGateway(db,{clock=Date.now}={}) {
  const store=createRaceStore({ref:(collection,id)=>db.collection(collection).doc(id),transact:fn=>db.runTransaction(fn)},{clock});
  return {
    async previewInvite(request){
      const {code,token}=request.data||{};
      if(typeof code!=='string'||!/^[A-Z2-9]{6}$/.test(code))fail('not-found','This invite is unavailable. Ask the host for a new link.');
      const snapshot=await db.doc('global/privateRaces').get(),race=snapshot.data()?.races?.[code];
      const room=race&&privateRoomView(race,request.auth?.uid,clock());
      if(!race||(!room&&(!validInviteToken(token)||token!==race.inviteToken)))fail('not-found','This invite is unavailable. Ask the host for a new link.');
      if(race.continuationCode)return {serverNow:clock(),redirect:{code:race.continuationCode,token:race.inviteToken}};
      return {serverNow:clock(),preview:{code,name:race.name,hostName:race.hostUsername,theme:raceTheme(race.theme),canJoin:!race.started&&!race.finished&&!race.joinLocked},...(room?{race:room}:{})};
    },
    async joinInvite(request){
      const uid=requireUid(request),{code,token,name}=request.data||{};
      if(typeof code!=='string'||!/^[A-Z2-9]{6}$/.test(code))fail('invalid-argument','Invalid race code');
      const source=(await db.doc('global/privateRaces').get()).data()?.races?.[code];
      if(source?.continuationCode){await createRaceNightGateway(db,{clock}).act({...request,data:{code:source.continuationCode,action:'join',payload:{token,name}}});return {serverNow:clock(),redirect:{code:source.continuationCode,token}};}
      const isGuest=isGuestRequest(request);
      let username;
      if(isGuest){try{username=guestName(name);}catch(error){fail('invalid-argument',error.message);}}
      else {requireAccount(request);const profile=await db.doc('users/'+uid).get();username=profile.data()?.username;if(!username)fail('failed-precondition','Complete your account profile before joining');}
      try{
        const {race}=await store.privateRace({uid,username,isGuest},code,'joinInvite',{token});
        return {serverNow:clock(),race:privateRoomView(race,uid,clock())};
      }catch(error){fail(error.code||'failed-precondition',error.message);}
    },
    async read(request) {
      const uid=requireUid(request),snapshot=await db.doc('global/privateRaces').get();
      const serverNow=clock();
      return {serverNow,races:privateRoomsView(snapshot.data()?.races,uid,serverNow)};
    },
    async act(request) {
      const uid=requireUid(request),{code,action}=request.data||{};
      if(typeof code!=='string'||!/^[A-Z2-9]{6}$/.test(code)||!['create','delete','join','invite','lockJoins','openAuction','auctionBid','confirm','watch','start','settle','redeem'].includes(action))fail('invalid-argument','Invalid private race request');
      if(action==='join'){
        const source=(await db.doc('global/privateRaces').get()).data()?.races?.[code];
        if(source?.continuationCode){await createRaceNightGateway(db,{clock}).act({...request,data:{code:source.continuationCode,action:'join'}});return {serverNow:clock(),continuationCode:source.continuationCode};}
      }
      const isGuest=isGuestRequest(request);
      let username;
      if(isGuest){
        if(!['auctionBid','confirm','watch','settle','redeem'].includes(action))fail('permission-denied','Guests can only play races they joined through an invite');
        const snapshot=await db.doc('global/privateRaces').get(),room=snapshot.data()?.races?.[code];
        username=room&&privateMemberName(room,uid);if(!username)fail('permission-denied','Private race access denied');
      }else{
        requireAccount(request);const profile=await db.doc('users/'+uid).get();username=profile.data()?.username;
        if(!profile.exists||typeof username!=='string'||!username.trim()||['__proto__','constructor','prototype'].includes(username))fail('failed-precondition','Account profile unavailable');
      }
      let payload=request.data?.payload||{};
      if(action==='create') {
        if(typeof payload.name!=='string'||!payload.name.trim()||payload.name.length>120||!Object.hasOwn(RACE_FORMATS,payload.raceType)||!validConditions(payload.raceType).includes(payload.condition))fail('invalid-argument','Invalid private race details');
        if(payload.entryMode!==undefined&&!['bets','auction'].includes(payload.entryMode))fail('invalid-argument','Invalid private entry style');
        payload={code,name:payload.name.trim(),raceType:payload.raceType,condition:payload.condition,theme:validateRaceTheme(payload.theme,payload.raceType),entryMode:payload.entryMode==='auction'?'auction':'bets',inviteToken:randomBytes(24).toString('base64url'),created:clock(),started:false,startedAt:null,finished:false,winner:null,
          horses:Array.isArray(payload.horses)?payload.horses.slice(0,6).map(name=>String(name).slice(0,80)):[],
          coats:Array.isArray(payload.coats)?payload.coats.slice(0,6).map(coat=>({name:String(coat?.name||'').slice(0,80),filter:String(coat?.filter||'').slice(0,120)})):[]};
      }
      if(action==='invite')payload={token:randomBytes(24).toString('base64url')};
      if(action==='lockJoins')payload={locked:payload.locked===true};
      try {
        const result=await store.privateRace({uid,username},code,action,payload);
        const serverNow=clock();
        if(result.deleted)return {serverNow,deleted:true,code};
        return {serverNow,...(!isGuest?{balance:result.balance}:{}),race:privateRoomView(result.race,uid,serverNow),...(action==='redeem'?{alreadyRedeemed:result.alreadyRedeemed}:{})};
      } catch(error) {
        fail(error.code||'failed-precondition',error.message||'Private race request failed');
      }
    },
    async publicActivity(request) {
      requireAccount(request);
      const uid=request.data?.uid;
      if(typeof uid!=='string'||!uid||uid.length>128||uid.includes('/'))fail('invalid-argument','Invalid account');
      const [tickets,schedule,auctions]=await Promise.all([db.doc('bets/'+uid).get(),db.doc('global/schedule').get(),db.doc('global/auctionSchedule').get()]);
      const publicIds=new Set([...(schedule.data()?.races||[]),...(auctions.data()?.races||[])].map(r=>r.id));
      return {confirmed:publicRaceActivity(tickets.data()?.confirmed,publicIds)};
    }
  };
}
