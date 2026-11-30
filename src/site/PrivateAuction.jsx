import {useEffect,useState,useRef} from 'react';
import {privateRaceNow} from '../data/private-clock.mjs';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import {bidAmount as amount,quickBids,personalAuctionStatus} from './auction-experience.mjs';
import {HolidayTrim} from './RaceTheme';
import './private-auction.css';

export function AuctionField({race}){
  return <section className="auction-field" data-race-theme={race.theme} aria-label="Meet the field"><header><p className="track-kicker">The field is set</p><h2>Who are you cheering for?</h2><p>Finish your race bets. The host starts when everyone is ready.</p></header><ol>{race.horses.map((name,id)=>{const owner=race.auction.owners[id];return <li key={id} style={{'--silk':SILKS[id]}}><b aria-hidden="true">{id+1}</b><div><h3>{horseLabel(id,name)}</h3><p>{owner?<>Racing for <strong>{owner.username}</strong></>:<strong>No owner · Still in the race</strong>}</p></div></li>;})}</ol><footer>Auction pool <strong>{amount(race.auction.pot)}</strong></footer></section>;
}
export function PrivateAuction({race,onAction,displayOnly=false,connected=true}){
  const auction=race.auction,[now,setNow]=useState(privateRaceNow),[bid,setBid]=useState(''),[pending,setPending]=useState(false),busy=useRef(false),[error,setError]=useState(''),[receipt,setReceipt]=useState(null),[accepted,setAccepted]=useState('');
  useEffect(()=>{const timer=setInterval(()=>setNow(privateRaceNow()),100);return()=>clearInterval(timer);},[]);
  const id=auction.currentHorseId,options=quickBids(auction.topBid?.amount),minimum=options[0]??1000001,deadline=auction.lotEndsAt??(auction.startedAt+(id+1)*30000),seconds=id===null?0:Math.max(0,Math.ceil((deadline-now)/1000));
  const result=auction.result,resultSeconds=result?Math.max(0,Math.ceil((result.nextLotAt-now)/1000)):0,recentExtension=Number.isFinite(auction.extendedAt)&&now-auction.extendedAt>=0&&now-auction.extendedAt<3000;
  const attempt=useRef(null),currentLot=useRef(null);currentLot.current=race.code+':'+id;
  const personal=displayOnly?null:personalAuctionStatus(race,receipt),disabled=pending||!connected||seconds<=0||!options.length;
  useEffect(()=>{setBid('');setError('');setAccepted('');},[race.code,id,auction.phase]);
  useEffect(()=>{setReceipt(null);},[race.code]);
  useEffect(()=>{const sent=attempt.current;if(!connected||pending||!sent?.uncertain)return;const confirmed=auction.yourBid?.horseId===sent.horse&&auction.yourBid?.amount===sent.amount;if(confirmed){setError('');setAccepted('Bid accepted · '+amount(sent.amount));}else setError('Connection restored. Check the current bid before trying again.');sent.uncertain=false;},[connected,pending,auction.yourBid?.horseId,auction.yourBid?.amount,auction.yourBid?.at]);
  const action=async(type,payload)=>{if(busy.current||!connected)return;busy.current=true;const submittedLot=currentLot.current;attempt.current=payload?{...payload,uncertain:false}:null;setPending(true);setError('');setAccepted('');try{await onAction(type,payload);if(currentLot.current!==submittedLot)return;setBid('');if(type==='auctionBid'){setReceipt({horseId:payload.horse,amount:payload.amount});setAccepted('Bid accepted · '+amount(payload.amount));}}catch(e){if(attempt.current)attempt.current.uncertain=/unavailable|network|deadline|internal/i.test(e.code||'');setError(/unavailable|network|deadline|internal/i.test(e.code||'')?'Could not verify this bid. Reconnecting to check its status…':e.message);}finally{busy.current=false;setPending(false);}};
  const place=value=>action('auctionBid',{horse:id,amount:Number(value)});
  return <section className="track-private-auction private-auction-show" data-race-theme={race.theme} aria-label="Private horse auction" data-auction-phase={auction.phase}>
    <HolidayTrim theme={race.theme} scenery={false}/>
    <header className="private-auction-heading"><p className="track-kicker">Private horse auction</p><span className={connected?'auction-connected':'auction-reconnecting'} role="status">{connected?'● Live · One horse per player':'Reconnecting…'}</span></header>
    <div className="private-auction-main">
      {auction.phase==='waiting'?<div className="private-auction-waiting"><h3>Meet your next winner.</h3><p>Six horses. Each lot starts at 30 seconds.</p><p>Bids in the final 10 seconds add 3 seconds.</p>{race.isHost&&!displayOnly?<button className="track-primary" disabled={pending||!connected} onClick={()=>action('openAuction')}>Open auction</button>:<p>Waiting for the host to open the auction.</p>}</div>:
      auction.phase==='live'?<>
        <div className="private-auction-lot"><b style={{'--silk':SILKS[id]}} aria-hidden="true">{id+1}</b><div><small>Lot {id+1} of 6</small><h3>{horseLabel(id,race.horses?.[id])}</h3></div><strong className={seconds<=10?'is-final':''} aria-label="Time left in auction lot">{connected?seconds+'s':'—'}</strong></div>
        <div className="private-auction-leader" aria-live="polite"><span>{auction.topBid?'Leading bidder':'Opening bid'}</span><strong>{auction.topBid?.username||'Be the first to bid'}</strong><b>{amount(auction.topBid?.amount||5)} <small>credits</small></b></div>
        {personal&&<div className={'auction-personal is-'+personal.kind} role="status"><strong>{personal.text}</strong><span>{personal.detail}</span></div>}
        <p className={'private-auction-extension'+(recentExtension?' is-extended':'')} role="status">{!connected?'Bidding pauses on this phone until the room reconnects.':recentExtension?'+3 seconds added — new bid!':auction.version===2?'Final 10 seconds: each accepted bid adds 3 seconds.':'Bidding closes when the clock reaches zero.'}</p>
        {displayOnly?<p className="private-auction-phone-note">Place your bids on your phone.</p>:auction.ownHorseId!==null&&auction.ownHorseId!==undefined?<p className="private-auction-owned">You own {horseLabel(auction.ownHorseId,race.horses?.[auction.ownHorseId])}. Follow the remaining lots.</p>:<form className="private-auction-bidding" onSubmit={e=>{e.preventDefault();if(!disabled)place(bid||minimum);}}>
          <div className="auction-quick-bids" aria-label="Quick bids">{options.map(value=><button type="button" className="track-secondary" key={value} disabled={disabled} onClick={()=>place(value)}>Bid {amount(value)}</button>)}</div>
          <label htmlFor={'private-auction-bid-'+race.code}>Your bid <small>Minimum {amount(minimum)}</small></label>
          <div className="track-private-auction-input"><input id={'private-auction-bid-'+race.code} type="number" inputMode="decimal" min={minimum} max="1000000" step="0.01" value={bid} placeholder={String(minimum)} onChange={e=>setBid(e.target.value)} disabled={disabled}/><button className="track-primary" disabled={disabled}>{pending?'Sending bid…':!connected?'Reconnecting…':seconds<=0?'Closing lot…':'Place bid'}</button></div>
        <p className="auction-bid-receipt" role="status">{pending?'Sending bid… Waiting for acceptance.':accepted||'Tap a bid to submit that total.'}</p>
        </form>}
      </>:auction.phase==='result'&&result?<div className={'private-auction-result'+(personal?.kind==='won'?' is-your-win':'')} role="status" aria-live="polite" style={{'--silk':SILKS[result.horseId]}}>
        <b className="private-auction-result-number" aria-hidden="true">{result.horseId+1}</b><p>{horseLabel(result.horseId,race.horses?.[result.horseId])}</p><span>{personal?.kind==='won'?'YOU WON #'+(result.horseId+1)+'!':result.winner?'SOLD TO':'UNSOLD'}</span><strong>{result.winner?.username||'No bids this time'}</strong>{result.winner&&<b className="private-auction-winning-amount">{amount(result.winner.amount)} <small>credits</small></b>}<small>{result.horseId===5?'Auction wraps up':`Horse #${result.horseId+2} opens`} in {resultSeconds}s</small>
      </div>:<div className="private-auction-complete"><h3>The field is set.</h3><p>Auction complete. {race.started?'Enjoy the race.':'Place or confirm your race bets.'}</p><strong>{amount(auction.pot)} credits in the auction pool</strong></div>}
      {error&&<p role="alert" className="track-prize-error">{error}</p>}
    </div>
    <aside className="private-auction-summary" aria-label="Auction owners"><strong>The field</strong><ol>{race.horses.map((name,horse)=>{const closed=Object.hasOwn(auction.owners,horse),owner=auction.owners[horse];return <li key={horse} className={result?.horseId===horse?'is-latest':''}><b style={{'--silk':SILKS[horse]}} aria-hidden="true">{horse+1}</b><div><strong title={horseLabel(horse,name)}>{horseLabel(horse,name)}</strong><span>{owner?owner.username+' · '+amount(owner.amount):closed?'Unsold':id===horse?'Bidding now':'Coming up'}</span></div></li>;})}</ol><p>Auction pool <b>{amount(auction.pot)}</b></p></aside>
    {!displayOnly&&<small className="private-auction-privacy">Auction bids are public. Your race bets stay private.</small>}
  </section>;
}
