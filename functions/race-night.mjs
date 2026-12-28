import {randomBytes} from 'node:crypto';
import {createRaceStore} from './race-store.mjs';
import {privateRoomView,privateMemberName,privateHostUid} from './private-access.mjs';
import {canRemindBettor,privateDraftNames,privateReadiness} from './private-ready.mjs';
import {privateStartAt} from './race-timing.mjs';
import {RACE_FORMATS,validConditions,ENGINE_VERSION} from './race-rules.mjs';
import {guestName,availableMemberName,validInviteToken} from './private-invites.mjs';
import {isGuestRequest,requireAccount} from './account-access.mjs';
import {raceTheme,validateRaceTheme} from './race-theme.mjs';
import {hostManagedEntry} from './host-managed-bettors.mjs';

const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
const uidOf=request=>request.auth?.uid||fail('unauthenticated','Sign in or enter your name to join');
const validCode=code=>typeof code==='string'&&/^[A-Z2-9]{6}$/.test(code);
const token=()=>randomBytes(24).toString('base64url');
const pick=(value,fields)=>Object.fromEntries(fields.filter(k=>value?.[k]!==undefined).map(k=>[k,value[k]]));
const removedMember=(night,uid)=>uid&&Object.hasOwn(night.removedMembers||{},uid)?night.removedMembers[uid]:null;
const rosterVersion=night=>night.rosterVersion??0;
const foldName=name=>name.normalize('NFKC').toLowerCase();
const withName=(members,from,to)=>Object.fromEntries(Object.entries(members).map(([name,member])=>[name===from?to:name,member]));
export function nightRaceConfig(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('invalid-argument','Choose your race settings');
  if(typeof input.name!=='string'||!input.name.trim()||input.name.length>120||!Object.hasOwn(RACE_FORMATS,input.raceType)||!validConditions(input.raceType).includes(input.condition)||!['bets','auction'].includes(input.entryMode))fail('invalid-argument','Choose a race name, type and entry style');
  return {name:input.name.trim(),raceType:input.raceType,condition:input.condition,entryMode:input.entryMode,theme:validateRaceTheme(input.theme,input.raceType),
    horses:Array.from({length:6},(_,i)=>String(input.horses?.[i]||'Runner '+(i+1)).slice(0,80))};
}
export function newNightRound(night,number,config,now){
  const code=night.code+'-'+number;
  return {...config,code,nightCode:night.code,roundNumber:number,hostUid:night.hostUid,hostUsername:night.hostUsername,fundingMode:'private-play-money',created:now,started:false,startedAt:null,finished:false,winner:null,engineVersion:ENGINE_VERSION,seed:randomBytes(4).readUInt32LE(0),
    members:Object.fromEntries(Object.entries(night.members).map(([name,m])=>[name,{uid:m.uid,isGuest:m.isGuest===true,...(m.hostManaged?{hostManaged:true}:{}),joinedAt:now,bets:{},pot:0,confirmed:false,watching:m.uid===night.hostUid}]))};
}
export function nightRoundView(race,uid,now){
  const view=privateRoomView(race,uid,now);if(!view)return null;
  view.roundNumber=race.roundNumber;view.nightCode=race.nightCode;view.confirmReminders=true;
  // The TV and players learn the race seed only when racing actually begins.
  if(!race.started||now<privateStartAt(race))delete view.seed;
  return view;
}
export function nightDisplayRound(race,now){
  if(!race)return null;
  const view=pick(race,['code','name','roundNumber','raceType','condition','entryMode','theme','horses','engineVersion','openingSeconds','started','startedAt','countdownSeconds','finished','winner']);
  if(race.started&&now>=privateStartAt(race))view.seed=race.seed;
  const scoped=privateRoomView(race,race.hostUid,now);
  if(!race.started)view.readiness=privateReadiness(race);
  if(race.started&&now>=race.startedAt){
    view.odds=scoped.oddsView?.horses.map(({id,odds})=>({id,odds}));
    view.totalPool=scoped.oddsView?.totalPool;
  }
  if(scoped.auction)view.auction=scoped.auction;
  if(view.auction){delete view.auction.ownHorseId;delete view.auction.yourBid;}
  return view;
}
const nightView=(night,uid)=>{
  const removed=removedMember(night,uid),isHost=night.hostUid===uid;
  return {code:night.code,name:night.name,hostName:night.hostUsername,roundNumber:night.roundNumber,closed:night.closed===true,soundOutput:night.soundOutput||'tv',isHost,viewerName:privateMemberName(night,uid)||removed?.name,
    playerControls:true,...(removed?{removed:true}:{}),
    ...(isHost?{inviteToken:night.inviteToken,displayToken:night.displayToken,players:Object.keys(night.members),rosterVersion:rosterVersion(night)}:{})};
};

