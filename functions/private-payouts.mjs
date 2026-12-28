const cents=value=>BigInt(Math.round((Number(value)||0)*100));
const credits=value=>Number(value)/100;

export function privateBettingPool(members){
  const totals=Array(6).fill(0n);
  let total=0n,whole=true;
  const entries=Object.entries(members||{}).map(([name,member])=>{
    const stake=cents(member.pot);
    const bets=totals.map((_,id)=>cents(member.bets?.[id]));
    total+=stake;
    if(stake%100n||bets.some(bet=>bet%100n))whole=false;
    bets.forEach((bet,id)=>{totals[id]+=bet;});
    return {name,uid:member.uid,stake,bets};
  });
  const odds=Object.fromEntries(totals.flatMap((stake,id)=>stake>0n?[[id,Number(total)/Number(stake)]]:[]));
  return {entries,total,totals,whole,odds};
}

// Round all shares together. The largest remainders receive the remaining units
// in a stable order, so the quoted and settled returns spend the same pot.
function splitBettingPool({entries,total,totals,whole},winner){
  const winningStake=totals[winner];
  if(!winningStake)return new Map();
  const unit=whole?100n:1n,potUnits=total/unit;
  let remaining=potUnits;
  const shares=entries.filter(entry=>entry.bets[winner]>0n).map(entry=>{
    const portion=potUnits*entry.bets[winner];
    const units=portion/winningStake;
    remaining-=units;
    return {name:entry.name,units,remainder:portion%winningStake};
  }).sort((a,b)=>a.remainder===b.remainder?(a.name<b.name?-1:1):a.remainder>b.remainder?-1:1);
  return new Map(shares.map(({name,units},index)=>[name,credits((units+(BigInt(index)<remaining?1n:0n))*unit)]));
}

export function privateReturnsForWinner(pool,auction,winner,balanced){
  const shares=balanced?splitBettingPool(pool,winner):null;
  const winnerOwner=auction?.owners[winner];
  const ownedByUid=new Map(Object.entries(auction?.owners||{}).filter(([,owner])=>owner).map(([id,owner])=>[owner.uid,{id:Number(id),amount:owner.amount}]));
  return new Map(pool.entries.map(entry=>{
    const owned=ownedByUid.get(entry.uid);
    const betPayout=balanced?(shares.get(entry.name)||0):Math.round(credits(entry.bets[winner])*(pool.odds[winner]||0)*100)/100;
    const ownerPayout=winnerOwner?.uid&&winnerOwner.uid===entry.uid?auction.pot:0;
    const betRefund=balanced&&!pool.totals[winner]?credits(entry.stake):0;
    const auctionRefund=balanced&&!winnerOwner?(owned?.amount||0):0;
    const payout=credits(cents(betPayout)+cents(ownerPayout)+cents(betRefund)+cents(auctionRefund));
    return [entry.name,{betPayout,ownerPayout,betRefund,auctionRefund,payout,ownedHorseId:owned?.id??null,auctionSpent:owned?.amount||0}];
  }));
}
