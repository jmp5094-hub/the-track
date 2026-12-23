import {horseLabel} from '../data/horse-label.mjs';
import {appearanceKey} from './horse-appearance.mjs';
import {prepareNamedWinners} from './named-winner.mjs';
import {holdFinishFrame,clearFinishHandoff} from './finish-transition';
import {offerConnectedFinish,clearConnectedFinish} from './connected-finish';
import {LivePrivateBets} from '../site/LivePrivateBets';
import tieVoice from './voice-tie.json';
import {startsTieRound,openingSeconds,openingTiming} from '../../functions/race-timeline.mjs';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {buildPlayback,describeRoll,rootingHint,LAND,MOVE,MOVE_END,PIPS,SILKS,HURDLE_SPACE} from './playback.mjs';
import voice from './voice.json';
import extraVoice from './voice-variety.json';
import storyVoice from './voice-story.json';
import insightVoice from './voice-insight.json';
import oddsVoice from './voice-odds.json';
import {withOddsVocabulary,composeRaceCall} from './insight-voice.mjs';
import formatVoice from './voice-format.json';
import {createCommentaryMemory} from './commentary-memory.mjs';
import {playRaceCall,CALL_LATE} from './race-caller.mjs';
import {useRaceOpening} from './useRaceOpening';
import {WinnerRibbon} from './WinnerRibbon';
import {playRaceEffect,stopRaceEffects} from './race-sound';
import {createRaceSoundscape} from './soundscape';
import {loadAnnouncer} from './announcer';
import {RaceIntro} from './RaceIntro';
import {AudioControls,useRaceAudio} from './AudioControls';
import {raceAudio} from './audio-session';
import './broadcast.css';
import './race-layout.css';
import {FullscreenButton} from '../site/PrivateStage';
import {stagedTheme} from '../../functions/race-theme.mjs';
import {ThemeBadge} from '../site/RaceTheme';

const readPreference=(key,fallback)=>{try{return localStorage.getItem(key)||fallback;}catch{return fallback;}};
const savePreference=(key,value)=>{try{localStorage.setItem(key,String(value));}catch{}};
const commentary=withOddsVocabulary({...voice,...extraVoice,...tieVoice,...storyVoice,...formatVoice,...insightVoice},oddsVoice);
let callerStorage;try{callerStorage=window.sessionStorage;}catch{}
const callerMemory=createCommentaryMemory(callerStorage);
const COMPACT_RACE='(orientation: landscape) and (max-height: 600px)';

function DiceTray({frame,roll,magic,follow}){
  return <div className="tv-dice" role="img" aria-label={frame?.rolling?'Dice rolling':roll?'Dice '+roll.dice.join(' and '):'Dice ready'}><span>Roll {Math.max(0,(frame?.index??-1)+1)}</span><div className="tv-dice-tray">{(frame?.dice||[0,0]).map((value,id)=><span key={id} className="tv-die-slot" style={{'--die-tilt':(id%2?-4:4)+'deg','--die-delay':id*.035+'s'}}>{magic&&<small>{id===0?'Horse':'Spaces'}</small>}<Dice follow={magic&&id===1?-1:follow} value={value} rolling={frame?.rolling} revealed={frame?.revealed} weather={!frame?.rolling&&roll?.mudDieIdx===id?'is-mud':!frame?.rolling&&roll?.fogDieIdx===id?'is-fog':null}/></span>)}</div></div>;
}

function Dice({value,rolling,revealed,weather,follow}){
  return <span aria-hidden="true" style={{'--die-silk':SILKS[value-1]||'#f4e3c1'}} className={'tv-die'+(rolling?' is-rolling':'')+(revealed?' is-landed':'')+(value>0&&!rolling&&value===follow+1?' is-hit':'')+(weather?' '+weather:'')}>
    {Array.from({length:9},(_,i)=><i key={i} className={PIPS[value]?.includes(i)?'is-pip':''}/>)}
    {weather&&<small>{weather==='is-mud'?'×':'−'}</small>}
  </span>;
}

