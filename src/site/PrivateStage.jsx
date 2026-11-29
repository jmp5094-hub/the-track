import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {RACE_FORMATS} from '../../functions/race-rules.mjs';
import {privateStartAt} from '../../functions/race-timing.mjs';
import {privateRaceNow} from '../data/private-clock.mjs';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import {RaceIntro} from '../broadcast/RaceIntro';
import {AudioControls} from '../broadcast/AudioControls';
import {raceAudio} from '../broadcast/audio-session';
import './private-stage.css';

export function FullscreenButton(){
  const [full,setFull]=useState(Boolean(document.fullscreenElement));
  useEffect(()=>{const sync=()=>setFull(Boolean(document.fullscreenElement));document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync);},[]);
  if(!document.fullscreenEnabled)return null;
  return <button className="cast-button" onClick={()=>{const task=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();task?.catch(()=>{});}}>{full?'Exit fullscreen':'Fullscreen'}</button>;
}
export function PrivateStage({children,host=false}){
  const root=useRef(null);
  useEffect(()=>{
    raceAudio.setLobby(false);
    const overflow=document.body.style.overflow,hidden=[];document.body.style.overflow='hidden';
    for(const node of document.body.children)if(node!==root.current&&!node.classList.contains('track-audio-panel')){hidden.push([node,node.inert]);node.inert=true;}
    return()=>{document.body.style.overflow=overflow;hidden.forEach(([node,inert])=>{node.inert=inert;});};
  },[]);
  return createPortal(<section ref={root} className={'track-app private-stage'+(host?' is-host-stage':' is-player-stage')} aria-label={host?'Host race presentation':'Your race board'}>{children}</section>,document.body);
}
export function PrivateDialog({title,onClose,children}){
  const dialog=useRef(null),close=useRef(null);
  useEffect(()=>{const previous=document.activeElement;dialog.current.showModal();close.current.focus();return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  return <dialog ref={dialog} className="cast-dialog" aria-label={title} onCancel={e=>{e.preventDefault();onClose();}}><header><h2>{title}</h2><button ref={close} className="cast-button" onClick={onClose}>Close</button></header><div className="cast-dialog-content">{children}</div></dialog>;
}
export function PrivateGate({race,host=false,children,clock=privateRaceNow}){
  const [now,setNow]=useState(clock);
  useEffect(()=>{const timer=setInterval(()=>setNow(clock()),100);return()=>clearInterval(timer);},[clock]);
  const starting=race.started&&!race.finished,remaining=Math.max(0,Math.ceil((privateStartAt(race)-now)/1000));
  const odds=starting&&remaining<=10?(race.odds||race.oddsView?.horses):null;
  return <section className="cast-gate" data-private-countdown={starting?remaining:undefined}>
    <header className="cast-heading"><div><p>{RACE_FORMATS[race.raceType]} · {race.condition==='rain'?'Rain':race.condition==='fog'?'Fog':'Clear'}</p><h1>{race.name}</h1></div><div className="cast-tools">{host&&<><AudioControls/><FullscreenButton/></>}</div></header>
    <div className="cast-gate-body"><div className="cast-intro">
      {starting?<><strong className="cast-countdown" aria-label="Seconds until the start">{remaining}</strong><RaceIntro raceId={race.code} condition={race.condition} startTime={privateStartAt(race)} clock={clock} silent={!host} showCountdown/><p>{remaining>10?'Final odds appear at 10 seconds.':'Final odds · The race starts automatically.'}</p></>:<><p className="track-kicker">{host?'Your screen is the big screen':'Ready for the next race'}</p><h2>Meet the field.</h2><p>{host?'Mirror this phone to your TV. The race and commentary play here.':'Watch the TV and follow the numbered board here.'}</p></>}
    </div><div className="cast-field-card" aria-label="Runners and final odds">{race.horses.map((name,id)=><div key={id}><b style={{'--silk':SILKS[id]}}>{id+1}</b><strong>{horseLabel(id,name)}</strong><span>{odds?(odds.find(row=>row.id===id)?.odds?Number(odds.find(row=>row.id===id).odds).toFixed(2)+'×':'—'):'At the gate'}</span></div>)}</div>{children}</div>
  </section>;
}
