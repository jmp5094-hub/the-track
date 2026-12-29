import {horseLabel} from '../data/horse-label.mjs';
import {raceTheme} from '../../functions/race-theme.mjs';
import {HorsePortrait} from './HorsePortrait';
import './private-prize-ticket.css';

const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export const confirmPrizeRedemption=(race,name)=>window.confirm(`Mark ${name}'s ticket for ${race.name} as redeemed?\n\nConfirm after the credits have been collected. This cannot be undone.`);

// Presentation only: the settled result and server receipt remain authoritative.
export function PrivatePrizeTicket({race,name,result,receipt,busy=false,saving=false,onRedeem}){
  if(!race.finished||!Number.isFinite(Number(result?.payout))||Number(result.payout)<=0)return null;
  const ownerPrize=Number(result.ownerPayout)||0,betPrize=Number(result.betPayout)||0;
  const betRefund=Number(result.betRefund)||0,auctionRefund=Number(result.auctionRefund)||0;
  const refundOnly=result.won===false,hasRefund=betRefund>0||auctionRefund>0;
  return <article className={'derby-ticket'+(receipt?' is-redeemed':'')} data-race-theme={raceTheme(race.theme)} aria-label={`${receipt?'Redeemed ticket':refundOnly?'Refund ticket':'Prize ticket'} for ${name}${race.roundNumber?', race '+race.roundNumber:''}`}>
    <header className="derby-ticket-brand"><span>Ⅲ THE TRACK</span><span>{race.roundNumber?'RACE '+race.roundNumber:'PRIVATE RACE'} · {receipt?'COLLECTED':refundOnly?'REFUND':'WINNER'}</span></header>
    <div className="derby-ticket-body">
      <div className="derby-ticket-heading"><h2>{receipt?'Credits collected':refundOnly?'Refund ticket':'Winning ticket'}</h2><span className="derby-ticket-seal" aria-hidden="true">{refundOnly?'↺':'★'}</span></div>
      <div className="derby-ticket-prize"><span>{refundOnly?'Your refund':hasRefund?'Your total return':ownerPrize>0?'Your total prize':'Your prize'}</span><strong>{amount(result.payout)}</strong></div>
      {(ownerPrize>0||hasRefund)&&<ul className="derby-ticket-breakdown private-return-breakdown">
        {betPrize>0&&<li>Betting payout <b>{amount(betPrize)}</b></li>}
        {ownerPrize>0&&<li>Auction prize <b>{amount(ownerPrize)}</b></li>}
        {betRefund>0&&<li>Betting refund <b>{amount(betRefund)}</b> · No bets on the winner</li>}
        {auctionRefund>0&&<li>Auction refund <b>{amount(auctionRefund)}</b> · The winner was unsold</li>}
      </ul>}
      <div className="derby-ticket-runner"><HorsePortrait race={race} id={race.winner} size={48}/><div><span>Winning horse</span><strong>{horseLabel(race.winner,race.horses?.[race.winner])}</strong></div></div>
      <dl className="derby-ticket-details"><div><dt>Ticket holder</dt><dd>{name}</dd></div><div><dt>Race</dt><dd>{race.name}</dd></div></dl>
    </div>
    <footer className="derby-ticket-stub">
      {receipt?<div className="derby-ticket-receipt" role="status"><strong>✓ Redeemed</strong><span>Credits collected · {new Date(receipt.redeemedAt).toLocaleString()}</span></div>:<><p>Present this ticket to the host to collect your credits.</p><button type="button" disabled={busy||!onRedeem} onClick={()=>onRedeem(name)}>{saving?'Saving…':'Mark redeemed'}</button><small>Confirm after collecting your credits.</small></>}
    </footer>
  </article>;
}
