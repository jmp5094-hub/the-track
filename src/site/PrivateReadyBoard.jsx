import {useEffect,useState} from 'react';
import {privateReadiness} from '../../functions/private-ready.mjs';
const labels={ready:'Ready',watching:'Watching',choosing:'Choosing'};
export function PrivateReadyBoard({race,join}){
  const status=race.readiness||privateReadiness(race),[page,setPage]=useState(0),[automatic,setAutomatic]=useState(true),[pageSize,setPageSize]=useState(()=>innerHeight<700?4:6),pages=Math.max(1,Math.ceil(status.total/pageSize)),current=page%pages;
  useEffect(()=>{const resize=()=>setPageSize(innerHeight<700?4:6);window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
  useEffect(()=>{if(!automatic||pages<2)return;const timer=setInterval(()=>setPage(p=>(p+1)%pages),5000);return()=>clearInterval(timer);},[pages,automatic]);
  return <section className={'private-ready-board'+(join?' has-join':'')} aria-label="Who's ready">
    <div className="private-ready-players">
      <header><p className="track-kicker">Who’s ready?</p><h2>{status.ready+status.watching} <small>of {status.total} ready</small></h2><p>{status.ready} betting · {status.watching} watching · {status.waiting} choosing</p></header>
      <ul>{status.players.slice(current*pageSize,current*pageSize+pageSize).map(player=><li key={player.name} className={'is-'+player.state}><strong title={player.name}>{player.name}</strong><span>{player.state==='choosing'?'…':'✓'} {labels[player.state]}</span></li>)}</ul>
    </div>
    {join}
    <div className="private-ready-footer">
      {pages>1&&<nav aria-label="Player pages"><button type="button" onClick={()=>{setAutomatic(false);setPage((current+pages-1)%pages);}} aria-label="Previous players">←</button><span>{current*pageSize+1}–{Math.min(status.total,(current+1)*pageSize)} of {status.total}</span><button type="button" onClick={()=>{setAutomatic(false);setPage((current+1)%pages);}} aria-label="Next players">→</button><button type="button" aria-pressed={automatic} onClick={()=>setAutomatic(v=>!v)}>{automatic?'Pause pages':'Auto pages'}</button></nav>}
      <small>Names and readiness only. Bets stay private.</small>
    </div>
  </section>;
}
export function confirmPrivateStart(race){
  const status=privateReadiness(race);
  return !status.waiting||window.confirm(`${status.waiting} player${status.waiting===1?' is':'s are'} still choosing.\n\nStarting closes betting immediately and begins the 20-second odds presentation. Start anyway?`);
}
