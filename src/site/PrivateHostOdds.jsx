import {useEffect,useId,useState} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {formatOdds,ODDS_NOTE} from '../data/odds-format.mjs';
import {oddsPresentation,potLabel} from '../broadcast/odds-presentation.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import './private-stage.css';

export function PrivateHostOdds({race}){
  const [revealedFor,setRevealedFor]=useState(null),id=useId(),open=revealedFor===race.code;
  useEffect(()=>{const hide=()=>{if(document.visibilityState!=='visible')setRevealedFor(null);};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);},[]);
  if(race.isHost!==true||race.started||race.finished)return null;
  const odds=oddsPresentation(race);
  return <section className="private-host-odds" aria-label="Private host odds">
    <div className="private-host-odds-heading"><strong>Developing odds {open?'· private view':'hidden'}</strong><button className="cast-button" aria-expanded={open} aria-controls={id} onClick={()=>setRevealedFor(open?null:race.code)}>{open?'Hide developing odds':'Show developing odds'}</button></div>
    <p>Pause TV mirroring before opening. Final odds are shown to everyone when betting closes.</p>
    {open&&<div id={id} className="private-host-odds-values" role="region" aria-label="Developing odds"><p>Betting pool <strong>{potLabel(odds.bettingPot)}</strong></p>{odds.rows.map(row=><div key={row.id}><b style={{'--silk':SILKS[row.id]}}>{row.id+1}</b><strong>{horseLabel(row.id,row.name)}</strong><span>{potLabel(race.oddsView?.horses?.find(h=>h.id===row.id)?.totalOnHorse)} bet</span><em title={ODDS_NOTE}>{formatOdds(row.odds,'Unbacked')}</em></div>)}</div>}
  </section>;
}
