import {HorsePortrait} from './HorsePortrait';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {RACE_FORMATS} from '../../functions/race-rules.mjs';
import {privateStartAt} from '../../functions/race-timing.mjs';
import {privateRaceNow} from '../data/private-clock.mjs';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import {formatOdds} from '../data/odds-format.mjs';
import {oddsPresentation,oddsCallPlan,oddsCueAt,potLabel} from '../broadcast/odds-presentation.mjs';
import {useOddsAnnouncement} from '../broadcast/useOddsAnnouncement';
import oddsClips from '../broadcast/voice-odds.json';
import {AudioControls} from '../broadcast/AudioControls';
import {raceAudio} from '../broadcast/audio-session';
import './private-stage.css';
import {useRacePreparation} from '../broadcast/race-preparation';
import {raceTheme} from '../../functions/race-theme.mjs';
import {openingSeconds} from '../../functions/race-timeline.mjs';
import {useRaceOpening} from '../broadcast/useRaceOpening';
import {HolidayTrim,ThemeBadge} from './RaceTheme';

export function FullscreenButton(){
  const [full,setFull]=useState(Boolean(document.fullscreenElement));
  useEffect(()=>{const sync=()=>setFull(Boolean(document.fullscreenElement));document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync);},[]);
  if(!document.fullscreenEnabled)return null;
  return <button className="cast-button" onClick={()=>{const task=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();task?.catch(()=>{});}}>{full?'Exit fullscreen':'Fullscreen'}</button>;
}
export function PrivateStage({children,host=false,theme}){
  const root=useRef(null);
  useEffect(()=>{
    raceAudio.setLobby(false);
    const overflow=document.body.style.overflow,hidden=[];document.body.style.overflow='hidden';
    for(const node of document.body.children)if(node!==root.current&&!node.classList.contains('track-audio-panel')){hidden.push([node,node.inert]);node.inert=true;}
    return()=>{document.body.style.overflow=overflow;hidden.forEach(([node,inert])=>{node.inert=inert;});};
  },[]);
  return createPortal(<section ref={root} className={'track-app private-stage'+(host?' is-host-stage':' is-player-stage')} aria-label={host?'Host race presentation':'Your race board'} data-race-theme={raceTheme(theme)}><HolidayTrim theme={theme}/>{children}</section>,document.body);
}
export function PrivateDialog({title,onClose,children,className=''}){
  const dialog=useRef(null),close=useRef(null);
  useEffect(()=>{const previous=document.activeElement;dialog.current.showModal();close.current.focus();return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  return <dialog ref={dialog} className={'cast-dialog '+className} aria-label={title} onCancel={e=>{e.preventDefault();onClose();}}><header><h2>{title}</h2><button ref={close} className="cast-button" onClick={onClose}>Close</button></header><div className="cast-dialog-content">{children}</div></dialog>;
}
export function PrivateGate({race,host=false,children,waitingContent,clock=privateRaceNow}){
  useRacePreparation({scene:host,sound:host});
  const [now,setNow]=useState(clock);
  useEffect(()=>{const timer=setInterval(()=>setNow(clock()),100);return()=>clearInterval(timer);},[clock]);
  const starting=race.started&&!race.finished,remaining=Math.max(0,Math.ceil((privateStartAt(race)-now)/1000));
  useRaceOpening({raceId:race.code,startTime:privateStartAt(race),clock,opening:openingSeconds(race),enabled:host&&starting});
  const presentation=oddsPresentation(race),signature=JSON.stringify(presentation);
  const plan=useMemo(()=>oddsCallPlan(JSON.parse(signature),oddsClips),[signature]);
  useOddsAnnouncement({host,starting,raceId:race.code,startTime:privateStartAt(race),clock,plan});
  const cue=starting?oddsCueAt(plan,(now-privateStartAt(race))/1000):null;
  const rows=starting?presentation.rows:race.horses.map((name,id)=>({name,id}));
  const backed=presentation.rows.filter(row=>row.odds!==null),favorite=backed[0]?.odds,longshot=backed.at(-1)?.odds;
  return <section className="cast-gate" data-private-countdown={starting?remaining:undefined}>
    <header className="cast-heading"><div><p>{RACE_FORMATS[race.raceType]} · {race.condition==='rain'?'Rain':race.condition==='fog'?'Fog':'Clear'}</p><h1>{race.name}</h1><ThemeBadge theme={race.theme}/></div><div className="cast-tools">{host&&<><AudioControls/><FullscreenButton/></>}</div></header>
    <div className="cast-gate-body"><div className="cast-intro">
      {starting?<>
        <p className="track-kicker">Final odds · Favorite to long shot</p>
        <div className="cast-start-clock"><strong className="cast-countdown" aria-label="Seconds until the start">{remaining}</strong><span>seconds to the start</span></div>
        <div className={'cast-pot'+(cue?.key==='pot'||cue?.key==='auctionPot'?' is-calling':'')} aria-label="Total pot">
          <span>Total pot</span><strong>{presentation.ready?potLabel(presentation.totalPot):'—'}</strong>
          {presentation.isAuction&&presentation.ready&&<small>Betting pot {potLabel(presentation.bettingPot)} · <span className={cue?.key==='auctionPot'?'cast-auction-pot-calling':undefined}>Auction pot {potLabel(presentation.auctionPot)}</span></small>}
        </div>
        <p className="cast-odds-caption" data-odds-cue={cue?.key||''}>{cue?.text||'Betting closed. The field is heading to the gate.'}</p>
        <small>Rounded profit odds · Payouts include your stake{presentation.isAuction?' · Odds use the betting pool':''}.</small>
      </>:waitingContent||<><p className="track-kicker">{host?'Your screen is the big screen':'Ready for the next race'}</p><h2>Meet the field.</h2><p>{host?'Mirror this phone to your TV. The race and commentary play here.':'Watch the TV and follow the numbered board here.'}</p></>}
    </div><div className="cast-field-card" aria-label="Runners and final odds">{rows.map(({name,id,odds})=><div key={id} data-horse-id={id} className={starting&&cue?.horseId===id?'is-calling':''} aria-current={starting&&cue?.horseId===id?'true':undefined}><HorsePortrait race={race} id={id}/><strong>{horseLabel(id,name)}</strong><span>{starting&&presentation.ready?<><em>{formatOdds(odds,'Unbacked')}</em><small>{odds===null?'No bets placed':odds===favorite?(backed.filter(r=>r.odds===favorite).length>1?'Joint favorite':'Favorite'):odds===longshot?'Long shot':'Final odds'}</small></>:'At the gate'}</span></div>)}</div>{children}</div>
  </section>;
}
