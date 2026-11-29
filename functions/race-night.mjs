import {randomBytes} from 'node:crypto';
import {createRaceStore} from './race-store.mjs';
import {privateRoomView,privateMemberName} from './private-access.mjs';
import {privateStartAt} from './race-timing.mjs';
import {RACE_FORMATS,validConditions,ENGINE_VERSION} from './race-rules.mjs';
import {guestName,availableMemberName,validInviteToken} from './private-invites.mjs';
import {isGuestRequest,requireAccount} from './account-access.mjs';

const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
const uidOf=request=>request.auth?.uid||fail('unauthenticated','Sign in or enter your name to join');
const validCode=code=>typeof code==='string'&&/^[A-Z2-9]{6}$/.test(code);
const token=()=>randomBytes(24).toString('base64url');
const pick=(value,fields)=>Object.fromEntries(fields.filter(k=>value?.[k]!==undefined).map(k=>[k,value[k]]));
export function nightRaceConfig(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('invalid-argument','Choose your race settings');
  if(typeof input.name!=='string'||!input.name.trim()||input.name.length>120||!Object.hasOwn(RACE_FORMATS,input.raceType)||!validConditions(input.raceType).includes(input.condition)||!['bets','auction'].includes(input.entryMode))fail('invalid-argument','Choose a race name, type and entry style');
  return {name:input.name.trim(),raceType:input.raceType,condition:input.condition,entryMode:input.entryMode,
    horses:Array.from({length:6},(_,i)=>String(input.horses?.[i]||'Runner '+(i+1)).slice(0,80))};
}
export function newNightRound(night,number,config,now){
  const code=night.code+'-'+number;
  return {...config,code,nightCode:night.code,roundNumber:number,hostUid:night.hostUid,hostUsername:night.hostUsername,fundingMode:'private-play-money',created:now,started:false,startedAt:null,finished:false,winner:null,engineVersion:ENGINE_VERSION,seed:randomBytes(4).readUInt32LE(0),
    members:Object.fromEntries(Object.entries(night.members).map(([name,m])=>[name,{uid:m.uid,isGuest:m.isGuest===true,joinedAt:now,bets:{},pot:0,confirmed:false}]))};
}
export function nightRoundView(race,uid,now){
  const view=privateRoomView(race,uid,now);if(!view)return null;
  view.roundNumber=race.roundNumber;view.nightCode=race.nightCode;
  // The TV and players learn the race seed only when racing actually begins.
  if(!race.started||now<privateStartAt(race))delete view.seed;
  return view;
}
export function nightDisplayRound(race,now){
  if(!race)return null;
  const view=pick(race,['code','name','roundNumber','raceType','condition','entryMode','horses','engineVersion','started','startedAt','countdownSeconds','finished','winner']);
  if(race.started&&now>=privateStartAt(race))view.seed=race.seed;
  const scoped=privateRoomView(race,race.hostUid,now);
  if(race.started&&now>=race.startedAt){
    view.odds=scoped.oddsView?.horses.map(({id,odds})=>({id,odds}));
    view.totalPool=scoped.oddsView?.totalPool;
  }
  if(scoped.auction)view.auction=scoped.auction;
  if(view.auction)delete view.auction.ownHorseId;
  return view;
}
const nightView=(night,uid)=>({code:night.code,name:night.name,hostName:night.hostUsername,roundNumber:night.roundNumber,closed:night.closed===true,soundOutput:night.soundOutput||'tv',isHost:night.hostUid===uid,viewerName:privateMemberName(night,uid),
  ...(night.hostUid===uid?{inviteToken:night.inviteToken,displayToken:night.displayToken}:{})});

