export const WINNER_CIRCLE_HOLD_MS=6000;
const positive=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):0;

// Only the host already receives the complete, settled results. Do not infer
// prizes from odds, bids, stakes or the outcome of a local simulation.
export function winnerRollEntries(race){
  if(race?.isHost!==true||race.finished!==true)return [];
  return Object.entries(race.memberResults||{}).flatMap(([name,result])=>{
    const total=Math.round((positive(result?.payout)-positive(result?.betRefund)-positive(result?.auctionRefund))*100)/100;
    if(total<=0)return [];
    const ownerPayout=Math.min(total,positive(result.ownerPayout));
    const betPayout=Number.isFinite(result.betPayout)?positive(result.betPayout):Math.max(0,total-ownerPayout);
    return [{name,total,ownerPayout,betPayout}];
  }).sort((a,b)=>(b.ownerPayout>0)-(a.ownerPayout>0)||b.total-a.total||a.name.localeCompare(b.name));
}
