import {useEffect,useState,useRef} from 'react';
import {privateRaceNow} from '../data/private-clock.mjs';
import {horseLabel} from '../data/horse-label.mjs';

const credits=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2})+' credits';
export function PrivateAuction({race,onAction,displayOnly=false}){
  const auction=race.auction,[now,setNow]=useState(privateRaceNow),[amount,setAmount]=useState(''),[pending,setPending]=useState(false),busy=useRef(false),[error,setError]=useState('');
  useEffect(()=>{const timer=setInterval(()=>setNow(privateRaceNow()),250);return()=>clearInterval(timer);},[]);
  const id=auction.currentHorseId,minimum=Math.max(5,(auction.topBid?.amount||0)+1),seconds=id===null?0:Math.max(0,Math.ceil((auction.startedAt+(id+1)*30000-now)/1000));
  useEffect(()=>{setAmount('');setError('');},[id]);
  const action=async(type,payload)=>{if(busy.current)return;busy.current=true;setPending(true);setError('');try{await onAction(type,payload);setAmount('');}catch(e){setError(e.message);}finally{busy.current=false;setPending(false);}};
  return <section className="track-private-auction" aria-label="Private horse auction">
    <p className="track-kicker">Private horse auction</p>
    <p>Six 30-second lots. One horse per player. The winning horse’s owner collects the auction pool. Race bets are separate.</p>
    {!displayOnly&&<p className="track-private-list-note">Leading auction bids and owners are visible to the room. Your race bets and prize tickets stay private.</p>}
    {auction.phase==='waiting'?<>{race.isHost&&!displayOnly?<button className="track-primary" disabled={pending} onClick={()=>action('openAuction')}>Open auction</button>:<p>Waiting for the host to open the auction.</p>}</>:
      auction.phase==='live'?<div className="track-private-auction-ring">
        <div className="track-private-auction-top"><span>Lot {id+1} of 6</span><strong aria-label="Time left in auction lot">{seconds}s</strong></div>
        <h3>{horseLabel(id,race.horses?.[id])}</h3>
        <p>{auction.topBid?<><strong>{credits(auction.topBid.amount)}</strong> · Led by {auction.topBid.username}</>:'Opening bid: 5 credits'}</p>
        {displayOnly?<p>Place your bids on your phone.</p>:auction.ownHorseId!==null?<p>You own {horseLabel(auction.ownHorseId,race.horses?.[auction.ownHorseId])}. Follow the remaining lots.</p>:<form onSubmit={e=>{e.preventDefault();action('auctionBid',{horse:id,amount:Number(amount||minimum)});}}>
          <label htmlFor={'private-auction-bid-'+race.code}>Your bid</label>
          <div className="track-private-auction-input"><input id={'private-auction-bid-'+race.code} type="number" min={minimum} max="1000000" step="0.01" value={amount} placeholder={String(minimum)} onChange={e=>setAmount(e.target.value)} disabled={pending||seconds<=0}/><button className="track-primary" disabled={pending||seconds<=0}>{pending?'Submitting…':seconds<=0?'Closing lot…':'Place bid'}</button></div>
          <small>Minimum {credits(minimum)}. Your bank is never used.</small>
        </form>}
      </div>:<p className="site-confirmed">Auction complete. {race.started?'The field is set.':'The host can start the race when everyone is ready.'}</p>}
    {error&&<p role="alert" className="track-prize-error">{error}</p>}
    <div className="track-private-auction-owners">{Object.entries(auction.owners).map(([horse,owner])=><div key={horse}><strong>{horseLabel(horse,race.horses?.[horse])}</strong><span>{owner?owner.username+' · '+credits(owner.amount):'Unsold · no owner'}</span></div>)}</div>
    <p><strong>Auction pool: {credits(auction.pot)}</strong></p>
  </section>;
}
