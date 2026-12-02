import {useEffect,useRef} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {raceTheme} from '../../functions/race-theme.mjs';
import {SILKS} from './playback.mjs';
import {ThemeBadge} from '../site/RaceTheme';
import {appearanceKey} from './horse-appearance.mjs';
import {useNamedWinner} from './useNamedWinner';
import './winner-circle.css';

export function WinnerCircle({winner,name,raceName,owner,theme,race,announce=false,demo=false,onAnnouncementDone,children,label='Race winner',compact=false}){
  const stage=useRef(null),valid=Number.isInteger(winner)&&winner>=0&&winner<SILKS.length;
  const selectedTheme=raceTheme(theme);
  const appearanceSeed=appearanceKey(race);
  useNamedWinner({race,winner,enabled:announce,demo,onDone:onAnnouncementDone});
  useEffect(()=>{
    if(!valid)return;
    const controller=new AbortController(),container=stage.current;
    let view;
    import('./winner-view').then(async({createWinnerView})=>{
      if(controller.signal.aborted)return;
      view=await createWinnerView(container,{winner,theme:selectedTheme,appearanceSeed,signal:controller.signal});
      if(controller.signal.aborted)view?.dispose();
    }).catch(()=>{/* The numbered result remains available without WebGL. */});
    return()=>{controller.abort();view?.dispose();};
  },[winner,valid,selectedTheme,appearanceSeed]);

  if(!valid)return <section className="winner-circle is-pending" aria-label={label}><p>Confirming the race result…</p></section>;
  return <section className={'winner-circle'+(compact?' is-compact':'')} style={{'--winner-silk':SILKS[winner]}} aria-label={label} data-race-theme={selectedTheme}>
    <div className="winner-circle-art">
      <span className="winner-circle-stage-label">THE TRACK <i/> WINNER’S CIRCLE</span>
      <div className="winner-circle-scene" ref={stage} aria-hidden="true">
        <svg className="winner-circle-fallback" viewBox="0 0 240 180"><ellipse cx="118" cy="151" rx="96" ry="14" fill="#dbc18b" opacity=".15"/><path d="m54 66 19-11 48 4 22-17 7-24 12 10 10-8 11 30 18 15-8 17-26-8-9 23-3 41 13 13h-22l-7-50-15 6-9 34 10 10H99l9-49-30-3-9 38 10 14H59l1-54-12-16-11 18-8-2 9-28z" fill="#d6bd8b"/><path d="m97 59 30 3-3 24-30-3z" fill="var(--winner-silk)"/></svg>
      </div>
      <small className="winner-circle-credit">Horse: <a href="https://vinish.dev" target="_blank" rel="noreferrer">vinish.dev</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
    </div>
    <div className="winner-circle-copy">
      <ThemeBadge theme={selectedTheme}/>
      <div className="winner-rosette" aria-hidden="true"><span>{winner+1}</span></div>
      <p className="winner-circle-kicker">First across the wire</p>
      <h2>{horseLabel(winner,name)}</h2>
      {raceName&&<p className="winner-circle-race">{raceName}</p>}
      {owner&&<p className="winner-circle-owner"><span>Winning owner</span><strong>{owner}</strong></p>}
      {children&&<div className="winner-circle-personal">{children}</div>}
    </div>
  </section>;
}
