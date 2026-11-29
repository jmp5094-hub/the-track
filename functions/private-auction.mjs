export const PRIVATE_LOT_MS=30000;
export function privateAuctionState(race,now){
  if(race.entryMode!=='auction')return null;
  const startedAt=race.auction?.startedAt;
  const begun=Number.isFinite(startedAt),slot=begun?Math.max(0,Math.min(6,Math.floor((now-startedAt)/PRIVATE_LOT_MS))):-1;
  const owners={};
  for(let horse=0;horse<Math.max(0,slot);horse++)owners[horse]=race.auction?.highBids?.[horse]||null;
  return {phase:!begun?'waiting':slot===6?'complete':'live',startedAt:begun?startedAt:null,endsAt:begun?startedAt+6*PRIVATE_LOT_MS:null,currentHorseId:slot>=0&&slot<6?slot:null,
    owners,pot:Math.round(Object.values(owners).reduce((sum,owner)=>sum+(owner?.amount||0),0)*100)/100,topBid:slot<6?race.auction?.highBids?.[slot]||null:null};
}
export function privateAuctionView(race,uid,now){
  const state=privateAuctionState(race,now);if(!state)return null;
  const shown=bid=>bid?{username:bid.username,amount:bid.amount}:null;
  return {...state,owners:Object.fromEntries(Object.entries(state.owners).map(([id,bid])=>[id,shown(bid)])),topBid:shown(state.topBid),
    ownHorseId:Object.entries(state.owners).find(([,owner])=>owner?.uid===uid)?.[0]??null};
}
