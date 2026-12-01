import {useState} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {hostResultRows} from './host-results.mjs';
import './host-results.css';

const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export function PrivateHostResults({race}){
  const [search,setSearch]=useState('');
  if(race?.isHost!==true)return null;
  const rows=hostResultRows(race),visible=rows.filter(row=>row.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const auctionWinner=rows.find(row=>row.entries.some(entry=>entry.kind==='Auction'&&entry.payout>0));
  const auctionPrize=auctionWinner?.entries.find(entry=>entry.kind==='Auction'&&entry.payout>0);
  return <section className="host-results" aria-label="All bets and results">
    <header><p className="track-kicker">Host records{race.roundNumber?' · Race '+race.roundNumber:''}</p><h2>{race.name}</h2><p>Every confirmed bet and auction purchase. Payouts include returned stakes.</p></header>
    {race.finished&&<p className="host-results-finish">Winner: <strong>{horseLabel(race.winner,race.horses?.[race.winner])}</strong></p>}
    {auctionWinner&&<aside className="host-auction-prize" aria-label="Winning auction owner"><span>Winning auction owner</span><strong>{auctionWinner.name}</strong><span>{horseLabel(auctionPrize.horseId,race.horses?.[auctionPrize.horseId])}</span><b>Auction prize {amount(auctionPrize.payout)}</b><small>Purchase amount {amount(auctionPrize.amount)}</small></aside>}
    <label className="host-results-search">Find a player<input type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Player name"/></label>
    {visible.map(row=><article className="host-result-player" key={row.name} aria-label={'Bets and results for '+row.name}>
      <header><h3>{row.name}</h3><span>{row.settled?(row.total>0?'Payout '+amount(row.total):row.entries.length?'No payout':'No bets placed'):race.finished?'Results settling…':row.entries.length?'Confirmed':'No bets placed'}</span></header>
      {row.entries.length>0?<div className="host-result-table"><table><thead><tr><th scope="col">Horse / entry</th><th scope="col">Placed</th><th scope="col">Result</th><th scope="col">Payout</th></tr></thead><tbody>{row.entries.map(entry=><tr key={entry.kind+entry.horseId}><th scope="row">{horseLabel(entry.horseId,race.horses?.[entry.horseId])}<small>{entry.kind==='Auction'?'Auction purchase':'Bet'}</small></th><td>{amount(entry.amount)}</td><td className={entry.payout>0?'is-win':''}>{entry.payout===null?'Pending':entry.payout>0?'Won':'Lost'}</td><td>{entry.payout===null?'—':amount(entry.payout)}</td></tr>)}</tbody></table></div>:<p>No confirmed bets or auction purchases.</p>}
      {row.total>0&&<p className="host-result-redemption">{row.receipt?'✓ Redeemed · '+new Date(row.receipt.redeemedAt).toLocaleString():'Not redeemed · available in Prize tickets'}</p>}
    </article>)}
    {!visible.length&&<p>{search?'No matching players.':'No players yet.'}</p>}
  </section>;
}
