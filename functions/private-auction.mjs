export const PRIVATE_LOT_MS=30000;
export const PRIVATE_RESULT_MS=3000;
export const PRIVATE_BID_WINDOW_MS=10000;
export const PRIVATE_BID_EXTENSION_MS=3000;
export function privateAuctionState(race,now){
  if(race.entryMode!=='auction')return null;
  const auction=race.auction,startedAt=auction?.startedAt,begun=Number.isFinite(startedAt),version=auction?.version===2?2:1,pause=version===2?PRIVATE_RESULT_MS:0;
  const lots=[];let cursor=startedAt;
  for(let horse=0;begun&&horse<6;horse++){
    const extra=version===2?Math.max(0,Number(auction.extensions?.[horse])||0):0,lotEndsAt=cursor+PRIVATE_LOT_MS+extra;
    lots.push({horseId:horse,lotStartsAt:cursor,lotEndsAt,nextLotAt:lotEndsAt+pause});cursor=lotEndsAt+pause;
  }
  const active=lots.find(lot=>now<lot.nextLotAt),owners={};
  for(const lot of lots)if(now>=lot.lotEndsAt)owners[lot.horseId]=auction.highBids?.[lot.horseId]||null;
  const phase=!begun?'waiting':!active?'complete':now>=active.lotEndsAt?'result':'live',id=phase==='live'?active.horseId:null;
  return {version,phase,startedAt:begun?startedAt:null,endsAt:begun?cursor:null,currentHorseId:id,
    lotEndsAt:active?.lotEndsAt??null,nextLotAt:active?.nextLotAt??null,extendedAt:active&&auction.lastExtension?.horseId===active.horseId?auction.lastExtension.at:null,
    result:phase==='result'?{horseId:active.horseId,winner:owners[active.horseId],closedAt:active.lotEndsAt,nextLotAt:active.nextLotAt}:null,
    owners,pot:Math.round(Object.values(owners).reduce((sum,owner)=>sum+(owner?.amount||0),0)*100)/100,topBid:id!==null?auction.highBids?.[id]||null:null};
}
export function privateAuctionView(race,uid,now){
  const state=privateAuctionState(race,now);if(!state)return null;
  const shown=bid=>bid?{username:bid.username,amount:bid.amount}:null;
  return {...state,result:state.result?{...state.result,winner:shown(state.result.winner)}:null,owners:Object.fromEntries(Object.entries(state.owners).map(([id,bid])=>[id,shown(bid)])),topBid:shown(state.topBid),
    yourBid:race.auction?.bidderLastBids?.[uid]?{...race.auction.bidderLastBids[uid]}:null,
    ownHorseId:Object.entries(state.owners).find(([,owner])=>owner?.uid===uid)?.[0]??null};
}
