import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
const amount=value=>Number(value).toLocaleString('en-US',{maximumFractionDigits:2});

export function livePrivateTicket(race){
  const ownedHorseId=race.auction?.ownHorseId;
  return {bets:race.members?.[race.viewerName]?.bets||{},ownedHorseId,auctionSpent:race.auction?.owners?.[ownedHorseId]?.amount,payouts:race.ticketPayouts};
}

// Callers supply only the viewer's scoped ticket, never the room's member list.
export function LivePrivateBets({ticket,names}){
  const rows=names.map((name,id)=>({id,name,bet:Math.max(0,Number(ticket.bets?.[id])||0),owned:String(ticket.ownedHorseId)===String(id),payout:ticket.payouts?.[id]})).filter(row=>row.bet>0||row.owned);
  const total=rows.reduce((sum,row)=>sum+row.bet,0);
  return <section className="live-private-bets" aria-label="Your live race bets">
    <header>{total>0?<><span>Total wagered</span><strong className="live-private-total">{amount(total)} credits</strong></>:<><strong>Your bets</strong><span>{rows.length?'Your auction horse':'No bets on this race'}</span></>}</header>
    {rows.length>0&&<div className="live-private-bet-list">{rows.map(row=><article key={row.id} className="live-private-bet" aria-label={horseLabel(row.id,row.name)}>
      <b style={{'--silk':SILKS[row.id]}} aria-hidden="true">{row.id+1}</b>
      <div className="live-private-bet-details">
        <strong className="live-private-bet-name" title={horseLabel(row.id,row.name)}>{horseLabel(row.id,row.name)}</strong>
        <span>{row.bet>0&&`Bet ${amount(row.bet)}`}{row.bet>0&&row.owned&&' · '}{row.owned&&(ticket.auctionSpent>0?`Auction ${amount(ticket.auctionSpent)}`:'Owned')}</span>
        {Number.isFinite(row.payout)&&<span className="live-private-if-win">Returns <strong>{amount(row.payout)}</strong> credits if this horse wins</span>}
      </div>
    </article>)}</div>}
  </section>;
}
