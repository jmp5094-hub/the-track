const positive=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;
const horseId=value=>Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<6;

// Read settled payouts, never recreate them from rounded display odds.
export function hostResultRows(race){
  if(race?.isHost!==true)return [];
  const members=race.members||{},results=race.memberResults||{},owners=race.auction?.owners||{};
  const names=new Set([...Object.keys(members),...Object.keys(results),...Object.values(owners).map(o=>o?.username).filter(Boolean)]);
  return [...names].map(name=>{
    const member=members[name]||{},result=results[name],settled=race.finished===true&&result!=null;
    const total=settled?positive(result.payout):null;
    const betRefund=settled?positive(result.betRefund):0,auctionRefund=settled?positive(result.auctionRefund):0;
    const ownerPayout=settled?Math.min(total,positive(result.ownerPayout)):null;
    const betPayout=settled?(result.betPayout??Math.round(Math.max(0,total-ownerPayout-betRefund-auctionRefund)*100)/100):null;
    const bets=result?.bets||(member.confirmed?member.bets:{});
    const entries=Object.entries(bets||{}).filter(([id,value])=>horseId(id)&&positive(value)>0).map(([id,value])=>({
      kind:'Bet',horseId:Number(id),amount:positive(value),
      payout:settled?(betRefund?positive(value):Number(id)===race.winner?betPayout:0):null,
      ...(betRefund?{refunded:true}:{}),
    }));
    const owned=Object.entries(owners).filter(([id,owner])=>horseId(id)&&owner?.username===name);
    if(!owned.length&&result?.ownedHorseId!=null&&horseId(result.ownedHorseId))owned.push([result.ownedHorseId,{amount:result.auctionSpent}]);
    for(const [id,owner] of owned)entries.push({kind:'Auction',horseId:Number(id),amount:positive(owner.amount),payout:settled?(auctionRefund||(Number(id)===race.winner?ownerPayout:0)):null,...(auctionRefund?{refunded:true}:{})});
    return {name,entries,settled,total,refund:Math.round((betRefund+auctionRefund)*100)/100,receipt:race.redemptions?.[name]||null};
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
