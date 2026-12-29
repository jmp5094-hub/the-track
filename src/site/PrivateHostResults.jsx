import {useState} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {hostResultRows} from './host-results.mjs';
import './host-results.css';

const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export function PrivateHostResults({race}){
  const [search,setSearch]=useState('');
  if(race?.isHost!==true)return null;
  const rows=hostResultRows(race),visible=rows.filter(row=>row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const auctionWinner=rows.find(row=>row.entries.some(entry=>entry.kind==='Auction'&&entry.payout>0&&!entry.refunded));
  const auctionPrize=auctionWinner?.entries.find(entry=>entry.kind==='Auction'&&entry.payout>0&&!entry.refunded);
  const pot=(race.oddsView?.totalPool??0)+(race.auction?.pot??0);
  const returns=rows.reduce((sum,row)=>sum+Math.round((row.total||0)*100),0);
  const refunds=rows.reduce((sum,row)=>sum+Math.round(row.refund*100),0);
  const difference=Math.round(pot*100)-returns;
  return <section className="host-results" aria-label="All bets and results">
    <header><p className="track-kicker">Host records{race.roundNumber?' · Race '+race.roundNumber:''}</p><h2>{race.name}</h2><p>Every confirmed bet and auction purchase. Payouts include returned stakes.</p></header>
    {race.finished&&<p className="host-results-finish">Winner: <strong>{horseLabel(race.winner,race.horses?.[race.winner])}</strong></p>}
    {race.finished&&race.oddsView&&<dl className="host-pool-totals" aria-label="Pool reconciliation"><div><dt>Collected</dt><dd>{amount(pot)}</dd></div><div><dt>Winning payouts</dt><dd>{amount((returns-refunds)/100)}</dd></div><div><dt>Refunds</dt><dd>{amount(refunds/100)}</dd></div><div><dt>Difference</dt><dd>{amount(difference/100)}</dd></div></dl>}
    {auctionWinner&&<aside className="host-auction-prize" aria-label="Winning auction owner"><span>Winning auction owner</span><strong>{auctionWinner.name}</strong><span>{horseLabel(auctionPrize.horseId,race.horses?.[auctionPrize.horseId])}</span><b>Auction prize {amount(auctionPrize.payout)}</b><small>Purchase amount {amount(auctionPrize.amount)}</small></aside>}
    <label className="host-results-search">Find a player<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Player name"/></label>
    {visible.map(row=><article className="host-result-player" key={row.name} aria-label={'Bets and results for '+row.name}>
      <header><h3>{row.name}</h3><span>{row.settled?(row.total>0?(row.refund===row.total?'Refund ':'Payout ')+amount(row.total):row.entries.length?'No payout':'No bets placed'):race.finished?'Results settling…':row.entries.length?'Confirmed':'No bets placed'}</span></header>
      {row.entries.length>0?<div className="host-result-table"><table><thead><tr><th scope="col">Horse / entry</th><th scope="col">Placed</th><th scope="col">Result</th><th scope="col">Payout</th></tr></thead><tbody>{row.entries.map(entry=><tr key={entry.kind+entry.horseId}><th scope="row">{horseLabel(entry.horseId,race.horses?.[entry.horseId])}<small>{entry.kind==='Auction'?'Auction purchase':'Bet'}</small></th><td>{amount(entry.amount)}</td><td className={entry.payout>0&&!entry.refunded?'is-win':''}>{entry.refunded?'Refunded':entry.payout===null?'Pending':entry.payout>0?'Won':'Lost'}</td><td>{entry.payout===null?'—':amount(entry.payout)}</td></tr>)}</tbody></table></div>:<p>No confirmed bets or auction purchases.</p>}
      {row.total>0&&<p className="host-result-redemption">{row.receipt?'✓ Redeemed · '+new Date(row.receipt.redeemedAt).toLocaleString():'Not redeemed · available in Prize tickets'}</p>}
    </article>)}
    {!visible.length&&<p>{search?'No matching players.':'No players yet.'}</p>}
  </section>;
}