export function RaceField({frame,names,follow,onFollow,flat=false,interactive=true}){
  return <div className={'tv-field'+(flat?' is-flat':'')}>
    <div className="tv-field-axis"><span>{interactive?'Follow a runner':'Runners'}</span><span><i>{frame.tiebreak?'Tiebreak start':'Start'}</i><i>{frame.goal} spaces</i><b>{frame.roundTrip?'Home':'Finish'}</b></span><span>To finish</span></div>
    {names.map((name,id)=>{
      if((frame.tiebreak||frame.tiePending)&&!frame.active.includes(id))return null;
      const eligible=frame.active.includes(id),left=Math.max(0,frame.goal-frame.exact[id]);
      const waiting=frame.waiting?.[id],jumping=frame.jumping?.[id]&&!frame.settled,matched=frame.matched?.[id]&&!frame.settled;
      const Row=interactive?'button':'div';
      return <Row type={interactive?'button':undefined} key={id} className={'tv-lane'+(follow===id?' is-followed':'')+(frame.moving[id]?' is-advancing':'')+(matched?' is-matched':'')+(waiting?' is-at-hurdle':'')+(!eligible?' is-out':'')}
        aria-pressed={interactive?follow===id:undefined} aria-label={`${interactive?'Follow ':''}${name}, ${eligible?left+' spaces to finish':'out of tiebreak'}${waiting?', at the hurdle, needs double '+(id+1)+'s':''}${frame.leaders.includes(id)?', leading':''}`}
        onClick={interactive?()=>onFollow(id):undefined}>
        <span className="tv-runner"><b style={{'--silk':SILKS[id]}}>{id+1}</b><span title={name}>{name}</span></span>
        <span className="tv-lane-track" style={{'--spaces':frame.goal+1,'--wire':(frame.goal/(frame.goal+1)*100)+'%'}} aria-hidden="true">{frame.type==='hurdle'&&!frame.tiebreak&&<i className="tv-hurdle-marker" style={{left:((HURDLE_SPACE+.5)/(frame.goal+1)*100)+'%'}}/>}<i className="tv-token" style={{left:((Math.min(frame.goal,frame.progress[id])+.5)/(frame.goal+1)*100)+'%','--silk':SILKS[id]}}>{id+1}</i></span>
        <span className="tv-distance">{!eligible?'Out':frame.done&&frame.winner===id?'Winner':jumping?<><b>Jump</b><small>to 7</small></>:waiting?<><b>{id+1}+{id+1}</b><small>to jump</small></>:left+' left'}</span>
      </Row>;
    })}
  </div>;
}

