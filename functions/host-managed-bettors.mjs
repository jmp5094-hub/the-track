import {guestName} from './private-invites.mjs';
import {cleanTicket} from './race-store.mjs';

const fail=(code,message)=>{throw Object.assign(Error(message),{code});};
// These are room entries, never login accounts, bank balances or impersonation.
export function hostManagedEntry({night,race,uid,action,data,now,entryUid}){
  if(night.hostUid!==uid)fail('permission-denied','Only the host can manage these bettors');
  if(night.closed||race.started||race.finished)fail('failed-precondition','Betting has closed');
  if(!data||typeof data!=='object'||Array.isArray(data))fail('invalid-argument','Invalid bettor entry');
  if(action==='manualAdd'){
    if(typeof data.requestId!=='string'||!/^[A-Za-z0-9_-]{16,80}$/.test(data.requestId))fail('invalid-argument','Please try adding this bettor again');
    // Retrying after a lost response must not add the same family member twice.
    if(Object.values(night.members).some(m=>m.hostManaged===true&&m.addRequestId===data.requestId))return;
    let name;try{name=guestName(data.name);}catch(error){fail('invalid-argument',error.message);}
    if(Object.keys({...night.members,...race.members}).some(existing=>existing.normalize('NFKC').toLowerCase()===name.toLowerCase()))fail('already-exists','That name is already in this room. Use a different name.');
    const member={uid:entryUid,hostManaged:true,addRequestId:data.requestId};
    night.members[name]=member;
    race.members[name]={...member,joinedAt:now,bets:{},pot:0,confirmed:false,watching:false};
    return;
  }
  const member=Object.hasOwn(race.members,data.memberName||'')?race.members[data.memberName]:null;
  if(!member?.hostManaged||member.removed||night.members[data.memberName]?.uid!==member.uid)fail('permission-denied','Choose a bettor added by the host');
  if(action==='manualWatch'){
    if(typeof data.watching!=='boolean')fail('invalid-argument','Choose whether this bettor is watching');
    if(member.confirmed||member.pot>0)fail('failed-precondition','This bettor already has confirmed bets');
    member.watching=data.watching;return;
  }
  const bets=data.bets;
  if(!bets||typeof bets!=='object'||Array.isArray(bets)||Object.entries(bets).some(([key,value])=>!/^[0-5]$/.test(key)||typeof value!=='number'||!Number.isFinite(value)||value<0||value>1000000||Math.abs(value*100-Math.round(value*100))>1e-7))fail('invalid-argument','Enter valid bets with up to two decimals');
  let ticket;try{ticket=cleanTicket(bets);}catch(error){fail('invalid-argument',error.message);}
  Object.assign(member,ticket,{confirmed:true,watching:false,debited:false});
}
