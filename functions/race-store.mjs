import {raceTimeline,OPENING_SECONDS,openingSeconds} from './race-timeline.mjs';
import {simulateRaceWithHistory} from './race-engine.mjs';
import {privateSeed,ENGINE_VERSION} from './race-rules.mjs';
import {ODDS_SECONDS,bettingClosesAt,privateStartAt} from './race-timing.mjs';
import {privateHostUid,privateMemberName} from './private-access.mjs';
import {availableMemberName,validInviteToken} from './private-invites.mjs';
import {privateAuctionState,PRIVATE_BID_WINDOW_MS,PRIVATE_BID_EXTENSION_MS} from './private-auction.mjs';
import {privateBettingPool,privateReturnsForWinner} from './private-payouts.mjs';

export const money=value=>Math.round(Number(value)*100)/100;
export function cleanTicket(input) {
  const bets={};
  for(const [key,value] of Object.entries(input||{})) {
    const amount=Number(value);
    if(!Number.isInteger(Number(key))||Number(key)<0||Number(key)>5||!Number.isFinite(amount)||amount<0)throw Error('Invalid ticket');
    if(amount>0){bets[key]=money(amount);if(!Number.isFinite(bets[key]))throw Error('Invalid ticket');}
  }
  const pot=money(Object.values(bets).reduce((a,b)=>a+b,0));
  if(!Number.isFinite(pot))throw Error('Invalid ticket');
  if(!(pot>0))throw Error('Place at least one bet');
  return {bets,pot};
}
export function priceTicket(bets,totalPot,betsPerHorse,winner){
  const odds=Object.fromEntries(Object.entries(betsPerHorse||{}).filter(([,v])=>v>0).map(([id,v])=>[id,totalPot/v]));
  return {bets,totalPot,odds,winner,payout:money((Number(bets?.[winner])||0)*(odds[winner]||0))};
}
const data=s=>(typeof s.exists==='function'?s.exists():s.exists)?s.data():{};
const requireBankRace=race=>{if(race?._privateCode||String(race?.id||'').startsWith('private_'))throw Error('Private races use separate play money');};
export function createRaceStore({ref,transact},{clock=Date.now}={}) {
  async function confirmTicket(user,race,input){
    requireBankRace(race);
    const ticket=cleanTicket(input);
    return transact(async tx=>{
      const ur=ref('users',user.uid),br=ref('bets',user.uid),pr=ref('global','racePots');
      const [us,bs,ps]=await Promise.all([tx.get(ur),tx.get(br),tx.get(pr)]);
      if(clock()>=bettingClosesAt(race))throw Error('Betting has closed');
      const u=data(us),b=data(bs),pots=data(ps),confirmed={...b.confirmed},previous=confirmed[race.id]?.pot||0;
      if(b.settled?.[race.id])throw Error('This race is already settled');
      const balance=money(u.balance-ticket.pot+previous);
      if(!Number.isFinite(balance)||balance<0)throw Error('Insufficient funds');
      const pool=pots[race.id]||{totalPot:0,betsPerHorse:{},contributors:{}};
      const old=pool.contributors?.[user.uid]||{bets:{},pot:0},totals={...pool.betsPerHorse};
      for(const [id,amount] of Object.entries(old.bets))totals[id]=money((totals[id]||0)-amount);
      for(const [id,amount] of Object.entries(ticket.bets))totals[id]=money((totals[id]||0)+amount);
      confirmed[race.id]={...ticket,raceId:race.id};
      tx.update(ur,{balance});tx.set(br,{...b,confirmed});
      tx.set(pr,{...pots,[race.id]:{totalPot:money(pool.totalPot-old.pot+ticket.pot),betsPerHorse:totals,contributors:{...pool.contributors,[user.uid]:ticket}}});
      return {balance,confirmed,...ticket};
    });
  }
  async function bankTransfer(user,type,value,operationId){
    const amount=money(value);
    if(!['deposit','withdraw'].includes(type)||!Number.isFinite(amount)||amount<=0||amount>1000000)throw Error('Enter a valid amount (max $1,000,000)');
    return transact(async tx=>{
      const ur=ref('users',user.uid),br=ref('bank',user.uid);
      const [us,bs]=await Promise.all([tx.get(ur),tx.get(br)]),u=data(us),b=data(bs),txs=b.txs||[];
      if(txs.some(t=>t.id===operationId))return {balance:u.balance,txs};
      const balance=money(u.balance+(type==='deposit'?amount:-amount));
      if(!Number.isFinite(balance)||balance<0)throw Error('Insufficient funds');
      const next=[{id:operationId,type,amount,balance,ts:clock()},...txs];
      tx.update(ur,{balance});tx.set(br,{...b,txs:next});return {balance,txs:next};
    });
  }
  async function settleTicket(user,race){
    requireBankRace(race);
    return transact(async tx=>{
      const ur=ref('users',user.uid),br=ref('bets',user.uid),hr=ref('history',user.uid);
      const [us,bs,hs,ps,rs]=await Promise.all([tx.get(ur),tx.get(br),tx.get(hr),tx.get(ref('global','racePots')),tx.get(ref('raceRolls',race.id))]);
      const u=data(us),b=data(bs),h=data(hs),result=data(rs),pool=data(ps)[race.id];
      if(b.settled?.[race.id])return {...b.settled[race.id],balance:u.balance,confirmed:b.confirmed||{}};
      if(!Number.isInteger(result.winner)||clock()<(result.visualFinishAt||Infinity))return null;
      const ticket=b.confirmed?.[race.id]||{bets:{},pot:0};
      const outcome=priceTicket(ticket.bets,pool?.totalPot||ticket.pot,pool?.betsPerHorse||ticket.bets,result.winner);
      const existing=(h.entries||[]).filter(e=>e.raceId===race.id);
      // Older releases used history as the settlement receipt. Never credit those tickets again.
      if(existing.length){outcome.payout=money(existing.reduce((n,e)=>n+(e.payout||0),0));outcome.bets=Object.fromEntries(existing.map(e=>[e.horseId,e.amount]));outcome.odds=Object.fromEntries(existing.filter(e=>e.odds).map(e=>[e.horseId,e.odds]));}
      const balance=money(u.balance+(existing.length?0:outcome.payout)),confirmed={...b.confirmed};delete confirmed[race.id];
      const entries=existing.length?h.entries:[...(h.entries||[]),...Object.entries(ticket.bets).map(([id,amount])=>({user:user.username,raceId:race.id,horseId:Number(id),amount,odds:outcome.odds[id]||null,won:Number(id)===result.winner,payout:Number(id)===result.winner?outcome.payout:0,time:clock(),raceName:race.name,horses:race.horses||null,horseName:race.horses?.[id]||null,raceType:race.type,condition:race.condition||'sunny',seed:race.seed??null,engineVersion:race.engineVersion||1,openingSeconds:openingSeconds(race)}))];
      tx.update(ur,{balance});tx.set(br,{...b,confirmed,settled:{...b.settled,[race.id]:outcome}});tx.set(hr,{...h,entries});
      // The shared pool remains available for every other bettor's independent settlement.
      return {...outcome,balance,confirmed};
    });
  }
  async function bid(user,race,horse,amount){
    amount=money(amount);
    return transact(async tx=>{
      const ar=ref('global','auctions'),ur=ref('users',user.uid);
      const [as,us]=await Promise.all([tx.get(ar),tx.get(ur)]),all=data(as).data||{},a=all[race.id]||{owners:{},bids:{},pot:0},u=data(us);
      const slot=Math.floor((clock()-(race.startTime-180000))/30000);
      if(slot<0||slot>5||(race.horseOrder?.[slot]??slot)!==horse)throw Error('Bidding for this horse has closed');
      if(Object.values(a.owners||{}).some(o=>o?.username===user.username))throw Error('You already own a horse');
      for(let i=0;i<slot;i++){const id=race.horseOrder?.[i]??i;const top=Object.entries(a.bids?.[id]||{}).sort((a,b)=>b[1]-a[1])[0];if(top?.[0]===user.username)throw Error('You already own a horse');}
      const bids=a.bids?.[horse]||{},top=Object.entries(bids).sort((a,b)=>b[1]-a[1])[0];
      if(!Number.isFinite(amount)||amount<Math.max(5,(top?.[1]||0)+1))throw Error('A higher bid is required');
      const held=a.escrow?.[horse];
      const previousRef=held&&held.uid!==user.uid?ref('users',held.uid):null;
      const previousUser=previousRef?data(await tx.get(previousRef)):null;
      const balance=money(u.balance-amount+(held?.uid===user.uid?held.amount:0));
      if(balance<0)throw Error('Insufficient funds');
      if(previousRef)tx.update(previousRef,{balance:money(previousUser.balance+held.amount)});
      tx.update(ur,{balance});
      tx.set(ar,{data:{...all,[race.id]:{...a,bids:{...a.bids,[horse]:{...bids,[user.username]:amount}},escrow:{...a.escrow,[horse]:{uid:user.uid,username:user.username,amount}}}}});
      return {balance};
    });
  }
  async function finalizeAuction(race){
    return transact(async tx=>{
      const ar=ref('global','auctions'),as=await tx.get(ar),all=data(as).data||{},a=all[race.id]||{owners:{},bids:{},pot:0};
      const owners={...a.owners};let changed=false;
      for(let slot=0;slot<6;slot++){
        if(clock()<race.startTime-180000+(slot+1)*30000)continue;
        const id=race.horseOrder?.[slot]??slot;if(owners[id]!==undefined)continue;
        const top=Object.entries(a.bids?.[id]||{}).sort((a,b)=>b[1]-a[1])[0];
        owners[id]=top?{username:top[0],amount:top[1]}:null;changed=true;
      }
      const next={...a,owners,pot:money(Object.values(owners).reduce((n,o)=>n+(o?.amount||0),0))};
      if(changed)tx.set(ar,{data:{...all,[race.id]:next}});return next;
    });
  }
  async function privateRace(user,code,action,payload={}){
    if(!user?.uid||!['create','delete','join','joinInvite','invite','lockJoins','openAuction','auctionBid','confirm','watch','start','settle','redeem'].includes(action))throw Error('Invalid private race request');
    return transact(async tx=>{
      const pr=ref('global','privateRaces'),ur=ref('users',user.uid);
      const [ps,us]=await Promise.all([tx.get(pr),tx.get(ur)]);
      // Balance is returned only for compatibility with already-open older clients.
      // Private entries, results and prize receipts never write to the bank ledger.
      const all=data(ps).races||{},balance=data(us).balance;let race=all[code];
      const archiveRef=['create','delete'].includes(action)?ref('privateRaceArchives',code):null;
      const archive=archiveRef?data(await tx.get(archiveRef)):null;
      if(action==='create'&&data(await tx.get(ref('privateNights',code))).code)throw Error('Race code already exists');
      if(action==='delete'){
        const target=race||archive?.race;
        if(!target)throw Object.assign(Error('Race not found'),{code:'not-found'});
        if(privateHostUid(target)!==user.uid)throw Object.assign(Error('Only the host can delete this race'),{code:'permission-denied'});
        if(target.started||target.finished)throw Object.assign(Error('Only races that have not started can be deleted'),{code:'failed-precondition'});
        if(race){const next={...all};delete next[code];
          // Retain the original record privately, including any legacy debit
          // evidence, while removing the room and disabling its code/invites.
          tx.set(archiveRef,{deletedAt:clock(),deletedByUid:user.uid,race});tx.set(pr,{races:next});
        }
        return {deleted:true,code,balance};
      }
      if(action==='create'){if(race||archive?.deletedAt!==undefined)throw Error('Race code already exists');race={...payload,code,fundingMode:'private-play-money',hostUid:user.uid,hostUsername:user.username,seed:privateSeed(code),engineVersion:ENGINE_VERSION,members:{[user.username]:{uid:user.uid,bets:{},confirmed:false,joinedAt:clock()}}};}
      else {
        if(!race)throw Error('Race not found');race={...race,fundingMode:'private-play-money',members:{...race.members}};
        if(race.continuationCode&&action!=='redeem')throw Error('Open the current private race to continue');
        const memberName=privateMemberName(race,user.uid);
        user={...user,username:memberName||user.username};
        if(action==='join'||action==='joinInvite'){
          if(!memberName){
            if(action==='joinInvite'&&(!validInviteToken(payload.token)||payload.token!==race.inviteToken))throw Object.assign(Error('This invite is unavailable. Ask the host for a new link.'),{code:'permission-denied'});
            if(race.started||race.finished)throw Error('This race has started');
            if(race.joinLocked)throw Error('The host has closed new joins');
            if(action==='joinInvite')user={...user,username:availableMemberName(race.members,user.username)};
            else if(Object.hasOwn(race.members,user.username))throw Error('This name is already in use in the private race');
            race.members[user.username]={uid:user.uid,bets:{},confirmed:false,joinedAt:clock(),isGuest:user.isGuest===true};
          }
        } else if(!memberName&&privateHostUid(race)!==user.uid)throw Object.assign(Error('Private race access denied'),{code:'permission-denied'});
        if(action==='invite'||action==='lockJoins'){
          if(privateHostUid(race)!==user.uid)throw Object.assign(Error('Only the host can manage invites'),{code:'permission-denied'});
          if(action==='invite'){if(!race.inviteToken){if(!validInviteToken(payload.token))throw Error('Invalid invite');race.inviteToken=payload.token;}}
          else race.joinLocked=payload.locked===true;
        }
        if(action==='openAuction'){
          if(privateHostUid(race)!==user.uid)throw Object.assign(Error('Only the host can open the auction'),{code:'permission-denied'});
          if(race.entryMode!=='auction'||race.started||race.finished)throw Error('This auction cannot be opened');
          if(!Number.isFinite(race.auction?.startedAt))race.auction={version:2,startedAt:clock(),highBids:{},extensions:{}};
        }
        if(action==='auctionBid'){
          const bidAt=clock(),auction=privateAuctionState(race,bidAt),horse=payload.horse,amount=money(payload.amount);
          if(race.started||race.finished||auction?.phase!=='live'||horse!==auction.currentHorseId)throw Error('Bidding for this horse has closed');
          if(Object.values(auction.owners).some(owner=>owner?.uid===user.uid))throw Error('You already own a horse');
          if(!Number.isFinite(amount)||amount>1000000||amount<Math.max(5,(auction.topBid?.amount||0)+1))throw Error('Enter a higher bid, up to 1,000,000 play-money credits');
          race.auction={...race.auction,highBids:{...race.auction.highBids,[horse]:{uid:user.uid,username:user.username,amount}},
            bidderLastBids:{...race.auction.bidderLastBids,[user.uid]:{horseId:horse,amount,at:bidAt}}};
          if(auction.version===2&&auction.lotEndsAt-bidAt<=PRIVATE_BID_WINDOW_MS){
            race.auction.extensions={...race.auction.extensions,[horse]:(race.auction.extensions?.[horse]||0)+PRIVATE_BID_EXTENSION_MS};
            race.auction.lastExtension={horseId:horse,at:bidAt};
          }
        }
        if(action==='redeem'){
          const isHost=privateHostUid(race)===user.uid;
          const targetName=payload?.memberName??memberName;
          if(typeof targetName!=='string'||!Object.hasOwn(race.members,targetName))throw Object.assign(Error('Ticket not found'),{code:'not-found'});
          if(!isHost&&race.members[targetName].uid!==user.uid)throw Object.assign(Error('Only the host or ticket owner can redeem this ticket'),{code:'permission-denied'});
          const result=race.memberResults?.[targetName];
          if(!race.finished||!Number.isFinite(result?.payout)||result.payout<=0)throw Object.assign(Error('Only a finished ticket with credits to collect can be redeemed'),{code:'failed-precondition'});
          if(Object.hasOwn(race.redemptions||{},targetName))return {race,balance,alreadyRedeemed:true};
          race.redemptions={...race.redemptions,[targetName]:{redeemedAt:clock(),redeemedByUid:user.uid,redeemedByRole:isHost?'host':'player'}};
          tx.set(pr,{races:{...all,[code]:race}});
          return {race,balance,alreadyRedeemed:false};
        }
        if(action==='confirm'){
          if(race.started||race.members[user.username]?.uid!==user.uid)throw Error('Betting has closed');
          const ticket=cleanTicket(payload),me=race.members[user.username];
          // Preserve evidence of a legacy bank deduction before an entry is edited.
          const legacy=me.debited&&!Object.hasOwn(me,'legacyBankDebit')?{legacyBankDebit:me.pot||0}:{};
          race.members[user.username]={...me,...legacy,...ticket,confirmed:true,watching:false,draftPending:false,confirmReminderAt:null,debited:false,uid:user.uid};
        }
        if(action==='watch'){
          if(race.started||race.finished)throw Error('Betting has closed');
          const me=race.members[user.username];
          if(!me||me.uid!==user.uid)throw Object.assign(Error('Private race access denied'),{code:'permission-denied'});
          if(me.confirmed||me.pot>0)throw Error('Your confirmed bets already make you ready');
          race.members[user.username]={...me,watching:payload.watching===true,draftPending:false,confirmReminderAt:null};
        }
        if(action==='start'){if(privateHostUid(race)!==user.uid)throw Object.assign(Error('Only the host can start this race'),{code:'permission-denied'});if(!race.started){if(race.entryMode==='auction'&&privateAuctionState(race,clock()).phase!=='complete')throw Error('Finish all six auction lots before starting the race');race.started=true;race.startedAt=clock();race.countdownSeconds=ODDS_SECONDS;race.openingSeconds=OPENING_SECONDS;race.balancedPayouts=true;}}
        if(action==='settle'){
          if(!race.started)throw Error('Race has not started');
          if(race.finished&&race.memberResults)return {race,balance};
          const result=simulateRaceWithHistory(race.raceType,race.condition||'sunny',race.seed??privateSeed(code),race.engineVersion||1);
          if(clock()<privateStartAt(race)+raceTimeline({...result,openingSeconds:openingSeconds(race)}).duration)throw Error('Race is still running');
          const pool=privateBettingPool(race.members),totalPot=Number(pool.total)/100;
          const auction=privateAuctionState(race,clock());
          const returns=privateReturnsForWinner(pool,auction,result.winner,race.balancedPayouts===true);
          const memberResults=Object.fromEntries(Object.entries(race.members).map(([name,member])=>{
            const {betPayout,ownerPayout,betRefund,auctionRefund,payout,auctionSpent,ownedHorseId}=returns.get(name);
            return [name,{bets:member.bets||{},totalPot,odds:pool.odds,winner:result.winner,pot:money((member.pot||0)+auctionSpent),payout,won:betPayout+ownerPayout>0,
              betPayout,betRefund,...(auction?{ownerPayout,auctionRefund,auctionSpent,ownedHorseId}:{})}];
          }));
          race={...race,finished:true,winner:result.winner,memberResults,finishedAt:race.finishedAt??clock()};
        }
      }
      tx.set(pr,{races:{...all,[code]:race}});return {race,balance};
    });
  }
  return {confirmTicket,bankTransfer,settleTicket,bid,finalizeAuction,privateRace};
}
