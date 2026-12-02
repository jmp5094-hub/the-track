import {useEffect,useRef,useState} from 'react';
import {WinnerCircle} from '../broadcast/WinnerCircle';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import {raceTheme} from '../../functions/race-theme.mjs';
import {winnerRollEntries,WINNER_CIRCLE_HOLD_MS} from './winner-roll.mjs';
import './winner-roll.css';

const amount=value=>Number(value).toLocaleString('en-US',{maximumFractionDigits:2});

function WinnersRoll({race,entries}){
  const viewport=useRef(null),list=useRef(null),restart=useRef(()=>{});
  const pausedRef=useRef(false),finished=useRef(false),position=useRef(0);
  const [paused,setPaused]=useState(false),[done,setDone]=useState(false),[scrolls,setScrolls]=useState(false);
  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  const signature=JSON.stringify(entries);
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)'),change=()=>setReduced(media.matches);
    media.addEventListener('change',change);return()=>media.removeEventListener('change',change);
  },[]);
  useEffect(()=>{
    const box=viewport.current,content=list.current;
    let frame=0,last=performance.now(),hold=2500,max=0,pace=18;
    const updateSize=()=>{
      max=Math.max(0,box.scrollHeight-box.clientHeight);setScrolls(max>1);
      pace=Math.min(32,Math.max(14,(content.firstElementChild?.getBoundingClientRect().height||80)/5));
      position.current=Math.min(position.current,max);box.scrollTop=position.current;
    };
    const start=()=>{
      position.current=0;box.scrollTop=0;hold=2500;finished.current=false;setDone(false);
      pausedRef.current=false;setPaused(false);last=performance.now();
    };
    restart.current=start;start();
    const tick=now=>{
      const delta=Math.min(100,now-last);last=now;
      if(!document.hidden&&!pausedRef.current&&!finished.current&&!reduced&&max>1){
        if(hold>0)hold-=delta;
        else{
          position.current=Math.min(max,position.current+pace*delta/1000);box.scrollTop=position.current;
          if(position.current>=max){finished.current=true;setDone(true);}
        }
      }
      frame=requestAnimationFrame(tick);
    };
    const observer=new ResizeObserver(updateSize);observer.observe(box);observer.observe(content);updateSize();
    if(!reduced)frame=requestAnimationFrame(tick);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();restart.current=()=>{};};
  },[signature,reduced]);
  const pause=()=>{pausedRef.current=true;setPaused(true);};
  const toggle=()=>{position.current=viewport.current.scrollTop;pausedRef.current=!pausedRef.current;setPaused(pausedRef.current);};
  // When resuming after a manual scroll, continue from the current position.
  const scroll=()=>{if(pausedRef.current){position.current=viewport.current.scrollTop;finished.current=false;setDone(false);}};
  return <section className="winner-roll" aria-label="Winning players and payouts" data-race-theme={raceTheme(race.theme)}>
    <header className="winner-roll-heading"><div><p>THE TRACK · WINNER’S CIRCLE</p><h2>{entries.length?'Let’s hear it for the winners.':'What a finish.'}</h2></div><span className="winner-roll-number" style={{'--silk':SILKS[race.winner]}} aria-hidden="true">{race.winner+1}</span></header>
    <p className="winner-roll-horse">{horseLabel(race.winner,race.horses?.[race.winner])}<span> · {race.name}</span></p>
    <div className="winner-roll-window" ref={viewport} tabIndex={scrolls?0:undefined} aria-label="Winning payouts" onWheel={pause} onTouchStart={pause} onKeyDown={e=>{if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key))pause();}} onScroll={scroll}>
      <ol className="winner-roll-list" ref={list}>
        {entries.map(entry=><li className={'winner-roll-player'+(entry.ownerPayout>0?' is-auction-winner':'')} key={entry.name}>
          <span className="winner-roll-mark" aria-hidden="true">{entry.ownerPayout>0?'♛':'★'}</span>
          <div className="winner-roll-identity"><p>{entry.ownerPayout>0?'Winning auction owner':'Winning bettor'}</p><h3>{entry.name}</h3>{entry.ownerPayout>0&&<small>Auction prize {amount(entry.ownerPayout)}{entry.betPayout>0?' · Betting winnings '+amount(entry.betPayout):''}</small>}</div>
          <div className="winner-roll-amount"><strong>{amount(entry.total)}</strong><span>{entry.ownerPayout>0&&entry.betPayout>0?'Total winnings':entry.ownerPayout>0?'Auction prize':'Winnings'}</span></div>
        </li>)}
      </ol>
      {!entries.length&&<div className="winner-roll-empty"><span aria-hidden="true">♧</span><h3>No winning tickets this race.</h3><p>The next race is a fresh start.</p></div>}
    </div>
    <footer className="winner-roll-footer"><span>{entries.length?`${entries.length} winning ${entries.length===1?'player':'players'}${done?' · All winners shown':''}`:'Race complete'}</span>{scrolls&&(reduced?<span>Scroll to see every winner</span>:<button type="button" onClick={()=>{if(done)restart.current();else toggle();}}>{done?'Replay winners':paused?'Resume scroll':'Pause scroll'}</button>)}</footer>
  </section>;
}

export function PrivateFinishShow({race}){
  const [held,setHeld]=useState(false);
  const [announcementDone,setAnnouncementDone]=useState(false);
  const [presentationReady,setPresentationReady]=useState(false);
  useEffect(()=>{
    if(!presentationReady)return;
    let remaining=WINNER_CIRCLE_HOLD_MS,started=0,timer;
    const schedule=()=>{
      clearTimeout(timer);
      if(started)remaining-=performance.now()-started;
      started=0;
      if(!document.hidden){started=performance.now();timer=setTimeout(()=>setHeld(true),Math.max(0,remaining));}
    };
    schedule();document.addEventListener('visibilitychange',schedule);
    return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',schedule);};
  },[presentationReady]);
  const ready=race.isHost===true&&race.finished===true&&race.memberResults!=null;
  if(held&&ready&&announcementDone)return <WinnersRoll race={race} entries={winnerRollEntries(race)}/>;
  return <WinnerCircle race={race} announce={race.isHost===true} onPresentationReady={()=>setPresentationReady(true)} onAnnouncementDone={()=>setAnnouncementDone(true)} winner={race.winner} name={race.horses?.[race.winner]} raceName={race.name} theme={race.theme}
    owner={race.entryMode==='auction'?race.auction?.owners?.[race.winner]?.username:undefined}/>;
}