export function Broadcast({race,history,interval=3500,spaces=12,tieSpaces=3,names:rawNames,clock=Date.now,startTime=0,replay=false,
  speedRef,onFinish=()=>{},effects={},owners,bets={},
  controlRef,followHorse,onFollow,onFrame,onReplayWinningRoll,exhibition=false,silent=false,nightMode=false,silentLabel='Sound on TV',presentation='personal',privateTicket=null,finalOdds=null}){
  const theme=stagedTheme(race.theme,race.type);
  const appearanceSeed=appearanceKey(race);
  const names=rawNames.map((name,id)=>horseLabel(id,name));
  const oddsKey=JSON.stringify(finalOdds||race.finalOdds||[]);
  const playback=useMemo(()=>buildPlayback(history,interval,spaces,tieSpaces,commentary,race.type,race.condition,callerMemory.forRace(race.id),JSON.parse(oddsKey)),[history,interval,spaces,tieSpaces,race.type,race.condition,race.id,oddsKey]);
  const savedKey='track-follow-'+race.id;
  const backed=Object.keys(bets).map(Number).filter(id=>Number(bets[id])>0&&id>=0&&id<6);
  const isPrivate=Boolean(race._privateCode||String(race.id||'').startsWith('private_'));
  const [localFollow,setLocalFollow]=useState(()=>{
    const stored=Number(readPreference(savedKey,String(backed[0]??3)));return stored>=0&&stored<6?stored:3;
  });
  const shared=presentation!=='personal',hostPresentation=presentation==='host';
  useRaceOpening({raceId:race._privateCode||race.id,startTime,clock,opening:openingSeconds(history||race),enabled:!replay&&!silent&&(!shared||hostPresentation)});
  const follow=shared?-1:followHorse??localFollow;
  const choose=id=>{setLocalFollow(id);savePreference(savedKey,id);onFollow?.(id);};
  const [viewMode,setViewMode]=useState(()=>shared?(hostPresentation?'field':'board'):readPreference('track-view',window.matchMedia('(prefers-reduced-motion: reduce)').matches?'board':'field')==='board'?'board':'field');
  const [viewStatus,setViewStatus]=useState('loading');
  const [viewAttempt,setViewAttempt]=useState(0);
  const [compact,setCompact]=useState(()=>window.matchMedia(COMPACT_RACE).matches);
  const [expanded,setExpanded]=useState(!replay&&!shared),[runnersOpen,setRunnersOpen]=useState(false);
  const runnersId=useId();
  const broadcastRef=useRef(null),expandButton=useRef(null),runnersButton=useRef(null),runnersClose=useRef(null);
  // A race entered from a scrolled lobby must expose its controls below the fixed navigation.
  useEffect(()=>{if(!replay)window.scrollTo(0,0);},[race.id,replay]);
  useEffect(()=>{const media=window.matchMedia(COMPACT_RACE),sync=()=>setCompact(media.matches);media.addEventListener('change',sync);return()=>media.removeEventListener('change',sync);},[]);
  useEffect(()=>{if(!compact&&!expanded)setRunnersOpen(false);},[compact,expanded]);
  useEffect(()=>{if(runnersOpen)runnersClose.current?.focus({preventScroll:true});},[runnersOpen]);
  const closeRunners=()=>{setRunnersOpen(false);runnersButton.current?.focus({preventScroll:true});};
  useEffect(()=>{
    if(!expanded)return;
    const overflow=document.body.style.overflow,previousFocus=document.activeElement,hidden=[];
    document.body.style.overflow='hidden';
    // Keep the same canvas and playback mounted. Only the surrounding interface steps aside.
    for(let node=broadcastRef.current;node&&node!==document.body;node=node.parentElement){
      for(const sibling of node.parentElement?.children||[])if(sibling!==node&&!sibling.contains(broadcastRef.current)&&!sibling.classList.contains('track-audio-panel')){
        hidden.push([sibling,sibling.inert]);sibling.inert=true;
      }
    }
    expandButton.current?.focus({preventScroll:true});
    const escape=event=>{if(event.key==='Escape'&&!document.querySelector('.track-audio-panel')){setExpanded(false);setRunnersOpen(false);}};
    document.addEventListener('keydown',escape);
    return()=>{document.body.style.overflow=overflow;hidden.forEach(([node,inert])=>{node.inert=inert;});document.removeEventListener('keydown',escape);if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});};
  },[expanded]);
  const audioState=useRaceAudio(),soundOn=!silent&&audioState.enabled,audioMix=audioState.mix;
  useEffect(()=>{
    if(soundOn&&(!shared||hostPresentation)&&(!replay||exhibition))prepareNamedWinners(race,{demo:exhibition});
  },[race.id,soundOn,shared,hostPresentation,replay,exhibition]);
  const [display,setDisplay]=useState(null);
  const [fullscreen,setFullscreen]=useState(Boolean(document.fullscreenElement));
  const [fullscreenError,setFullscreenError]=useState('');
  useEffect(()=>{const sync=()=>setFullscreen(Boolean(document.fullscreenElement));document.addEventListener('fullscreenchange',sync);return()=>document.removeEventListener('fullscreenchange',sync);},[]);
  async function toggleFullscreen(){
    try{setFullscreenError('');if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{setFullscreenError('Fullscreen is unavailable in this browser. Use its full-screen control.');}
  }
  const container=useRef(null),view=useRef(null),viewPresented=useRef(false),audio=useRef({}),settings=useRef({});
  useEffect(()=>{clearFinishHandoff();clearConnectedFinish();},[appearanceSeed]);
  settings.current={runFor:playback.end-playback.sample(-1).launchAt,names,raceName:race.name,onFinish,soundOn:!shared||hostPresentation?soundOn:false,fieldOverview:hostPresentation||!shared,clock,effects,follow,viewMode,onFrame,audioMix,audioReady:audioState.voiceReady,audioRunning:audioState.running};
  function stopVoice(){const source=audio.current.source;if(source){try{source.stop();}catch{}audio.current.source=null;}}
  function prepareAudio(){
    try{
      const ctx=raceAudio.getContext();if(!ctx)return;
      if(audio.current.context&&audio.current.context!==ctx){stopVoice();audio.current.mix?.dispose();audio.current={};}
      audio.current.context=ctx;
      audio.current.mix??=createRaceSoundscape(ctx,{raceKey:appearanceSeed});
      const session=audio.current;
      session.promise??=Promise.all(['announcer','race-calls-v2','race-story','format-calls','tie-rolloff','race-insight-v1','odds-calls'].map(async file=>{const buffer=await loadAnnouncer(ctx,file);(session.buffers??={})[file]=buffer;})).catch(()=>{session.promise=undefined;});
    }catch{}
  }
  useEffect(()=>{
    if(!soundOn){stopVoice();stopRaceEffects(audio.current.context);audio.current.mix?.stop();return;}
    prepareAudio();
  },[soundOn,audioState.status,audioState.generation]);
  useEffect(()=>()=>{stopVoice();stopRaceEffects(audio.current.context);audio.current.mix?.dispose();audio.current.mix=null;},[]);
  useEffect(()=>{
    if(viewMode==='board'){setViewStatus('board');return;}
    let cancelled=false;viewPresented.current=false;setViewStatus('loading');
    delete container.current.dataset.contextLost;
    import('./track-view').then(({createTrackView})=>createTrackView(container.current,{theme,appearanceSeed,cinematicFinish:presentation!=='guest'&&(!replay||exhibition),names:settings.current.names,raceName:settings.current.raceName,condition:race.condition,runFor:settings.current.runFor})).then(scene=>{
      if(cancelled){scene.dispose();return;}view.current=scene;
    }).catch(()=>{if(!cancelled)setViewStatus('fallback');});
    return()=>{cancelled=true;view.current?.dispose();view.current=null;};
  },[viewMode,theme,appearanceSeed,viewAttempt,presentation,replay,exhibition,race.condition]);

  useEffect(()=>{
    if(!playback)return;
    let timer,lastTimestamp,lastPaint='',lastCue='',lastRoll=-2,lastMove=-2,lastStep=-2,lastLanding=-2,lastCrowd=-2,lastFrameKey='',lastVersion=-1;
    let replayTime=0,finished=false,started=false,bugled=false,atWire=false,slowFrames=0;
    const draw=timestamp=>{
      const s=settings.current,control=controlRef?.current;
      const speed=replay?(control?.speed??speedRef?.current??1):1;
      const version=control?.version??0;
      const changed=version!==lastVersion;
      if(changed){lastVersion=version;finished=false;lastCue='';lastRoll=-2;lastMove=-2;lastStep=-2;lastLanding=-2;lastCrowd=-2;started=false;bugled=false;atWire=false;stopVoice();stopRaceEffects(audio.current.context);audio.current.mix?.stop();}
      const delta=lastTimestamp===undefined||changed?0:(timestamp-lastTimestamp)/1000;
      lastTimestamp=timestamp;
      if(replay){if(control){if(!control.paused)control.time+=delta*speed;replayTime=control.time;}else replayTime+=delta*speed;}
      const elapsed=replay?replayTime:(s.clock()-startTime)/1000;
      const frame={...playback.sample(elapsed),countdown:Math.max(0,Math.ceil(-elapsed)),follow:s.follow,overview:s.fieldOverview,steady:s.viewMode==='steady'};
      const paused=Boolean(control?.paused);
      const ctx=audio.current.context;
      const sound=s.soundOn&&s.audioReady&&s.audioRunning&&!paused&&document.visibilityState!=='hidden'&&raceAudio.ownsContext(ctx)&&ctx?.state==='running';
      const withEffects=sound&&s.audioMix!=='caller';
      audio.current.mix?.sync(frame,{enabled:sound,paused,mix:s.audioMix},speed);
      if(!sound)stopVoice();
      if(!withEffects)stopRaceEffects(ctx);
      const {bugleAt}=openingTiming(frame.opening);
      if(replay&&frame.opening&&!bugled&&elapsed>=bugleAt){
        if(elapsed>=bugleAt+2.6||!s.soundOn||paused||document.visibilityState==='hidden')bugled=true;
        else if(withEffects)bugled=Boolean(audio.current.mix?.effect('bugle',{speed,offset:Math.max(0,elapsed-bugleAt)}));
      }
      if((replay||!frame.opening)&&frame.launched&&!started){started=true;if(withEffects&&elapsed<frame.launchAt+.25){if(!frame.opening||!audio.current.mix?.effect('starter',{speed}))playRaceEffect(ctx,'gate');}}
      if(frame.index>=0&&frame.index!==lastRoll){lastRoll=frame.index;if(withEffects&&frame.into<.2&&!audio.current.mix?.effect('rattle',{speed}))playRaceEffect(ctx,'rattle');}
      if(frame.revealed&&frame.index!==lastMove){lastMove=frame.index;if(withEffects&&frame.into<LAND+.18&&!audio.current.mix?.effect('land',{speed}))playRaceEffect(ctx,'land');}
      const step=frame.into>=MOVE&&frame.into<MOVE_END?frame.index:-1;
      if(step>=0&&step!==lastStep&&frame.moving.some(Boolean)){
        lastStep=step;
        if(withEffects&&frame.into<MOVE+.2){
          const moving=frame.active.filter(id=>frame.moving[id]&&!frame.jumping[id]);
          if(moving.length)audio.current.mix?.effect('hooves',{duration:MOVE_END-frame.into,speed,pan:moving.length===1?(moving[0]-2.5)*.13:0});
          if(frame.jumping.some(Boolean))playRaceEffect(ctx,'takeoff');
        }
      }
      const landedJump=frame.jumping.some(Boolean)&&frame.settled;
      if(landedJump&&frame.index!==lastLanding){lastLanding=frame.index;if(withEffects&&frame.into<MOVE_END+.18)playRaceEffect(ctx,'touchdown');}
      if(frame.done&&!atWire){atWire=true;if(presentation!=='guest'&&(!replay||exhibition)){import('./winner-view').catch(()=>{});import('./connected-winner-view').catch(()=>{});}if(withEffects&&elapsed<playback.end+.25){audio.current.mix?.effect('roar',{speed});audio.current.mix?.effect('victory',{level:.8,speed});}}
      if(frame.reaction&&frame.settled&&frame.index!==lastCrowd){lastCrowd=frame.index;if(withEffects&&!frame.done&&frame.into<MOVE_END+.16)audio.current.mix?.effect(frame.reaction==='tie'?'cheer':frame.reaction,{level:frame.reaction==='ooh'?.8:.7,speed});}
      const cue=frame.cue,cueTag=cue?cue.key+'@'+cue.time:'';
      if(cue&&cueTag!==lastCue&&(cue.kind!=='open'||replay||!frame.opening)){
        const offset=frame.time-cue.time;
        if(offset>CALL_LATE)lastCue=cueTag;
        let buffer=audio.current.buffers?.[cue.file||'announcer'];
        if(cue.parts&&sound){
          const cache=audio.current.composed??=new Map();
          const key=cue.parts.map(p=>`${p.file}:${p.offset}:${p.duration}`).join('|');
          buffer=cache.get(key);
          if(!buffer){buffer=composeRaceCall(ctx,audio.current.buffers||{},cue);if(buffer)cache.set(key,buffer);}
        }
        const spoken=!buffer&&cue.fallback?cue.fallback:cue;
        if(spoken!==cue)buffer=audio.current.buffers?.[spoken.file||'announcer'];
        if(sound&&offset<=CALL_LATE&&buffer){
          const source=playRaceCall(raceAudio,buffer,spoken,frame.time,speed);
          if(source){audio.current.source=source;lastCue=cueTag;callerMemory.heard(cue.key);}
        }
      }
      const faceTick=frame.rolling?Math.floor(frame.into*15):-1;
      const dice=frame.rolling?Array.from({length:race.type==='triple_dice'?3:2},(_,i)=>(faceTick*(3+i*2)+frame.index+i*2)%6+1):frame.roll?.dice||frame.lastRoll?.dice||[0,0];
      const contextLost=container.current?.dataset.contextLost==='true';
      const ui=[frame.countdown,frame.index,faceTick,frame.revealed,frame.exact.join(','),frame.progress.map(p=>p.toFixed(1)).join(','),frame.tiePending,frame.rollOffIn,frame.done,frame.shot,cueTag,frame.follow,contextLost,paused].join('|');
      if(ui!==lastPaint){lastPaint=ui;setDisplay({...frame,dice,contextLost,paused});}
      try{if(view.current){const painted=view.current.draw(frame,history.rolls);if(painted!==false&&!viewPresented.current){viewPresented.current=true;setViewStatus('ready');}}}catch{setViewStatus('fallback');view.current?.dispose();view.current=null;}
      if(document.visibilityState==='visible'&&delta>.085&&delta<.5&&view.current)slowFrames++;else slowFrames=Math.max(0,slowFrames-1);
      // Casting and busy PCs can miss frames without losing their 3D renderer.
      // Reduce resolution in place; never replace the host's race with the board.
      if(slowFrames>40){view.current?.reduceQuality();slowFrames=0;}
      const key=frame.index+':'+frame.settled+':'+frame.done+':'+version;
      if(key!==lastFrameKey){lastFrameKey=key;s.onFrame?.(frame);}
      if(elapsed>=playback.end+playback.endHold&&!finished){
        finished=true;
        if(presentation!=='guest'&&(!replay||exhibition))audio.current.mix?.finish();
        if(view.current&&presentation!=='guest'&&(!replay||exhibition)){
          holdFinishFrame(appearanceSeed,container.current?.closest('.private-stage')||container.current?.closest('.track-exhibition')||broadcastRef.current);
          offerConnectedFinish(appearanceSeed,view.current.retainVictory());
        }
        s.onFinish(frame.winner);
      }
      timer=requestAnimationFrame(draw);
    };
    timer=requestAnimationFrame(draw);return()=>cancelAnimationFrame(timer);
  },[playback,history,replay,controlRef,speedRef,startTime,race.type,presentation,appearanceSeed,exhibition]);

  const frame=display||playback?.sample(controlRef?.current?.time||0);
  const activeNumbers=frame?.active.join(',');
  useEffect(()=>{
    if(!shared&&frame&&(frame.tiePending||frame.tiebreak)&&!frame.active.includes(follow))choose(frame.active[0]);
  },[activeNumbers,follow,frame?.tiePending,frame?.tiebreak]);
  const roll=frame?.roll||frame?.lastRoll;
  const rollIndex=frame?.roll?frame.index:frame?.lastIndex;
  const previousRoll=rollIndex>0&&history?.rolls[rollIndex-1]?.phase===roll?.phase&&!startsTieRound(history.rolls,rollIndex)?history.rolls[rollIndex-1]:null;
  const previous=previousRoll?.positions||[0,0,0,0,0,0];
  const summary=frame?.tiePending?`${frame.tieSpaces} spaces. Only tied horses remain; each matching die moves its numbered horse one space.`:describeRoll(roll,previous,race.type,previousRoll?.legDone);
  const magic=race.type==='magic_dice'&&!frame?.tiebreak;
  const leaders=frame?.leaders||[];
  const leadLabel=frame?.index<0?'All six at the gate':leaders.length===6?'All six tied':leaders.map(id=>'#'+(id+1)).join(' + ');
  const followLeft=frame?frame.goal-frame.exact[follow]:spaces;
  const leaderLeft=frame?frame.goal-Math.max(...frame.active.map(id=>frame.exact[id])):spaces;
  const flat=viewMode==='board'||viewStatus==='fallback'||frame?.contextLost;
  const loading=!flat&&viewStatus!=='ready';
  const recovery=viewMode!=='board'&&flat&&<div className="tv-view-recovery" role="status"><span>3D view interrupted. The race is still live.</span><button type="button" onClick={()=>{setViewStatus('loading');setViewAttempt(attempt=>attempt+1);}}>Restore 3D</button></div>;
  const loadingView=loading&&<div className="tv-track-loading" role="status"><span>At The Track</span><strong>{frame?.index>=0?'Joining the race…':'Horses at the gate'}</strong><div aria-hidden="true">{SILKS.map((color,id)=><b key={id} style={{'--silk':color}}>{id+1}</b>)}</div></div>;
  const stageLayout=true;
  const openingText=frame?.index<0&&!frame?.countdown?(frame.launched?"And they're off!":'At the gate. Ready for the start.'):null;
  if(shared)return <section className={'cast-race'+(hostPresentation?' is-host-race':' is-board-race')+(hostPresentation&&flat?' is-board-fallback':'')} aria-label={hostPresentation?'Whole-field race broadcast':'Numbered race board'} data-race-theme={theme} data-roll={frame?.index} data-phase={frame?.tiePending?'tie-announcement':frame?.tiebreak?'roll-off':'race'}>
    <header className="cast-heading"><div><p>{replay?'Finish replay':frame?.tiebreak?frame.tieSpaces+'-space roll-off · Matching numbers only':(frame?.formatLabel||race.type)+' · '+(race.condition==='rain'?'Rain':race.condition==='fog'?'Fog':'Clear')}</p><h1>{race.name}</h1><ThemeBadge theme={theme}/></div><div className="cast-tools">{hostPresentation?<><AudioControls compact/><FullscreenButton/></>:<span>Live with the host</span>}</div></header>
    <div className="cast-race-body"><div className="cast-course">
      {hostPresentation&&<div ref={container} className="tv-viewport" aria-hidden="true"/>}
      {hostPresentation&&loadingView}
      {frame&&flat&&<div className="cast-board"><RaceField {...{frame,names}} follow={-1} flat interactive={false}/></div>}
      {hostPresentation&&recovery}
      {frame?.tiePending&&<div className="cast-tie" role="status"><strong>We have a tie!</strong><span>{frame.tieActive.map(i=>names[i]).join(' + ')}</span><span>{frame.tieSpaces}-space roll-off · Only matching numbers move</span><b>Starts in {frame.rollOffIn}s</b></div>}
      {frame?.done&&hostPresentation&&<WinnerRibbon winner={frame.winner} name={names[frame.winner]} dice={frame.roll.dice} historical={frame.historicalResult}/>}
    </div><aside className="cast-roll"><DiceTray {...{frame,roll,magic}} follow={-1}/><div className="cast-call"><strong>{frame?.cue?.text||(frame?.tiePending?'We have a tie!':frame?.rolling?'Here come the dice…':frame?.done?names[frame.winner]+' wins.':'The field is ready.')}</strong><p>{summary}</p></div></aside></div>
    <footer className="cast-race-footer"><span>{frame?.done?'Winner':leaders.length>1?'Leaders':'Leader'} <strong>{frame?.done?names[frame.winner]:leadLabel}</strong></span>{hostPresentation&&<><p className="cast-race-caption" title={summary}>{frame?.cue?.text||openingText||summary}</p><small>Horses: <a href="https://vinish.dev/free-3d-models/horses">vinish.dev</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small></>}</footer>
    {!hostPresentation&&privateTicket&&<LivePrivateBets ticket={privateTicket} names={names}/>}
  </section>;
  return <section ref={broadcastRef} className={'track-broadcast is-race-stage'+(replay?' is-replay':'')+(exhibition?' is-exhibition':'')+(frame?.paused?' is-paused':'')+(flat?' is-board':'')+(compact?' is-compact-race':'')+(expanded?' is-expanded':'')+(runnersOpen?' has-runners-open':'')} aria-label="Race broadcast" data-race-theme={theme} data-roll={frame?.index} data-phase={frame?.tiePending?'tie-announcement':frame?.tiebreak?'roll-off':frame?.index<0?'opening':'race'}>
    <header className="tv-heading"><div><p>{isPrivate?(nightMode?'Private Race Night':'Private play money · bank not used'):exhibition?'Exhibition replay':replay?'Replay':'Live at The Track'} · {frame?.tiebreak?`${frame.tieSpaces}-space roll-off · Matching numbers only`:<>{frame?.formatLabel||race.type} · {race.condition==='rain'?'Rain':race.condition==='fog'?'Fog':'Clear'}</>}</p><h1>{race.name}</h1><ThemeBadge theme={theme}/></div>
      <div className="tv-tools"><select aria-label="Race view" value={viewMode} onChange={e=>{setViewMode(e.target.value);savePreference('track-view',e.target.value);}}><option value="field">Whole field 3D</option><option value="board">Board view</option></select>
        {silent?<span className="night-audio-routing">{silentLabel}</span>:<AudioControls compact={stageLayout}/>}
        {stageLayout&&!flat&&<button ref={runnersButton} className="tv-runners-toggle" type="button" aria-expanded={runnersOpen} aria-controls={runnersId} onClick={()=>setRunnersOpen(open=>!open)}>Runners</button>}
        <button ref={expandButton} className="tv-expand" type="button" aria-pressed={expanded} onClick={()=>{setExpanded(open=>!open);setRunnersOpen(false);}}>{expanded?'Exit expanded race':'Expand race'}</button>
        {!stageLayout&&document.fullscreenEnabled&&<button className="tv-fullscreen" type="button" onClick={toggleFullscreen}>{fullscreen?'Exit fullscreen':'Fullscreen'}</button>}</div>
    </header>
    <div className="tv-race-layout">
    <div className="tv-situation">
    <div className="tv-focus" aria-live="polite"><div><span>Following</span><strong><b style={{'--silk':SILKS[follow]}}>{follow+1}</b>{names[follow]}</strong><em>{frame?.done&&frame.winner===follow?'Winner':followLeft+' '+(followLeft===1?'space':'spaces')+' to finish'}</em></div>
      <div><span>{leaders.length>1?'Tied leaders':'Leader'}</span><strong>{leadLabel}</strong><em>{frame?.done?(frame.historicalResult?'Official result':'Across the wire'):leaderLeft+' '+(leaderLeft===1?'space':'spaces')+' to finish'}</em></div></div>
    <p className="tv-stakes" aria-live="polite">{rootingHint(frame,follow,race.condition||'sunny')}</p>
    </div>
    <div className="tv-video">
      {exhibition&&<RaceIntro raceId={race.id} condition={race.condition} controlRef={controlRef} showCountdown/>}
      <div ref={container} className="tv-viewport" aria-hidden="true"/>
      {loadingView}
      {stageLayout&&<div className="tv-overlay-dice"><DiceTray {...{frame,roll,magic,follow}}/></div>}
      {frame&&flat&&<div className="tv-board-scene"><span>{viewStatus==='loading'&&viewMode!=='board'?'Preparing trackside view':'The course'} · {frame.goal} fixed spaces</span><RaceField {...{frame,names,follow}} onFollow={choose} flat/></div>}
      {recovery}
      {!flat&&<div className="tv-shot-label">{frame?.tiebreak?`${frame.tieSpaces}-space tiebreak`:frame?.shot==='wire'?'At the wire':frame?.shot==='contest'?'The lead changes':frame?.shot==='gate'?'At the gate':'Trackside'}</div>}
      {frame?.tiePending&&<div className="tv-announcement" role="status">We have a tie!<b>{frame.tieActive.map(i=>names[i]).join(' + ')}</b><span>{frame.tieSpaces}-space roll-off · Only matching numbers move</span><span>Dice resume in {frame.rollOffIn}s</span></div>}
      {(!flat||stageLayout)&&frame?.done&&<WinnerRibbon winner={frame.winner} name={names[frame.winner]} dice={frame.roll.dice} historical={frame.historicalResult} onReplay={onReplayWinningRoll}/>}
      {stageLayout&&<div className="tv-compact-status"><span>{frame?.done?'Winner':leaders.length>1?'Leaders':'Leader'} <strong>{frame?.done?'#'+(frame.winner+1):leadLabel}</strong></span><p className="tv-stage-caption" title={summary}>{frame?.cue?.text||openingText||summary}</p>{backed.length>0&&<p className="tv-stage-ticket">Your horses: {backed.map(id=>'#'+(id+1)).join(' · ')}</p>}<small>Horses: <a href="https://vinish.dev/free-3d-models/horses">vinish.dev</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small></div>}
    </div>
    <div id={runnersId} className="tv-sidebar" onKeyDown={event=>{if(event.key==='Escape'&&runnersOpen){event.stopPropagation();closeRunners();}}}>
    {stageLayout&&<div className="tv-runners-heading"><strong>Follow a runner</strong><button ref={runnersClose} type="button" onClick={closeRunners} aria-label="Close runners">✕</button></div>}
    <div className="tv-roll-panel"><DiceTray {...{frame,roll,magic,follow}}/>
      <div className="tv-roll-copy" aria-live="polite"><p className="tv-call">{frame?.cue?.text||(frame?.tiePending?'We have a tie! A separate roll-off.':frame?.rolling?'Here come the dice…':!history?'Loading the race…':frame?.done?names[frame.winner]+' wins.':roll?'The dice have landed.':'Pick your horse. Watch for its number.')}</p><p className="tv-effect">{frame?.rolling&&roll?'Last roll: ':''}{summary}</p></div></div>
    {frame&&!flat&&<RaceField {...{frame,names,follow}} onFollow={id=>{choose(id);if(stageLayout)closeRunners();}}/>}
    {flat&&!stageLayout&&frame?.done&&<WinnerRibbon winner={frame.winner} name={names[frame.winner]} dice={frame.roll.dice} historical={frame.historicalResult} onReplay={onReplayWinningRoll}/>}
    {frame?.historicalResult&&<p className="tv-history-note">Archived race: positions are shown as recorded. The official result is unchanged.</p>}
    <div className="tv-ticket">{exhibition?'Exhibition · no wagers or payouts':backed.length?<>Your ticket: {backed.map(id=>'#'+(id+1)+' '+(isPrivate?'':'$')+Number(bets[id]).toFixed(2)+(isPrivate?' credits':'')).join(' · ')}</>:'Following only · no ticket placed'}{owners?.[follow]?.username?' · Owner: '+owners[follow].username:''}</div>
    </div>
    </div>
    <p className="tv-credit">{fullscreenError||<>David Wolfe on commentary · Horses by <a href="https://vinish.dev/free-3d-models/horses">vinish.dev</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></>}</p>
  </section>;
}
