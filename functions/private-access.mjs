import {privateAuctionView} from './private-auction.mjs';

const pick=(value,keys)=>Object.fromEntries(keys.filter(key=>value?.[key]!==undefined).map(key=>[key,value[key]]));
const ROOM_FIELDS=['code','name','hostUsername','raceType','horses','coats','condition','theme','seed','engineVersion','openingSeconds','created','started','startedAt','countdownSeconds','finished','winner','finishedAt','fundingMode','joinLocked','continuationCode'];
const MEMBER_FIELDS=['bets','pot','confirmed','watching','joinedAt'];
const RESULT_FIELDS=['bets','pot','odds','winner','payout','won','betPayout','ownerPayout','auctionSpent','ownedHorseId'];

// Older rooms already recorded the creator's UID on their membership. Never
// recover ownership from a mutable username or the client-writable user index.
export const privateHostUid=race=>race.hostUid||race.members?.[race.hostUsername]?.uid||null;
export const privateMemberName=(race,uid)=>uid?Object.entries(race.members||{}).find(([,member])=>!member.hostManaged&&member.uid===uid)?.[0]:undefined;

export function privateRoomView(race,uid,now=Date.now()) {
  if(!uid)return null;
  const isHost=privateHostUid(race)===uid,memberName=privateMemberName(race,uid);
  if(!isHost&&!memberName)return null;
  const view={...pick(race,ROOM_FIELDS),isHost,viewerName:memberName||race.hostUsername,members:{}};
  view.entryMode=race.entryMode==='auction'?'auction':'bets';
  if(view.entryMode==='auction')view.auction=privateAuctionView(race,uid,now);
  if(isHost&&race.inviteToken)view.inviteToken=race.inviteToken;
  for(const [name,member] of Object.entries(race.members||{})) {
    view.members[name]=isHost||member.uid===uid?pick(member,MEMBER_FIELDS):pick(member,['confirmed','watching','joinedAt']);
    if(isHost&&member.hostManaged)view.members[name].hostManaged=true;
  }
  if(race.memberResults) {
    view.memberResults=Object.fromEntries(Object.entries(race.memberResults)
      .filter(([name])=>isHost||race.members?.[name]?.uid===uid)
      .map(([name,result])=>[name,pick(result,RESULT_FIELDS)]));
  }
  if(race.redemptions) {
    view.redemptions=Object.fromEntries(Object.entries(race.redemptions)
      .filter(([name])=>isHost||race.members?.[name]?.uid===uid)
      .map(([name,receipt])=>[name,pick(receipt,['redeemedAt','redeemedByRole'])]));
  }
  // Final aggregate odds become public when betting closes, for the entire
  // countdown. Individual entries remain scoped to their owner and the host.
  if(isHost||race.finished||(race.started&&Number.isFinite(race.startedAt)&&now>=race.startedAt)) {
    const members=Object.values(race.members||{});
    const totalPool=members.reduce((n,m)=>n+(Number(m.pot)||0),0);
    view.oddsView={totalPool,horses:Array.from({length:6},(_,id)=>{
      const totalOnHorse=members.reduce((n,m)=>n+(Number(m.bets?.[id])||0),0);
      return {id,odds:totalPool>0&&totalOnHorse>0?Number((totalPool/totalOnHorse).toFixed(2)):null,...(isHost?{totalOnHorse}:{})};
    })};
  }
  return view;
}

export function privateRoomsView(rooms,uid,now=Date.now()) {
  return Object.fromEntries(Object.entries(rooms||{}).map(([code,race])=>[code,privateRoomView(race,uid,now)]).filter(([,view])=>view));
}

// The friends UI needs public race IDs, never another account's ticket document.
export function publicRaceActivity(confirmed,publicIds) {
  return Object.fromEntries(Object.keys(confirmed||{}).filter(id=>!id.startsWith('private_')&&publicIds.has(id)).map(id=>[id,true]));
}