export function createRaceNightGateway(db,{clock=Date.now}={}){
  const roundRef=(code,number)=>db.doc(`privateNights/${code}/rounds/${number}`);
  const roundFrom=snapshot=>Object.values(snapshot.data()?.races||{})[0];
  async function profile(request){
    const uid=uidOf(request);if(isGuestRequest(request))return {uid,isGuest:true};requireAccount(request);
    const value=(await db.doc('users/'+uid).get()).data();if(!value?.username)fail('failed-precondition','Your account profile is unavailable');
    return {uid,username:guestName(value.username),isGuest:false};
  }
  const membershipRef=(uid,code)=>db.doc(`privateNightMemberships/${uid}/nights/${code}`);
  async function response(code,uid){
    const snap=await db.doc('privateNights/'+code).get(),night=snap.data();
    if(night?.deletedAt!==undefined)fail('not-found','This Race Night was deleted by the host');
    if(!night||!privateMemberName(night,uid))fail('permission-denied','This Race Night is private');
    const race=roundFrom(await roundRef(code,night.roundNumber).get()),now=clock();
    return {serverNow:now,night:nightView(night,uid),race:nightRoundView(race,uid,now)||{...nightDisplayRound(race,now),spectating:true}};
  }
  return {
    async read(request){
      const {code,view,token:given,before}=request.data||{},uid=request.auth?.uid;
      if(view==='list'){
        uidOf(request);const links=await db.collection(`privateNightMemberships/${uid}/nights`).orderBy('created','desc').limit(20).get();
        const docs=links.empty?[]:await db.getAll(...links.docs.map(d=>db.doc('privateNights/'+d.id)));
        return {serverNow:clock(),nights:docs.map(d=>d.data()).filter(n=>n&&n.deletedAt===undefined&&privateMemberName(n,uid)).map(n=>nightView(n,uid))};
      }
      if(!validCode(code))fail('not-found','This Race Night link is unavailable');
      const night=(await db.doc('privateNights/'+code).get()).data();if(!night||night.deletedAt!==undefined)fail('not-found','This Race Night link is unavailable or was deleted by the host');
      const member=uid&&privateMemberName(night,uid),now=clock();
      if(view==='display'){
        if(!validInviteToken(given)||given!==night.displayToken)fail('permission-denied','This TV link has been disconnected. Ask the host for a new link.');
        const race=roundFrom(await roundRef(code,night.roundNumber).get());
        return {serverNow:now,night:pick(night,['code','name','roundNumber','closed','soundOutput','inviteToken']),race:nightDisplayRound(race,now)};
      }
      if(view==='preview'){
        if(!member&&(!validInviteToken(given)||given!==night.inviteToken))fail('not-found','This Race Night link is unavailable');
        return {serverNow:now,preview:{code,name:night.name,hostName:night.hostUsername,canJoin:!night.closed},...(member?await response(code,uid):{})};
      }
      if(!member)fail('permission-denied','This Race Night is private');
      if(view==='tickets'){
        const boundary=Number.isInteger(before)&&before>0?before:night.roundNumber+1;
        const docs=await db.collection(`privateNights/${code}/rounds`).where('number','<',boundary).orderBy('number','desc').limit(20).get();
        return {serverNow:now,tickets:docs.docs.map(roundFrom).filter(r=>r?.finished).map(r=>nightRoundView(r,uid,now)).filter(Boolean),nextBefore:docs.size===20?docs.docs.at(-1).data().number:null};
      }
      return response(code,uid);
    },
    async act(request){
      const user=await profile(request),{code,action,payload={}}=request.data||{};
      if(!payload||typeof payload!=='object'||Array.isArray(payload))fail('invalid-argument','Invalid Race Night request');
      if(!validCode(code)||!['create','delete','join','next','end','sound','resetDisplay','start','confirm','openAuction','auctionBid','settle','redeem'].includes(action))fail('invalid-argument','Invalid Race Night request');
      if(['create','delete','next','end','sound','resetDisplay','start','openAuction'].includes(action))requireAccount(request);
      const config=['create','next'].includes(action)?nightRaceConfig(payload.race):null;
      if(action==='create'&&(typeof payload.name!=='string'||!payload.name.trim()||payload.name.length>100))fail('invalid-argument','Enter a name for your Race Night');
      // Generate capabilities outside retries; no client can choose a host or display token.
      const invite=action==='create'?token():null,display=['create','resetDisplay'].includes(action)?token():null;
      let alreadyRedeemed=false;
      await db.runTransaction(async tx=>{
        const nr=db.doc('privateNights/'+code),ns=await tx.get(nr);let night=ns.data(),now=clock();
        if(action==='create'){
          if(ns.exists)fail('failed-precondition','That room code is already in use. Try again.');
          night={code,name:payload.name.trim(),hostUid:user.uid,hostUsername:user.username,created:now,roundNumber:1,closed:false,soundOutput:'tv',inviteToken:invite,displayToken:display,members:{[user.username]:{uid:user.uid,isGuest:false}}};
          const race=newNightRound(night,1,config,now);tx.set(nr,night);tx.set(roundRef(code,1),{number:1,races:{[race.code]:race}});tx.set(membershipRef(user.uid,code),{created:now});return;
        }
        if(!night)fail('not-found','Race Night not found');
        const memberName=privateMemberName(night,user.uid),host=night.hostUid===user.uid;
        if(action==='delete'){
          if(!host)fail('permission-denied','Only the host can delete this Race Night');
          if(night.deletedAt!==undefined)return;
          const race=roundFrom(await tx.get(roundRef(code,night.roundNumber)));
          if(night.roundNumber!==1||!race||race.started||race.finished)fail('failed-precondition','Only an unused Race Night can be deleted. End this Race Night to keep existing tickets.');
          tx.update(nr,{deletedAt:now,closed:true});
          for(const member of Object.values(night.members))tx.delete(membershipRef(member.uid,code));
          return;
        }
        if(night.deletedAt!==undefined)fail('not-found','This Race Night was deleted by the host');
        if(action==='join'){
          if(memberName)return;
          if(night.closed)fail('failed-precondition','This Race Night has ended');
          if((user.isGuest||payload.token)&&(!validInviteToken(payload.token)||payload.token!==night.inviteToken))fail('permission-denied','Use the invitation link from the host');
          if(Object.keys(night.members).length>=200)fail('failed-precondition','This room is full');
          const name=availableMemberName(night.members,user.isGuest?guestName(payload.name):user.username),rr=roundRef(code,night.roundNumber),race=roundFrom(await tx.get(rr));
          night={...night,members:{...night.members,[name]:{uid:user.uid,isGuest:user.isGuest}}};tx.set(nr,night);tx.set(membershipRef(user.uid,code),{created:now});
          // A late arrival watches this race and is carried into the next. Existing tickets never change.
          if(!race.started&&!race.finished){race.members[name]={uid:user.uid,isGuest:user.isGuest,bets:{},pot:0,confirmed:false,joinedAt:now};tx.set(rr,{number:night.roundNumber,races:{[race.code]:race}});}return;
        }
        if(!memberName)fail('permission-denied','This Race Night is private');
        if(['next','end','sound','resetDisplay','start','openAuction'].includes(action)&&!host)fail('permission-denied','Only the host can do that');
        if(action==='sound'){if(!['tv','phones'].includes(payload.output))fail('invalid-argument','Choose TV or phones');tx.update(nr,{soundOutput:payload.output});return;}
        if(action==='resetDisplay'){tx.update(nr,{displayToken:display});return;}
        const number=action==='redeem'?payload.roundNumber:night.roundNumber;
        if(!Number.isInteger(number)||number<1||number>night.roundNumber)fail('invalid-argument','Invalid race number');
        const rr=roundRef(code,number),race=roundFrom(await tx.get(rr));
        if(action==='next'){
          if(!Number.isInteger(payload.expectedRound))fail('invalid-argument','Refresh your room and try again');
          if(payload.expectedRound<night.roundNumber)return;
          if(payload.expectedRound!==night.roundNumber||!race.finished||night.closed)fail('failed-precondition','Finish the current race before opening the next');
          const next=newNightRound(night,number+1,config,now);tx.update(nr,{roundNumber:number+1});tx.set(roundRef(code,number+1),{number:number+1,races:{[next.code]:next}});return;
        }
        if(action==='end'){if(race.started&&!race.finished)fail('failed-precondition','Let the race finish first');tx.update(nr,{closed:true});return;}
        if(night.closed&&!['redeem','settle'].includes(action))fail('failed-precondition','This Race Night has ended');
        if(action!=='redeem'&&payload.roundNumber!==number)fail('failed-precondition','A new race has opened. Refresh before placing an entry.');
        // Reuse the tested private auction, finance, race and redemption rules in
        // this same transaction; every round gets its own document and receipts.
        const store=createRaceStore({ref:(collection,id)=>collection==='global'&&id==='privateRaces'?rr:db.doc(collection+'/'+id),transact:fn=>fn({get:ref=>tx.get(ref),set:(ref,value)=>tx.set(ref,ref.path===rr.path?{...value,number}:value)})},{clock});
        try{const result=await store.privateRace({...user,username:memberName},race.code,action,payload.data||{});alreadyRedeemed=result.alreadyRedeemed===true;}
        catch(error){fail(error.code||'failed-precondition',error.message);}
      });
      return action==='delete'?{serverNow:clock(),deleted:true,code}:{...await response(code,user.uid),...(action==='redeem'?{alreadyRedeemed}:{} )};
    }
  };
}
