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
    const ownerPayout=settled?Math.min(total,positive(result.ownerPayout)):null;
    const betPayout=settled?Math.round(Math.max(0,total-ownerPayout)*100)/100:null;
    const bets=result?.bets||(member.confirmed?member.bets:{});
    const entries=Object.entries(bets||{}).filter(([id,value])=>horseId(id)&&positive(value)>0).map(([id,value])=>({
      kind:'Bet',horseId:Number(id),amount:positive(value),
      payout:settled?(Number(id)===race.winner?betPayout:0):null,
    }));
    const owned=Object.entries(owners).filter(([id,owner])=>horseId(id)&&owner?.username===name);
    if(!owned.length&&result?.ownedHorseId!=null&&horseId(result.ownedHorseId))owned.push([result.ownedHorseId,{amount:result.auctionSpent}]);
    for(const [id,owner] of owned)entries.push({kind:'Auction',horseId:Number(id),amount:positive(owner.amount),payout:settled?(Number(id)===race.winner?ownerPayout:0):null});
    return {name,entries,settled,total,receipt:race.redemptions?.[name]||null};
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