export function createRaceNightGateway(db,{clock=Date.now}={}){
  const roundRef=(code,number)=>db.doc(`privateNights/${code}/rounds/${number}`);
  const roundFrom=snapshot=>Object.values(snapshot.data()?.races||{})[0];
  async function profile(request){
    const uid=uidOf(request);if(isGuestRequest(request))return {uid,isGuest:true};requireAccount(request);
    const value=(await db.doc('users/'+uid).get()).data();if(!value?.username)fail('failed-precondition','Your account profile is unavailable');
    return {uid,username:guestName(value.username),isGuest:false};
  }
  const membershipRef=(uid,code)=>db.doc(`privateNightMemberships/${uid}/nights/${code}`);
  async function syncMemberships(night,remove=false){
    remove=remove||night.deletedAt!==undefined;
    const members=Object.values(night.members||{}).filter(member=>!member.hostManaged);
    const uids=members.map(member=>member.uid);
    if(remove)uids.push(...Object.keys(night.removedMembers||{}));
    for(let start=0;start<uids.length;start+=400){const batch=db.batch();for(const uid of uids.slice(start,start+400)){const ref=membershipRef(uid,night.code);if(remove)batch.delete(ref);else batch.set(ref,{created:night.created});}await batch.commit();}
  }
  async function response(code,uid){
    const snap=await db.doc('privateNights/'+code).get(),night=snap.data();
    if(night?.deletedAt!==undefined)fail('not-found','This private room was deleted by the host');
    if(!night||(!privateMemberName(night,uid)&&!removedMember(night,uid)))fail('permission-denied','This private room is private');
    const race=roundFrom(await roundRef(code,night.roundNumber).get()),now=clock();
    const view=nightView(night,uid);
    if(view.removed)return {serverNow:now,night:{...view,currentRaceFinished:race?.finished===true},race:null};
    return {serverNow:now,night:view,race:nightRoundView(race,uid,now)||{...nightDisplayRound(race,now),spectating:true}};
  }
  return {
    async read(request){
      const {code,view,token:given,before}=request.data||{},uid=request.auth?.uid;
      if(view==='list'){
        uidOf(request);const links=await db.collection(`privateNightMemberships/${uid}/nights`).orderBy('created','desc').limit(20).get();
        const docs=links.empty?[]:await db.getAll(...links.docs.map(d=>db.doc('privateNights/'+d.id)));
        return {serverNow:clock(),nights:docs.map(d=>d.data()).filter(n=>n&&n.deletedAt===undefined&&(privateMemberName(n,uid)||removedMember(n,uid))).map(n=>nightView(n,uid))};
      }
      if(!validCode(code))fail('not-found','This private room link is unavailable');
      const night=(await db.doc('privateNights/'+code).get()).data();if(!night||night.deletedAt!==undefined)fail('not-found','This private room link is unavailable or was deleted by the host');
      const member=uid&&privateMemberName(night,uid),removed=removedMember(night,uid),now=clock();
      if(view==='display'){
        if(!validInviteToken(given)||given!==night.displayToken)fail('permission-denied','This TV link has been disconnected. Ask the host for a new link.');
        const race=roundFrom(await roundRef(code,night.roundNumber).get());
        return {serverNow:now,night:pick(night,['code','name','roundNumber','closed','soundOutput','inviteToken']),race:nightDisplayRound(race,now)};
      }
      if(view==='preview'){
        if(!member&&!removed&&(!validInviteToken(given)||given!==night.inviteToken))fail('not-found','This private room link is unavailable');
        const scoped=member||removed?await response(code,uid):null;
        const current=scoped?scoped.race:roundFrom(await roundRef(code,night.roundNumber).get());
        const theme=raceTheme(current?.theme);
        return {serverNow:now,preview:{code,name:night.name,hostName:night.hostUsername,canJoin:!night.closed&&!removed,theme},...scoped};
      }
      if(!member&&!removed)fail('permission-denied','This private room is private');
      if(view==='tickets'){
        const boundary=Number.isInteger(before)&&before>0?before:night.roundNumber+1;
        const docs=await db.collection(`privateNights/${code}/rounds`).where('number','<',boundary).orderBy('number','desc').limit(20).get();
        const legacy=docs.docs.some(d=>d.data().legacyCode)?(await db.doc('global/privateRaces').get()).data()?.races||{}:{};
        return {serverNow:now,tickets:docs.docs.map(d=>d.data().legacyCode?{...legacy[d.data().legacyCode],nightCode:code,roundNumber:d.data().number}:roundFrom(d)).filter(r=>r?.finished).map(r=>nightRoundView(r,uid,now)).filter(Boolean),nextBefore:docs.size===20?docs.docs.at(-1).data().number:null};
      }
      return response(code,uid);
    },
    async act(request){
      const user=await profile(request),{code,action,payload={}}=request.data||{};
      if(!payload||typeof payload!=='object'||Array.isArray(payload))fail('invalid-argument','Invalid private room request');
      const manual=['manualAdd','manualConfirm','manualWatch'].includes(action);
      const hostAction=manual||['create','continue','delete','next','end','sound','resetDisplay','start','openAuction','remindBets','removePlayer'].includes(action);
      if(!validCode(code)||!['create','continue','delete','join','next','end','sound','resetDisplay','start','confirm','watch','openAuction','auctionBid','settle','redeem','manualAdd','manualConfirm','manualWatch','draftStatus','remindBets','renamePlayer','removePlayer'].includes(action))fail('invalid-argument','Invalid private room request');
      if(hostAction)requireAccount(request);
      const config=['create','continue','next'].includes(action)?nightRaceConfig(payload.race):null;
      if(action==='create'&&(typeof payload.name!=='string'||!payload.name.trim()||payload.name.length>100))fail('invalid-argument','Enter a name for your private room');
      // Generate capabilities outside retries; no client can choose a host or display token.
      const invite=['create','continue'].includes(action)?token():null,display=['create','continue','resetDisplay'].includes(action)?token():null;
      const entryUid=action==='manualAdd'?'host-entry-'+randomBytes(16).toString('hex'):null;
      let alreadyRedeemed=false;
      await db.runTransaction(async tx=>{
        const nr=db.doc('privateNights/'+code),ns=await tx.get(nr);let night=ns.data(),now=clock();
        if(action==='create'){
          if(ns.exists)fail('failed-precondition','That room code is already in use. Try again.');
          const [old,archive]=await Promise.all([tx.get(db.doc('global/privateRaces')),tx.get(db.doc('privateRaceArchives/'+code))]);
          if(old.data()?.races?.[code]||archive.exists)fail('failed-precondition','That room code is already in use. Try again.');
          night={code,name:payload.name.trim(),hostUid:user.uid,hostUsername:user.username,created:now,roundNumber:1,closed:false,soundOutput:'tv',inviteToken:invite,displayToken:display,members:{[user.username]:{uid:user.uid,isGuest:false}}};
          const race=newNightRound(night,1,config,now);tx.set(nr,night);tx.set(roundRef(code,1),{number:1,races:{[race.code]:race}});tx.set(membershipRef(user.uid,code),{created:now});return;
        }
        if(action==='continue'){
          const sourceRef=db.doc('global/privateRaces'),snapshot=await tx.get(sourceRef),all=snapshot.data()?.races||{},source=all[code];
          if(!source||privateHostUid(source)!==user.uid)fail('permission-denied','Only the host can open the next race');
          if(!source.finished)fail('failed-precondition','Finish the current race before opening the next');
          if(night){if(night.legacyCode===code&&night.hostUid===user.uid)return;fail('failed-precondition','This room code is already in use');}
          night={code,legacyCode:code,name:source.name,hostUid:user.uid,hostUsername:source.hostUsername,created:now,roundNumber:2,closed:false,soundOutput:'tv',inviteToken:source.inviteToken||invite,displayToken:display,members:Object.fromEntries(Object.entries(source.members).map(([name,m])=>[name,{uid:m.uid,isGuest:m.isGuest===true}]))};
          const next=newNightRound(night,2,config,now);tx.set(nr,night);tx.set(roundRef(code,1),{number:1,legacyCode:code});tx.set(roundRef(code,2),{number:2,races:{[next.code]:next}});tx.set(sourceRef,{races:{...all,[code]:{...source,continuationCode:code}}});return;
        }
        if(!night)fail('not-found','private room not found');
        const memberName=privateMemberName(night,user.uid),removed=removedMember(night,user.uid),host=night.hostUid===user.uid;
        if(action==='delete'){
          if(!host)fail('permission-denied','Only the host can delete this private room');
          if(night.deletedAt!==undefined)return;
          const race=roundFrom(await tx.get(roundRef(code,night.roundNumber)));
          if(night.roundNumber!==1||!race||race.started||race.finished)fail('failed-precondition','Only an unused private room can be deleted. End this private room to keep existing tickets.');
          tx.update(nr,{deletedAt:now,closed:true});
          return;
        }
        if(night.deletedAt!==undefined)fail('not-found','This private room was deleted by the host');
        if(removed&&action!=='redeem')fail('permission-denied','The host removed you from this room');
        if(action==='join'){
          if(memberName)return;
          if(night.closed)fail('failed-precondition','This private room has ended');
          if((user.isGuest||payload.token)&&(!validInviteToken(payload.token)||payload.token!==night.inviteToken))fail('permission-denied','Use the invitation link from the host');
          const rr=roundRef(code,night.roundNumber),race=roundFrom(await tx.get(rr));
          const name=availableMemberName({...night.members,...race.members},user.isGuest?guestName(payload.name):user.username);
          night={...night,rosterVersion:rosterVersion(night)+1,members:{...night.members,[name]:{uid:user.uid,isGuest:user.isGuest}}};tx.set(nr,night);tx.set(membershipRef(user.uid,code),{created:now});
          // A late arrival watches this race and is carried into the next. Existing tickets never change.
          if(!race.started&&!race.finished){race.members[name]={uid:user.uid,isGuest:user.isGuest,bets:{},pot:0,confirmed:false,joinedAt:now};tx.set(rr,{number:night.roundNumber,races:{[race.code]:race}});}return;
        }
        if(!memberName&&!removed)fail('permission-denied','This private room is private');
        if(hostAction&&!host)fail('permission-denied','Only the host can do that');
        if(action==='sound'){if(!['tv','phones'].includes(payload.output))fail('invalid-argument','Choose TV or phones');tx.update(nr,{soundOutput:payload.output});return;}
        if(action==='resetDisplay'){tx.update(nr,{displayToken:display});return;}
        const number=action==='redeem'?payload.roundNumber:night.roundNumber;
        if(!Number.isInteger(number)||number<1||number>night.roundNumber)fail('invalid-argument','Invalid race number');
        const rr=roundRef(code,number),roundSnapshot=await tx.get(rr),legacyCode=roundSnapshot.data()?.legacyCode,race=roundFrom(roundSnapshot);
        if(legacyCode&&action==='redeem'){
          const store=createRaceStore({ref:(collection,id)=>db.doc(collection+'/'+id),transact:fn=>fn(tx)},{clock});
          const result=await store.privateRace({...user,username:memberName},legacyCode,'redeem',payload.data||{});alreadyRedeemed=result.alreadyRedeemed===true;return;
        }
        if(action==='next'){
          if(!Number.isInteger(payload.expectedRound))fail('invalid-argument','Refresh your room and try again');
          if(payload.expectedRound<night.roundNumber)return;
          if(payload.expectedRound!==night.roundNumber||!race.finished||night.closed)fail('failed-precondition','Finish the current race before opening the next');
          const next=newNightRound(night,number+1,config,now);tx.update(nr,{roundNumber:number+1});tx.set(roundRef(code,number+1),{number:number+1,races:{[next.code]:next}});return;
        }
        if(action==='end'){if(race.started&&!race.finished)fail('failed-precondition','Let the race finish first');tx.update(nr,{closed:true});return;}
        if(night.closed&&!['redeem','settle'].includes(action))fail('failed-precondition','This private room has ended');
        if(action!=='redeem'&&payload.roundNumber!==number)fail('failed-precondition','A new race has opened. Refresh before placing an entry.');
        if(action==='renamePlayer'){
          let name;try{name=guestName(payload.data?.name);}catch(error){fail('invalid-argument',error.message);}
          if(name===memberName)return;
          const seats=[...Object.entries(night.members),...Object.entries(race.members)];
          const occupied=seats.some(([existing,member])=>member.uid!==user.uid&&foldName(existing)===foldName(name));
          if(occupied)fail('already-exists','That name is already in use in this room');
          night.members=withName(night.members,memberName,name);
          night.rosterVersion=rosterVersion(night)+1;
          if(host)night.hostUsername=name;
          tx.set(nr,night);
          const currentName=privateMemberName(race,user.uid);
          if(!race.started&&!race.finished&&currentName){
            race.members=withName(race.members,currentName,name);
            if(host)race.hostUsername=name;
            if(race.auction?.highBids)race.auction.highBids=Object.fromEntries(Object.entries(race.auction.highBids).map(([id,bid])=>[id,bid?.uid===user.uid?{...bid,username:name}:bid]));
            tx.set(rr,{number,races:{[race.code]:race}});
          }
          return;
        }
        if(action==='removePlayer'){
          const target=payload.data?.memberName;
          if(payload.data?.rosterVersion!==rosterVersion(night))fail('failed-precondition','The player list changed. Refresh and choose the player again');
          if(typeof target!=='string'||!Object.hasOwn(night.members,target))fail('not-found','Player not found in this room');
          const seat=night.members[target];
          if(seat.uid===night.hostUid)fail('failed-precondition','The host cannot be removed');
          delete night.members[target];
          night.rosterVersion=rosterVersion(night)+1;
          if(!seat.hostManaged)night.removedMembers={...night.removedMembers,[seat.uid]:{name:target}};
          tx.set(nr,night);
          const current=Object.entries(race.members).find(([,member])=>member.uid===seat.uid);
          if(current&&!race.started&&!race.finished){
            const [currentName,member]=current;
            const hasBid=Object.values(race.auction?.highBids||{}).some(bid=>bid?.uid===seat.uid);
            if(member.confirmed||member.pot>0||hasBid)race.members[currentName]={...member,removed:true,draftPending:false,confirmReminderAt:null};
            else delete race.members[currentName];
            tx.set(rr,{number,races:{[race.code]:race}});
          }
          return;
        }
        if(action==='draftStatus'||action==='remindBets'){
          if(race.started||race.finished)fail('failed-precondition','Betting has closed');
          if(action==='draftStatus'){
            if(typeof payload.data?.pending!=='boolean')fail('invalid-argument','Invalid draft status');
            const member=race.members[memberName];
            if(!canRemindBettor(member)||Boolean(member.draftPending)===payload.data.pending)return;
            member.draftPending=payload.data.pending;
          }else{
            const target=payload.data?.memberName;
            if(target!==undefined&&(typeof target!=='string'||!Object.hasOwn(race.members,target)))fail('invalid-argument','Choose a player in this race');
            const names=target===undefined?privateDraftNames(race):[target];
            for(const name of names)if(canRemindBettor(race.members[name]))race.members[name].confirmReminderAt=now;
          }
          tx.set(rr,{number,races:{[race.code]:race}});return;
        }
        if(manual){
          const oldSize=Object.keys(night.members).length;
          hostManagedEntry({night,race,uid:user.uid,action,data:payload.data,now,entryUid});
          if(action==='manualAdd'&&Object.keys(night.members).length!==oldSize){night.rosterVersion=rosterVersion(night)+1;tx.set(nr,night);}
          tx.set(rr,{number,races:{[race.code]:race}});return;
        }
        // Reuse the tested private auction, finance, race and redemption rules in
        // this same transaction; every round gets its own document and receipts.
        const store=createRaceStore({ref:(collection,id)=>collection==='global'&&id==='privateRaces'?rr:db.doc(collection+'/'+id),transact:fn=>fn({get:ref=>tx.get(ref),set:(ref,value)=>tx.set(ref,ref.path===rr.path?{...value,number}:value)})},{clock});
        try{const result=await store.privateRace({...user,username:memberName},race.code,action,payload.data||{});alreadyRedeemed=result.alreadyRedeemed===true;}
        catch(error){fail(error.code||'failed-precondition',error.message);}
      });
      if(['delete','continue'].includes(action))await syncMemberships((await db.doc('privateNights/'+code).get()).data(),action==='delete');
      return action==='delete'?{serverNow:clock(),deleted:true,code}:{...await response(code,user.uid),...(action==='redeem'?{alreadyRedeemed}:{} )};
    }
  };
}
