import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {onAuthStateChanged,signInAnonymously} from 'firebase/auth';
import {RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';
import {simulateRaceWithHistory} from '../../functions/race-engine.mjs';
import {privateStartAt} from '../../functions/race-timing.mjs';
import {raceTimeline} from '../../functions/race-timeline.mjs';
import {privateRaceNow} from '../data/private-clock.mjs';
import {horseLabel} from '../data/horse-label.mjs';
import {Broadcast} from '../broadcast/Broadcast';
import {RaceIntro} from '../broadcast/RaceIntro';
import {AudioControls} from '../broadcast/AudioControls';
import {PrivateAuction} from './PrivateAuction';
import {PrivateBetting,PrivateCelebration} from './PrivateBetting';
import {PrivateHostOdds} from './PrivateHostOdds';
import {PrivateStage,PrivateGate,PrivateDialog} from './PrivateStage';
import {raceAudio} from '../broadcast/audio-session';
import './race-night.css';

export function raceNightUrl(code,qa=false,token='',display=false){const url=new URL(location.origin);url.searchParams.set('night',code);if(qa)url.searchParams.set('qa','1');if(display)url.searchParams.set('screen','tv');if(token)url.hash=new URLSearchParams({[display?'display':'invite']:token}).toString();return url.href;}
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
const number=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
function QR({url}){
  const [src,setSrc]=useState('');useEffect(()=>{let active=true;setSrc('');import('qrcode').then(module=>(module.default||module).toDataURL(url,{width:320,margin:3,errorCorrectionLevel:'M'})).then(value=>{if(active)setSrc(value);}).catch(()=>{});return()=>{active=false;};},[url]);
  return src?<img className="night-qr" src={src} alt="Scan to join this Race Night"/>:<p>Use the invite link to join.</p>;
}
function RaceSetup({number:roundNumber=1,onSubmit,creating=false,pending,makeHorses}){
  const [name,setName]=useState(creating?'Family Race Night':'Race '+roundNumber),[type,setType]=useState('standard'),[condition,setCondition]=useState('sunny'),[entryMode,setEntryMode]=useState('bets');
  return <form className="night-setup" onSubmit={e=>{e.preventDefault();onSubmit({name,race:{name:creating?'Race 1':name,raceType:type,condition:type==='magic_dice'?'sunny':condition,entryMode,horses:makeHorses(name+Date.now())}});}}><h2>{creating?'Host a Race Night':'Set up race '+roundNumber}</h2><label>{creating?'Race Night name':'Race name'}<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>Entry style<select aria-label="Entry style" value={entryMode} onChange={e=>setEntryMode(e.target.value)}><option value="bets">Regular betting</option><option value="auction">Horse auction + betting</option></select></label><label>Race type<select aria-label="Race type" value={type} onChange={e=>{setType(e.target.value);setCondition('sunny');}}>{Object.entries(RACE_FORMATS).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><label>Conditions<select aria-label="Conditions" value={condition} onChange={e=>setCondition(e.target.value)}>{validConditions(type).map(id=><option key={id} value={id}>{id==='sunny'?'Clear':id==='rain'?'Rain':'Fog'}</option>)}</select></label><button className="track-primary" disabled={pending}>{pending?'Opening…':creating?'Create Race Night':'Open next race'}</button><p>Everyone stays in the room. Each race starts with fresh bets.</p></form>;
}
export function RaceNightLauncher({api,qa}){
  const [nights,setNights]=useState([]);useEffect(()=>{let active=true;api.readRaceNight(undefined,'list').then(data=>{if(active)setNights(data.nights);}).catch(()=>{});return()=>{active=false;};},[api]);
  return <section className="night-launcher"><div><p className="track-kicker">One room. The whole evening.</p><h3>Race Night</h3><p>Join once, race together, and put the action on TV.</p></div><a className="track-primary" href={raceNightUrl('new',qa)}>Create Race Night</a>{nights.length>0&&<details><summary>Your Race Nights</summary>{nights.map(n=><a key={n.code} href={raceNightUrl(n.code,qa)}>{n.name} · {n.closed?'Tickets':'Race '+n.roundNumber} →</a>)}</details>}</section>;
}
function NightTickets({api,code,refresh,onError}){
  const [rounds,setRounds]=useState([]),[before,setBefore]=useState(null),[busy,setBusy]=useState(false);const working=useRef(false);
  const load=async append=>{try{const data=await api.readRaceNight(code,'tickets',undefined,append?before:undefined);setRounds(old=>append?[...old,...data.tickets]:data.tickets);setBefore(data.nextBefore);}catch(e){onError(e.message);}};
  useEffect(()=>{load(false);},[code,refresh]);
  const redeem=async(race,name)=>{if(working.current||!window.confirm(`Mark ${name}'s ticket for ${race.name} as redeemed?\n\nConfirm after the prize is collected. This cannot be undone.`))return;working.current=true;setBusy(true);try{await api.raceNightAction(code,'redeem',{roundNumber:race.roundNumber,data:{memberName:name}});await load(false);}catch(e){onError(e.message);}finally{working.current=false;setBusy(false);}};
  return <section className="night-tickets" aria-label="Race Night prize tickets"><h2>Prize tickets</h2>{rounds.flatMap(race=>Object.entries(race.memberResults||{}).filter(([,r])=>r.payout>0).map(([name,result])=>{const receipt=race.redemptions?.[name];return <article className={'night-prize'+(receipt?' is-redeemed':'')} key={race.code+name} aria-label={`${receipt?'Redeemed ticket':'Prize ticket'} for ${name}, race ${race.roundNumber}`}><p className="track-kicker">Race {race.roundNumber} · {race.name}</p><strong>{name}</strong><p>{horseLabel(race.winner,race.horses?.[race.winner])}</p>{receipt?<p>✓ Redeemed · {new Date(receipt.redeemedAt).toLocaleString()}</p>:<><b className="night-prize-amount">{number(result.payout)}</b><p>Show this winning ticket to the host to collect your prize.</p><button className="track-primary" disabled={busy} onClick={()=>redeem(race,name)}>Mark redeemed</button></>}</article>;}))}{!rounds.some(r=>Object.values(r.memberResults||{}).some(p=>p.payout>0))&&<p>No winning tickets on this page yet.</p>}{before&&<button className="track-secondary" onClick={()=>load(true)}>Earlier races</button>}</section>;
}
function NightRace({race,night,display=false,host=false,api,onSettled,onError}){
  const [stage,setStage]=useState('live'),control=useRef({time:0,paused:false,speed:1,version:0}),settling=useRef(false);
  const history=useMemo(()=>Number.isFinite(race.seed)?simulateRaceWithHistory(race.raceType,race.condition,race.seed,race.engineVersion):null,[race.seed,race.raceType,race.condition,race.engineVersion]);
  const synthetic=useMemo(()=>({id:'private_'+race.code,_privateCode:race.code,name:race.name,type:race.raceType,condition:race.condition}),[race.code,race.name,race.raceType,race.condition]);
  const completed=useCallback(async()=>{
    if(host){if(stage==='live'){control.current={time:raceTimeline(history).winningRollAt/1000-.15,paused:false,speed:1,version:1};setStage('replay');}else setStage('result');return;}
    setStage('result');if(display||race.finished||race.spectating||settling.current)return;settling.current=true;
    try{const data=await api.raceNightAction(night.code,'settle',{roundNumber:race.roundNumber});onSettled(data);}catch(e){onError(e.message);}finally{settling.current=false;}
  },[host,display,stage,history,api,night.code,race.roundNumber,race.finished,race.spectating,onSettled,onError]);
  const late=history&&privateRaceNow()>privateStartAt(race)+raceTimeline(history).duration+25000;
  if(stage==='result'||late||(!host&&race.finished))return <PrivateCelebration display={host||display} race={{...race,winner:race.winner??history?.winner}} result={host||display?undefined:race.memberResults?.[race.viewerName]}/>;
  if(!history)return <PrivateGate race={race} host={host}/>;
  return <Broadcast key={race.code+stage} race={synthetic} history={history} names={race.horses} clock={privateRaceNow} startTime={privateStartAt(race)} replay={stage==='replay'} controlRef={stage==='replay'?control:undefined} onFinish={completed} silent={!host} presentation={host?'host':'guest'} privateTicket={host||display?null:{bets:race.members?.[race.viewerName]?.bets||{},ownedHorseId:race.auction?.ownHorseId}} nightMode/>;
}
function HostNightRoom({race,night,api,accept,onError,error,pending,act,makeHorses,qa,refresh}){
  const [panel,setPanel]=useState(null),[tab,setTab]=useState('players'),[notice,setNotice]=useState('');
  useEffect(()=>{raceAudio.load('odds-calls').catch(()=>{});},[]);
  useEffect(()=>{setPanel(null);setNotice('');},[race?.code,race?.started,night.closed]);
  const invite=raceNightUrl(night.code,qa,night.inviteToken),member=race?.members?.[race.viewerName];
  const action=(name,payload)=>act(name,payload).catch(()=>{});
  const copy=async()=>{try{await navigator.clipboard.writeText(invite);setNotice('Invite copied.');}catch{setNotice('Select the link to copy it.');}};
  const share=async()=>{if(navigator.share){try{await navigator.share({title:night.name,text:'Join our Race Night. Enter your name once and stay for every race.',url:invite});return;}catch(e){if(e.name==='AbortError')return;}}await copy();};
  return <PrivateStage host><main className="cast-stage-content">
    {race?.started?<NightRace key={race.code} {...{race,night,api}} host onSettled={accept} onError={onError}/>:night.closed?<section className="cast-intro"><h1>Thanks for a great Race Night.</h1><p>Prize tickets are available in Manage.</p></section>:race?.entryMode==='auction'?<><header className="cast-heading"><div><p>Race {night.roundNumber} · Horse auction</p><h1>{race.name}</h1></div><AudioControls/></header><div className="cast-auction"><PrivateAuction race={race} displayOnly/></div></>:<PrivateGate race={race} host/>}
  </main>{(!race?.started||race.finished||error)&&<footer className="cast-host-bar" aria-label="Host controls"><span className={error?'cast-error':''}>{error||('Race '+night.roundNumber+' · '+Object.keys(race?.members||{}).length+' players')}</span><button onClick={()=>setPanel('invite')}>Invite</button><button onClick={()=>setPanel('manage')}>Manage</button>
    {!race?.started&&!night.closed&&(race?.entryMode==='auction'&&race.auction?.phase==='waiting'?<button className="cast-start" disabled={pending} onClick={()=>action('openAuction')}>Open auction</button>:<button className="cast-start" disabled={pending||(race?.entryMode==='auction'&&race.auction?.phase!=='complete')} onClick={()=>{raceAudio.resume();action('start');}}>Start race · 20s</button>)}
    {race?.finished&&!night.closed&&<button className="cast-start" onClick={()=>setPanel('next')}>Next race</button>}
    {night.closed&&<a href={qa?'/?qa=1':'/'}>Back to lobby</a>}
  </footer>}
  {panel==='invite'&&<PrivateDialog title="Invite players" onClose={()=>setPanel(null)}><div className="night-share-grid"><div><QR url={invite}/></div><div><p>Mirror this host screen to your TV. Everyone else joins this link and gets a numbered race board.</p><button className="track-primary" onClick={share}>Share invite</button><input aria-label="Race Night invite link" readOnly value={invite} onFocus={e=>e.target.select()}/><button className="track-secondary" onClick={copy}>Copy invite</button>{notice&&<p role="status">{notice}</p>}</div></div></PrivateDialog>}
  {panel==='next'&&<PrivateDialog title="Next race" onClose={()=>setPanel(null)}><RaceSetup number={night.roundNumber+1} pending={pending} makeHorses={makeHorses} onSubmit={payload=>action('next',{...payload,expectedRound:night.roundNumber})}/></PrivateDialog>}
  {panel==='manage'&&<PrivateDialog title="Private host controls" onClose={()=>setPanel(null)}><nav className="cast-private-tabs"><button className="cast-button" onClick={()=>setTab('players')}>Players</button><button className="cast-button" onClick={()=>setTab('bets')}>My bets</button><button className="cast-button" onClick={()=>setTab('tickets')}>Prize tickets</button></nav>
    {tab==='players'&&<><p>{night.name} · Room {night.code}</p><details className="night-player-bets"><summary>Players & private bets</summary>{Object.entries(race.members||{}).map(([name,m])=><p key={name}><strong>{name}</strong> · {m.confirmed?Object.entries(m.bets||{}).filter(([,v])=>v>0).map(([id,value])=>horseLabel(id,race.horses?.[id])+' — '+number(value)).join(' · '):'No confirmed bets'}</p>)}</details>{race.entryMode==='auction'&&!race.started&&<PrivateAuction race={race} onAction={(name,payload)=>act(name,{data:payload})}/>} {!night.closed&&(!race.started||race.finished)&&<button className="cast-button" disabled={pending} onClick={()=>{if(window.confirm('End this Race Night? Everyone can still access their tickets.'))action('end');}}>End Race Night</button>}</>}
    {tab==='players'&&<PrivateHostOdds key={race.code} race={race}/>}
    {tab==='players'&&night.roundNumber===1&&!race.started&&!race.finished&&<button className="cast-button private-delete-button" disabled={pending} onClick={()=>{if(window.confirm(`Delete "${night.name}"?\n\nThis removes the unused Race Night for everyone and cancels pending bets and auction bids. Its invite will stop working. This cannot be reopened.`))action('delete');}}>Delete unused Race Night</button>}
    {tab==='bets'&&<PrivateBetting key={race.code} race={race} member={member} onConfirm={bets=>act('confirm',{data:bets})}/>}
    {tab==='tickets'&&<NightTickets api={api} code={night.code} refresh={refresh} onError={onError}/>}
  </PrivateDialog>}
  </PrivateStage>;
}
export default function RaceNight({api,auth,getProfile,AuthScreen,makeHorses,qa,code,display=false,token=''}){
  const [identity,setIdentity]=useState(null),[ready,setReady]=useState(display),[data,setData]=useState(null),[error,setError]=useState(''),[name,setName]=useState(''),[pending,setPending]=useState(false),[refresh,setRefresh]=useState(0),[showAuth,setShowAuth]=useState(false),[tickets,setTickets]=useState(false),[notice,setNotice]=useState('');
  const working=useRef(false),lastRound=useRef(null),settlement=useRef(null),removed=useRef(false);
  const [now,setNow]=useState(privateRaceNow);useEffect(()=>{const timer=setInterval(()=>setNow(privateRaceNow()),250);return()=>clearInterval(timer);},[]);
  useEffect(()=>{if(display)return;return onAuthStateChanged(auth,async user=>{setReady(false);setData(null);if(!user){setIdentity(null);setReady(true);return;}try{const profile=user.isAnonymous?{}:await getProfile(user.uid);if(auth.currentUser?.uid===user.uid)setIdentity({uid:user.uid,isGuest:user.isAnonymous,...profile});}catch(e){setError(e.message);}finally{if(auth.currentUser?.uid===user.uid)setReady(true);}});},[auth,display,getProfile]);
  const accept=useCallback(value=>{if(value.deleted){removed.current=true;setData(value);setError('');return;}if(removed.current)return;if(value.night&&lastRound.current!==null&&value.night.roundNumber<lastRound.current)return;setData(value);setError('');if(value.night&&value.night.roundNumber!==lastRound.current){if(lastRound.current!==null){setTickets(false);setNotice('The next race is open. Choose your numbers.');window.scrollTo(0,0);}lastRound.current=value.night.roundNumber;}},[]);
  useEffect(()=>{
    if(code==='new'||!ready)return;let active=true,timer,busy=false;
    const load=async()=>{if(!active||busy)return;busy=true;clearTimeout(timer);try{let value=await api.readRaceNight(code,display?'display':'preview',token);if(!active)return;
      if(!display&&identity&&!identity.isGuest&&!value.night&&value.preview?.canJoin)value=await api.raceNightAction(code,'join',{token});if(active)accept(value);
    }catch(e){if(active){if(e.code==='functions/not-found'){if(!removed.current)setData({unavailable:true});removed.current=true;setError('');}else{setError(e.message);if(display&&e.code==='functions/permission-denied')setData(null);}}}finally{busy=false;if(active&&!removed.current)timer=setTimeout(load,2000);}};
    const resume=()=>{if(document.visibilityState==='visible')load();};load();window.addEventListener('pageshow',resume);document.addEventListener('visibilitychange',resume);return()=>{active=false;clearTimeout(timer);window.removeEventListener('pageshow',resume);document.removeEventListener('visibilitychange',resume);};
  },[api,code,display,token,ready,identity?.uid,identity?.isGuest,refresh,accept]);
  const night=data?.night,race=data?.race,isHost=night?.isHost===true,member=race?.members?.[race.viewerName],silent=!isHost;
  const act=async(action,payload={})=>{if(working.current)return;working.current=true;setPending(true);setError('');try{const result=await api.raceNightAction(code,action,{roundNumber:race?.roundNumber,...payload});accept(result);return result;}catch(e){setError(e.message);throw e;}finally{working.current=false;setPending(false);}};
  useEffect(()=>{
    if(display||!race?.started||race.finished||race.spectating||!Number.isFinite(race.seed))return;
    const history=simulateRaceWithHistory(race.raceType,race.condition,race.seed,race.engineVersion),due=privateStartAt(race)+raceTimeline(history).duration;
    if(now<due||settlement.current===race.code)return;settlement.current=race.code;
    api.raceNightAction(code,'settle',{roundNumber:race.roundNumber}).then(accept).catch(e=>{settlement.current=null;setError(e.message);});
  },[now,api,code,race?.code,race?.started,race?.finished,race?.seed,race?.spectating,accept]);
  const join=async e=>{e.preventDefault();if(working.current)return;working.current=true;setPending(true);setError('');try{const user=auth.currentUser||((await signInAnonymously(auth)).user);const result=await api.raceNightAction(code,'join',{name,token});if(auth.currentUser?.uid===user.uid){accept(result);setRefresh(n=>n+1);}}catch(e){setError(e.message);}finally{working.current=false;setPending(false);}};
  const create=async payload=>{if(working.current)return;working.current=true;setPending(true);setError('');try{const generated=newCode();await api.raceNightAction(generated,'create',payload);location.assign(raceNightUrl(generated,qa));}catch(e){setError(e.message);working.current=false;setPending(false);}};
  const invite=night?.inviteToken?raceNightUrl(code,qa,night.inviteToken):'';
  if(!display&&((code==='new'&&ready&&(!identity||identity.isGuest))||showAuth))return <div className="track-app"><p className="night-login-note">{code==='new'?'Sign in to host your Race Night.':'Sign in with your account to join.'}</p><AuthScreen onLogin={()=>{setShowAuth(false);setRefresh(n=>n+1);}}/></div>;
  if(data?.deleted||data?.unavailable)return <main className="track-app night-unavailable"><h1>{data.deleted?'Race Night deleted':'Race Night unavailable'}</h1><p>{data.deleted?'The unused room has been removed.':'This room may have been deleted by the host. Ask for a new invitation.'}</p><a className="track-primary" href={qa?'/?qa=1':'/'}>Back to lobby</a></main>;
  if(isHost&&race)return <HostNightRoom {...{race,night,api,accept,pending,act,makeHorses,qa,refresh,error}} onError={setError}/>;
  if(race?.started&&!race.finished)return <PrivateStage><main className="cast-stage-content"><NightRace key={race.code} {...{race,night,display,api}} onSettled={accept} onError={setError}/></main>{!display&&<footer className="cast-host-bar cast-player-bar"><span>Your tickets stay private.</span><button onClick={()=>setTickets(true)}>My ticket</button></footer>}{tickets&&!display&&<PrivateDialog title="My ticket" onClose={()=>setTickets(false)}><PrivateBetting race={race} member={member} disabled/></PrivateDialog>}</PrivateStage>;
  return <div className={'track-app race-night'+(display?' is-tv':'')}><header className="night-header"><a href={qa?'/?qa=1':'/'}>Ⅲ THE TRACK</a><span>{display?'RACE BOARD':'RACE NIGHT'}</span>{!display&&<button className="track-secondary" onClick={()=>setTickets(open=>!open)} disabled={!night}>Tickets</button>}{display&&<button className="track-secondary" onClick={()=>document.documentElement.requestFullscreen?.().catch(()=>setNotice('Use your browser’s fullscreen control.'))}>Fullscreen</button>}</header><main className="night-main">
    {error&&<p className="night-error" role="alert">{error} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>}{notice&&<p className="night-notice" role="status">{notice}</p>}
    {code==='new'?ready&&identity&&!identity.isGuest&&<RaceSetup creating onSubmit={create} pending={pending} makeHorses={makeHorses}/>:!data?<p role="status">Opening Race Night…</p>:!night?<section className="night-welcome"><p className="track-kicker">You’re invited</p><h1>{data.preview?.name}</h1><p>Hosted by {data.preview?.hostName}</p>{data.preview?.canJoin?<><form onSubmit={join}><label>Your name<input aria-label="Your name" autoComplete="given-name" minLength={2} maxLength={30} required value={name} onChange={e=>setName(e.target.value)}/></label><button className="track-primary" disabled={pending}>{pending?'Joining…':'Join Race Night'}</button></form><p>One name. Every race. Your tickets stay private.</p><button className="track-secondary" onClick={()=>setShowAuth(true)}>I have an account</button></>:<p>This Race Night has ended. Return in the browser you joined with to see your tickets.</p>}</section>:<>
      <div className="night-title"><div><p className="track-kicker">{night.closed?'Evening complete':'Race '+night.roundNumber}</p><h1>{night.name}</h1>{!display&&<p>{isHost?'Hosting as':'Playing as'} <strong>{night.viewerName}</strong></p>}</div>{silent?<span className="night-audio-routing">Commentary on the host’s screen</span>:race?.started&&Number.isFinite(race.seed)?null:<AudioControls/>}</div>
      {!display&&tickets?<><button className="track-secondary" onClick={()=>setTickets(false)}>Back to current race</button><NightTickets api={api} code={code} refresh={refresh} onError={setError}/></>:<>
      {display&&!race?.started&&!night.closed&&<section className="night-tv-welcome"><div><p className="track-kicker">Scan. Enter your name. Race.</p><h2>Everyone’s invited.</h2><p>Stay connected for the whole evening.</p><strong className="night-room-code">{code}</strong></div><QR url={invite}/></section>}
      {race?.started?<NightRace key={'broadcast-'+race.code} race={race} night={night} display={display} api={api} onSettled={accept} onError={setError}/>:race&&!night.closed?<><div className="night-round-heading"><h2>{race.name}</h2><p>{RACE_FORMATS[race.raceType]} · {race.condition==='sunny'?'Clear':race.condition==='rain'?'Rain':'Fog'}</p></div>{race.entryMode==='auction'&&<PrivateAuction race={race} displayOnly={display} onAction={(action,payload)=>act(action,{data:payload})}/>} {display?<div className="night-tv-field">{race.horses.map((name,id)=><strong key={id}>{horseLabel(id,name)}</strong>)}</div>:race.spectating?<p>You’re in! Watch this race, then join the next automatically.</p>:<PrivateBetting key={race.code} race={race} member={member} onConfirm={bets=>act('confirm',{data:bets})}/>}</>:null}
      {!display&&isHost&&race?.members&&<details className="night-player-bets"><summary>Players & private bets</summary>{Object.entries(race.members).map(([name,m])=><p key={name}><strong>{name}</strong> · {m.confirmed?Object.entries(m.bets||{}).filter(([,v])=>v>0).map(([id,value])=>horseLabel(id,race.horses?.[id])+' — '+number(value)).join(' · '):'No confirmed bets'}</p>)}</details>}
      {!display&&(race?.finished||night.closed)&&<NightTickets key={'tickets-'+race?.code} api={api} code={code} refresh={refresh} onError={setError}/>} {night.closed&&<p className="night-status">Thanks for a great Race Night.{!display&&' Your prize tickets remain available here.'}</p>}
      </>}
    </>}
  </main></div>;
}
