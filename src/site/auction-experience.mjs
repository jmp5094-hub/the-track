export const bidAmount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export function quickBids(topBid){
  const minimum=Math.round(Math.max(5,(Number(topBid)||0)+1)*100)/100;
  const rounded=(Math.floor(minimum/5)+1)*5;
  return [...new Set([minimum,rounded,rounded+5])].filter(n=>n<=1000000);
}
export function personalAuctionStatus(race,receipt){
  const a=race.auction,name=race.viewerName;if(!a||!name)return null;
  if(a.phase==='result'&&a.result?.winner?.username===name)return {kind:'won',text:`You won #${a.result.horseId+1}!`,detail:`${bidAmount(a.result.winner.amount)} credits · Your runner is ready.`};
  if(a.ownHorseId!==null&&a.ownHorseId!==undefined)return {kind:'owned',text:`Your runner: #${Number(a.ownHorseId)+1}`,detail:'Cheer them home!'};
  if(a.phase!=='live')return null;
  if(a.topBid?.username===name)return {kind:'leading',text:'You’re leading',detail:`Your bid: ${bidAmount(a.topBid.amount)}`};
  const bid=a.yourBid?.horseId===a.currentHorseId?a.yourBid:receipt?.horseId===a.currentHorseId?receipt:null;
  return bid?{kind:'outbid',text:'You’ve been outbid',detail:`Your ${bidAmount(bid.amount)} · Now ${bidAmount(a.topBid?.amount)}`} : null;
}
