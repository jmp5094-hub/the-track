import {useEffect,useRef,useState} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {stagedTheme} from '../../functions/race-theme.mjs';
import {SILKS} from './playback.mjs';
import {ThemeBadge} from '../site/RaceTheme';
import {appearanceKey} from './horse-appearance.mjs';
import {useNamedWinner} from './useNamedWinner';
import {useVictorySound} from './useVictorySound';
import {useStadiumAmbience} from './useStadiumAmbience';
import {VICTORY_CROWD,CIRCLE_CROWD} from './stadium-ambience.mjs';
import {claimFinishHandoff} from './finish-transition';
import {takeConnectedFinish} from './connected-finish';
import './winner-circle.css';

const shown=new Set();
export function WinnerCircle(props){
  return <WinnerPresentation key={appearanceKey(props.race)+'-'+props.winner} {...props}/>;
}
function WinnerPresentation({winner,name,raceName,owner,theme,race,announce=false,demo=false,onAnnouncementDone,onPresentationReady,children,label='Race winner',compact=false,celebrate=announce}){
  const stage=useRef(null),valid=Number.isInteger(winner)&&winner>=0&&winner<SILKS.length;
  const selectedTheme=stagedTheme(theme,race?.raceType||race?.type||'standard');
  const appearanceSeed=appearanceKey(race);
  const seenKey='track-victory-v1-'+appearanceSeed;
  const [procession]=useState(()=>{let seen=shown.has(seenKey);try{seen||=sessionStorage.getItem(seenKey)==='1';}catch{}return celebrate&&!compact&&!seen&&!matchMedia('(prefers-reduced-motion: reduce)').matches;});
  const [phase,setPhase]=useState(procession?'loading':'circle');
  const callback=useRef(onPresentationReady);callback.current=onPresentationReady;
  useVictorySound(announce&&phase==='victory-run');
  useStadiumAmbience(appearanceSeed,announce&&valid,phase==='circle'?CIRCLE_CROWD:VICTORY_CROWD);
  useNamedWinner({race,winner,enabled:announce,demo,onDone:onAnnouncementDone,ready:phase==='circle'});
  useEffect(()=>{
    if(!valid)return;
    const controller=new AbortController(),container=stage.current;
    const handoff=claimFinishHandoff(appearanceSeed);
    let view,complete=false;
    const settled=()=>{if(controller.signal.aborted||complete)return;complete=true;handoff.ready();setPhase('circle');callback.current?.();};
    // Failed/very slow WebGL must never trap the host before payouts.
    const deadline=setTimeout(()=>{controller.abort();view?.dispose();handoff.ready();setPhase('circle');callback.current?.();},10000);
    import('./winner-view').then(async({createWinnerView})=>{
      if(controller.signal.aborted)return;
      const bridge=takeConnectedFinish(appearanceSeed);
      const connected=bridge&&procession;
      if(bridge&&!connected)bridge.release();
      const options={bridge,winner,theme:selectedTheme,appearanceSeed,signal:controller.signal,celebrate:procession,
        onStart:()=>{if(controller.signal.aborted)return;clearTimeout(deadline);handoff.ready();setPhase('victory-run');shown.add(seenKey);if(shown.size>100)shown.delete(shown.values().next().value);try{sessionStorage.setItem(seenKey,'1');}catch{}},
        onSettled:()=>{clearTimeout(deadline);settled();}};
      if(connected){
        try{
          const {createConnectedWinnerView}=await import('./connected-winner-view');
          if(controller.signal.aborted){bridge.release();return;}
          view=await createConnectedWinnerView(container,options);
        }catch{
          bridge.release();container.closest('.winner-circle')?.classList.remove('is-connecting');
          if(!controller.signal.aborted)view=await createWinnerView(container,options);
        }
      }else view=await createWinnerView(container,options);
      if(controller.signal.aborted)view?.dispose();
    }).catch(()=>{clearTimeout(deadline);settled();});
    return()=>{clearTimeout(deadline);controller.abort();view?.dispose();handoff.release();};
  },[winner,valid,selectedTheme,appearanceSeed,procession,seenKey]);

  if(!valid)return <section className="winner-circle is-pending" aria-label={label}><p>Confirming the race result…</p></section>;
  return <section className={'winner-circle'+(compact?' is-compact':'')+(phase!=='circle'?' is-victory-run':'')} style={{'--winner-silk':SILKS[winner]}} aria-label={label} data-race-theme={selectedTheme} data-celebration={phase}>
    <div className="winner-circle-art">
      <span className="winner-circle-stage-label">THE TRACK <i/> {phase==='circle'?'WINNER’S CIRCLE':'VICTORY LAP'}</span>
      <div className="winner-circle-scene" ref={stage} aria-hidden="true">
        <svg className="winner-circle-fallback" viewBox="0 0 240 180"><ellipse cx="118" cy="151" rx="96" ry="14" fill="#dbc18b" opacity=".15"/><path d="m54 66 19-11 48 4 22-17 7-24 12 10 10-8 11 30 18 15-8 17-26-8-9 23-3 41 13 13h-22l-7-50-15 6-9 34 10 10H99l9-49-30-3-9 38 10 14H59l1-54-12-16-11 18-8-2 9-28z" fill="#d6bd8b"/><path d="m97 59 30 3-3 24-30-3z" fill="var(--winner-silk)"/></svg>
      </div>
      <small className="winner-circle-credit">Horse: <a href="https://vinish.dev" target="_blank" rel="noreferrer">vinish.dev</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
    </div>
    <div className="winner-circle-copy">
      <ThemeBadge theme={selectedTheme}/>
      <div className="winner-rosette" aria-hidden="true"><span>{winner+1}</span></div>
      <p className="winner-circle-kicker">{phase==='circle'?'First across the wire':'Taking a bow'}</p>
      <h2>{horseLabel(winner,name)}</h2>
      {raceName&&<p className="winner-circle-race">{raceName}</p>}
      {owner&&<p className="winner-circle-owner"><span>Winning owner</span><strong>{owner}</strong></p>}
      {children&&<div className="winner-circle-personal">{children}</div>}
    </div>
  </section>;
}
