import {useEffect,useState,useRef} from 'react';
import {privateRaceNow} from '../data/private-clock.mjs';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import './private-auction.css';

const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export function PrivateAuction({race,onAction,displayOnly=false}){
  const auction=race.auction,[now,setNow]=useState(privateRaceNow),[bid,setBid]=useState(''),[pending,setPending]=useState(false),busy=useRef(false),[error,setError]=useState('');
  useEffect(()=>{const timer=setInterval(()=>setNow(privateRaceNow()),100);return()=>clearInterval(timer);},[]);
  const id=auction.currentHorseId,minimum=Math.max(5,(auction.topBid?.amount||0)+1),deadline=auction.lotEndsAt??(auction.startedAt+(id+1)*30000),seconds=id===null?0:Math.max(0,Math.ceil((deadline-now)/1000));
  const result=auction.result,resultSeconds=result?Math.max(0,Math.ceil((result.nextLotAt-now)/1000)):0,recentExtension=Number.isFinite(auction.extendedAt)&&now-auction.extendedAt>=0&&now-auction.extendedAt<3000;
  useEffect(()=>{setBid('');setError('');},[id,auction.phase]);
  const action=async(type,payload)=>{if(busy.current)return;busy.current=true;setPending(true);setError('');try{await onAction(type,payload);setBid('');}catch(e){setError(e.message);}finally{busy.current=false;setPending(false);}};
  return <section className="track-private-auction private-auction-show" aria-label="Private horse auction" data-auction-phase={auction.phase}>
    <header className="private-auction-heading"><p className="track-kicker">Private horse auction</p><span>One horse per player</span></header>
    <div className="private-auction-main">
      {auction.phase==='waiting'?<div className="private-auction-waiting"><h3>Meet your next winner.</h3><p>Six horses. Each lot starts at 30 seconds.</p><p>Bids in the final 10 seconds add 3 seconds.</p>{race.isHost&&!displayOnly?<button className="track-primary" disabled={pending} onClick={()=>action('openAuction')}>Open auction</button>:<p>Waiting for the host to open the auction.</p>}</div>:
      auction.phase==='live'?<>
        <div className="private-auction-lot"><b style={{'--silk':SILKS[id]}} aria-hidden="true">{id+1}</b><div><small>Lot {id+1} of 6</small><h3>{horseLabel(id,race.horses?.[id])}</h3></div><strong className={seconds<=10?'is-final':''} aria-label="Time left in auction lot">{seconds}s</strong></div>
        <div className="private-auction-leader" aria-live="polite"><span>{auction.topBid?'Leading bidder':'Opening bid'}</span><strong>{auction.topBid?.username||'Be the first to bid'}</strong><b>{amount(auction.topBid?.amount||5)} <small>credits</small></b></div>
        <p className={'private-auction-extension'+(recentExtension?' is-extended':'')} role="status">{recentExtension?'+3 seconds added — new bid!':auction.version===2?'Final 10 seconds: each accepted bid adds 3 seconds.':'Bidding closes when the clock reaches zero.'}</p>
        {displayOnly?<p className="private-auction-phone-note">Place your bids on your phone.</p>:auction.ownHorseId!==null?<p className="private-auction-owned">You own {horseLabel(auction.ownHorseId,race.horses?.[auction.ownHorseId])}. Follow the remaining lots.</p>:<form className="private-auction-bidding" onSubmit={e=>{e.preventDefault();action('auctionBid',{horse:id,amount:Number(bid||minimum)});}}>
          <label htmlFor={'private-auction-bid-'+race.code}>Your bid <small>Minimum {amount(minimum)}</small></label>
          <div className="track-private-auction-input"><input id={'private-auction-bid-'+race.code} type="number" inputMode="decimal" min={minimum} max="1000000" step="0.01" value={bid} placeholder={String(minimum)} onChange={e=>setBid(e.target.value)} disabled={pending||seconds<=0}/><button className="track-primary" disabled={pending||seconds<=0}>{pending?'Submitting…':seconds<=0?'Closing lot…':'Place bid'}</button></div>
        </form>}
      </>:auction.phase==='result'&&result?<div className="private-auction-result" role="status" aria-live="polite" style={{'--silk':SILKS[result.horseId]}}>
        <b className="private-auction-result-number" aria-hidden="true">{result.horseId+1}</b><p>{horseLabel(result.horseId,race.horses?.[result.horseId])}</p><span>{result.winner?'SOLD TO':'UNSOLD'}</span><strong>{result.winner?.username||'No bids this time'}</strong>{result.winner&&<b className="private-auction-winning-amount">{amount(result.winner.amount)} <small>credits</small></b>}<small>{result.horseId===5?'Auction wraps up':`Horse #${result.horseId+2} opens`} in {resultSeconds}s</small>
      </div>:<div className="private-auction-complete"><h3>The field is set.</h3><p>Auction complete. {race.started?'Enjoy the race.':'Place or confirm your race bets.'}</p><strong>{amount(auction.pot)} credits in the auction pool</strong></div>}
      {error&&<p role="alert" className="track-prize-error">{error}</p>}
    </div>
    <aside className="private-auction-summary" aria-label="Auction owners"><strong>The field</strong><ol>{race.horses.map((name,horse)=>{const closed=Object.hasOwn(auction.owners,horse),owner=auction.owners[horse];return <li key={horse} className={result?.horseId===horse?'is-latest':''}><b style={{'--silk':SILKS[horse]}} aria-hidden="true">{horse+1}</b><div><strong title={horseLabel(horse,name)}>{horseLabel(horse,name)}</strong><span>{owner?owner.username+' · '+amount(owner.amount):closed?'Unsold':id===horse?'Bidding now':'Coming up'}</span></div></li>;})}</ol><p>Auction pool <b>{amount(auction.pot)}</b></p></aside>
    {!displayOnly&&<small className="private-auction-privacy">Auction bids are public. Your race bets stay private.</small>}
  </section>;
}
