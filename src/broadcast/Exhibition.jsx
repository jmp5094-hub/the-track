import {useCallback,useMemo,useRef,useState} from 'react';
import {Broadcast} from './Broadcast';
import {WinnerCircle} from './WinnerCircle';
import {buildPlayback} from './playback.mjs';
import {OPENING_SECONDS} from '../../functions/race-timeline.mjs';
import {INTRO_SECONDS} from './intro-plan.mjs';
import {simulateV4,RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';
import {stagedTheme,themeAllows} from '../../functions/race-theme.mjs';
import '../track-theme.css';
import './exhibition.css';

const names=['Railbird','Night Watch','High Note','Bay Runner','Last Call','Homeward'];
const setups=Object.keys(RACE_FORMATS).flatMap(type=>validConditions(type).map(condition=>({type,condition,id:type+':'+condition,label:RACE_FORMATS[type]+' · '+(condition==='sunny'?'Clear':condition==='rain'?'Rain':'Fog')})));
export default function Exhibition(){
  const params=new URLSearchParams(location.search);
  const [setup,setSetup]=useState(()=>setups.find(s=>s.type===params.get('type')&&s.condition===(params.get('condition')||'sunny'))||setups[0]);
  const seed=Number(params.get('seed')||33);
  const requested=params.get('theme'),theme=stagedTheme(requested,setup.type);
  const history=useMemo(()=>({...simulateV4(setup.type,setup.condition,Number.isFinite(seed)?seed:33),openingSeconds:OPENING_SECONDS}),[setup,seed]);
  const race=useMemo(()=>({id:'exhibition-'+setup.id+'-'+seed,name:'The Brass Cup',...setup,theme}),[setup,seed,theme]);
  const playback=useMemo(()=>buildPlayback(history,3500,12,3,{},setup.type,setup.condition),[history,setup]);
  const control=useRef({time:-INTRO_SECONDS,paused:true,speed:1,version:0});
  const [follow,setFollow]=useState(3),[paused,setPaused]=useState(true),[finished,setFinished]=useState(false),[speed,setSpeed]=useState(1);
  const [begun,setBegun]=useState(false);
  const finish=useCallback(()=>{control.current.paused=true;setPaused(true);setFinished(true);},[]);
  const go=(time=-INTRO_SECONDS,play=true)=>{control.current.time=time;control.current.version++;control.current.paused=!play;setBegun(play||time>-INTRO_SECONDS);setPaused(!play);setFinished(false);};
  const toggle=()=>{if(finished){go();return;}setBegun(true);control.current.paused=!control.current.paused;setPaused(control.current.paused);};
  const keyMoment=history.rolls.findIndex(r=>r.events.some(e=>e.kind==='jump'||e.kind==='turn'));
  return <main className="track-exhibition">
    <nav className="exhibition-nav"><a href="?demo=1" aria-label="The Track exhibition"><span className="track-mark" aria-hidden="true"><i/><i/><i/></span> THE TRACK <small>DEMO</small></a><a href="/">Enter The Track</a></nav>
    <div className="exhibition-intro"><p>Pick a runner below. Watch for its number.</p><span>All races roll automatically · no account needed</span></div>
    <div className="exhibition-controls" aria-label="Exhibition playback">
      <select aria-label="Race setup" value={setup.id} onChange={e=>{go(-INTRO_SECONDS,false);setSetup(setups.find(s=>s.id===e.target.value));}}>{setups.map(s=><option key={s.id} value={s.id} disabled={!themeAllows(requested,s.type)}>{s.label}</option>)}</select>
      <button className="exhibition-play" type="button" onClick={toggle}>{finished?'Replay race':paused?(begun?'Resume race':'Watch demo race'):'Pause race'}</button>
      <button type="button" onClick={()=>go(playback.starts[Math.max(0,history.rolls.length-4)]-.05)}>Closing stretch</button>
      {keyMoment>=0&&<button type="button" onClick={()=>go(playback.starts[keyMoment]-.05)}>{setup.type==='hurdle'?'First jump':'First turn'}</button>}
      {history.rolls.some(r=>r.phase==='tiebreak')&&<button type="button" onClick={()=>go(playback.starts[history.rolls.findIndex(r=>r.phase==='tiebreak')-1]+2.45)}>Watch tie & roll-off</button>}
      <button type="button" onClick={()=>go(-INTRO_SECONDS,false)}>Restart</button>
      <button type="button" aria-label="Playback speed" onClick={()=>{const next=speed===1?2:1;control.current.speed=next;setSpeed(next);}}>{speed}×</button>
    </div>
    {finished?<WinnerCircle race={race} announce demo winner={history.winner} name={names[history.winner]} raceName={race.name} theme={theme}/>:<Broadcast key={race.id} race={race} history={history} names={names} replay exhibition controlRef={control} followHorse={follow} onFollow={setFollow}
      onFinish={finish} onReplayWinningRoll={()=>go(playback.winningRollAt-.05)}/>}
  </main>;
}
