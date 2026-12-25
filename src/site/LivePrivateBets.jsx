import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
const amount=value=>Number(value).toLocaleString('en-US',{maximumFractionDigits:2});

// Callers supply only the viewer's scoped ticket, never the room's member list.
export function LivePrivateBets({ticket,names}){
  const rows=names.map((name,id)=>({id,name,bet:Math.max(0,Number(ticket.bets?.[id])||0),owned:ticket.ownedHorseId===id})).filter(row=>row.bet>0||row.owned);
  const total=rows.reduce((sum,row)=>sum+row.bet,0);
  return <section className="live-private-bets" aria-label="Your live race bets">
    <header>{total>0?<><span>Total wagered</span><strong className="live-private-total">{amount(total)} credits</strong></>:<><strong>Your bets</strong><span>{rows.length?'Your auction horse':'No bets on this race'}</span></>}</header>
    {rows.length>0&&<div className="live-private-bet-list">{rows.map(row=><div key={row.id} className="live-private-bet" aria-label={horseLabel(row.id,row.name)+(row.owned?' · Your auction horse':'')+(row.bet?' · Bet '+amount(row.bet):'')}><b style={{'--silk':SILKS[row.id]}} aria-hidden="true">{row.id+1}</b><span className="live-private-bet-name" title={horseLabel(row.id,row.name)}>{horseLabel(row.id,row.name)}{row.owned&&<small>Owned</small>}</span><strong>{row.bet>0?amount(row.bet):'Owned'}</strong></div>)}</div>}
  </section>;
}
