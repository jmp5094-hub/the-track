import {horseLabel} from '../data/horse-label.mjs';
import {raceTheme} from '../../functions/race-theme.mjs';
import {HorsePortrait} from './HorsePortrait';
import './private-prize-ticket.css';

const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export const confirmPrizeRedemption=(race,name)=>window.confirm(`Mark ${name}'s ticket for ${race.name} as redeemed?\n\nConfirm only after the prize has been collected. This cannot be undone.`);

// Presentation only: the settled result and server receipt remain authoritative.
export function PrivatePrizeTicket({race,name,result,receipt,busy=false,saving=false,onRedeem}){
  if(!race.finished||!Number.isFinite(Number(result?.payout))||Number(result.payout)<=0)return null;
  const ownerPrize=Number(result.ownerPayout)||0,betPrize=Number(result.betPayout)||0;
  return <article className={'derby-ticket'+(receipt?' is-redeemed':'')} data-race-theme={raceTheme(race.theme)} aria-label={`${receipt?'Redeemed ticket':'Prize ticket'} for ${name}${race.roundNumber?', race '+race.roundNumber:''}`}>
    <header className="derby-ticket-brand"><span>Ⅲ THE TRACK</span><span>{race.roundNumber?'RACE '+race.roundNumber:'PRIVATE RACE'} · {receipt?'COLLECTED':'WINNER'}</span></header>
    <div className="derby-ticket-body">
      <div className="derby-ticket-heading"><div><p className="derby-ticket-eyebrow">{receipt?'A winning day at the races':'A day at the races. A ticket to celebrate.'}</p><h2>{receipt?'Prize collected':'Winning ticket'}</h2></div><span className="derby-ticket-seal" aria-hidden="true">★</span></div>
      <div className="derby-ticket-prize"><span>{ownerPrize>0?'Your total prize':'Your prize'}</span><strong>{amount(result.payout)}</strong></div>
      {ownerPrize>0&&<p className="derby-ticket-breakdown">Auction prize <b>{amount(ownerPrize)}</b>{betPrize>0&&<> · Betting winnings <b>{amount(betPrize)}</b></>}</p>}
      <div className="derby-ticket-runner"><HorsePortrait race={race} id={race.winner} size={48}/><div><span>Winning horse</span><strong>{horseLabel(race.winner,race.horses?.[race.winner])}</strong></div></div>
      <dl className="derby-ticket-details"><div><dt>Ticket holder</dt><dd>{name}</dd></div><div><dt>Race</dt><dd>{race.name}</dd></div></dl>
    </div>
    <footer className="derby-ticket-stub">
      {receipt?<div className="derby-ticket-receipt" role="status"><strong>✓ Redeemed</strong><span>Prize collected · {new Date(receipt.redeemedAt).toLocaleString()}</span></div>:<><p>Present this winning ticket to the host to collect your prize.</p><button type="button" disabled={busy||!onRedeem} onClick={()=>onRedeem(name)}>{saving?'Saving…':'Mark redeemed'}</button><small>Confirm after collecting your prize.</small></>}
    </footer>
  </article>;
}
