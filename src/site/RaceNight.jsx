import {useCallback,useEffect,useId,useMemo,useRef,useState} from 'react';
import {onAuthStateChanged,signInAnonymously} from 'firebase/auth';
import {RACE_FORMATS,validConditions} from '../../functions/race-rules.mjs';
import {simulateRaceWithHistory} from '../../functions/race-engine.mjs';
import {privateStartAt} from '../../functions/race-timing.mjs';
import {raceTimeline,openingSeconds} from '../../functions/race-timeline.mjs';
import {privateRaceNow} from '../data/private-clock.mjs';
import {privateRequest} from '../data/private-request.mjs';
import {horseLabel} from '../data/horse-label.mjs';
import {freshHorseNames} from '../data/fresh-field.mjs';
import {Broadcast} from '../broadcast/Broadcast';
import {RaceIntro} from '../broadcast/RaceIntro';
import {AudioControls} from '../broadcast/AudioControls';
import {PrivateAuction} from './PrivateAuction';
import {PrivateBetting,PrivateCelebration} from './PrivateBetting';
import {LivePrivateBets,livePrivateTicket} from './LivePrivateBets';
import {PrivatePrizeTicket,confirmPrizeRedemption} from './PrivatePrizeTicket';
import {PrivateHostOdds} from './PrivateHostOdds';
import {PrivateHostResults} from './PrivateHostResults';
import {HostBettors} from './HostBettors';
import {PrivateStage,PrivateGate,PrivateDialog} from './PrivateStage';
import {PrivateReadyBoard,confirmPrivateStart} from './PrivateReadyBoard';
import {canRemindBettor,privateDraftNames,privateReadiness} from '../../functions/private-ready.mjs';
import {privateOdds} from '../broadcast/race-insight.mjs';
import {raceAudio} from '../broadcast/audio-session';
import {useAuctionAnnouncement} from '../broadcast/useAuctionAnnouncement';
import './race-night.css';
import {RACE_THEMES,raceTheme,stagedTheme,themeAllows} from '../../functions/race-theme.mjs';
import {HolidayTrim,ThemeBadge,ThemePreview} from './RaceTheme';

export function raceNightUrl(code,qa=false,token='',display=false){const url=new URL(location.origin);url.searchParams.set('night',code);if(qa)url.searchParams.set('qa','1');if(display)url.searchParams.set('screen','tv');if(token)url.hash=new URLSearchParams({[display?'display':'invite']:token}).toString();return url.href;}
const newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
const number=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
function QR({url}){
  const [src,setSrc]=useState('');useEffect(()=>{let active=true;setSrc('');import('qrcode').then(module=>(module.default||module).toDataURL(url,{width:320,margin:3,errorCorrectionLevel:'M'})).then(value=>{if(active)setSrc(value);}).catch(()=>{});return()=>{active=false;};},[url]);
  return src?<img className="night-qr" src={src} alt="Scan to join this private race"/>:<p>Use the invite link to join.</p>;
}
function ReadyJoin({url,code}){
  return <aside className="private-ready-join" aria-label="Join this race"><QR url={url}/><div><p>Scan to join</p><span>Lobby code</span><strong aria-label={'Lobby code '+code}>{code}</strong></div></aside>;
}
function LobbyCode({code}){
  const id=useId(),input=useRef(null),[notice,setNotice]=useState('');
  const copy=async()=>{try{await navigator.clipboard.writeText(code);setNotice('Code copied.');}catch{input.current?.focus();input.current?.select();setNotice('Code selected. Touch and hold to copy.');}};
  return <div className="night-lobby-code"><label htmlFor={id}>Lobby code</label><input id={id} ref={input} readOnly value={code} spellCheck={false} onFocus={e=>e.target.select()}/><button type="button" className="track-secondary" onClick={copy}>Copy code</button>{notice&&<small role="status">{notice}</small>}</div>;
}
function RoomNameEditor({currentName,appliesNext,disabled,act}){
  const [open,setOpen]=useState(false),[name,setName]=useState(''),[pending,setPending]=useState(false),[error,setError]=useState('');
  const save=async event=>{
    event.preventDefault();if(pending||disabled||!name.trim())return;
    setPending(true);setError('');
    try{await act('renamePlayer',{data:{name}});setOpen(false);}catch(error){setError(error.message);}finally{setPending(false);}
  };
  return <><button type="button" className="cast-button" disabled={disabled} onClick={()=>{setName(currentName);setError('');setOpen(true);}}>Edit name</button>
    {open&&<PrivateDialog title="Edit your room name" onClose={()=>!pending&&setOpen(false)}><form className="night-room-name-form" onSubmit={save}>
      <label>Name in this room<input autoComplete="nickname" required minLength={2} maxLength={30} value={name} onChange={event=>setName(event.target.value)}/></label>
      {appliesNext&&<p>Your new name will appear in the next race.</p>}
      {error&&<p role="alert">{error}</p>}
      <button type="submit" className="track-primary" disabled={pending||disabled||name.trim().length<2}>{pending?'Saving…':'Save name'}</button>
    </form></PrivateDialog>}
  </>;
}
function RoomPlayers({night,race,disabled,act}){
  const [status,setStatus]=useState('');
  const remove=async name=>{
    if(!window.confirm(`Remove ${name} from this room?\n\nTheir confirmed entries and prize tickets will be kept.`))return;
    setStatus('');
    try{await act('removePlayer',{data:{memberName:name,rosterVersion:night.rosterVersion}});setStatus(name+' was removed.');}catch(error){setStatus(error.message);}
  };
  return <><ul className="night-reminder-list" aria-label="Room players">{night.players.map(name=><li key={name}>
    <strong>{name}</strong>{name===night.viewerName?<RoomNameEditor currentName={name} appliesNext={race.started||race.finished} disabled={disabled} act={act}/>:<button type="button" className="cast-button" aria-label={'Remove '+name} disabled={disabled} onClick={()=>remove(name)}>Remove</button>}
  </li>)}</ul>{status&&<p role="status">{status}</p>}</>;
}
export function RaceSetup({number:roundNumber=1,onSubmit,creating=false,pending,makeHorses,initialRace}){
  const [name,setName]=useState(creating?'Family race':'Race '+roundNumber),[type,setType]=useState(initialRace?.raceType||'standard'),[condition,setCondition]=useState(initialRace?.condition||'sunny'),[entryMode,setEntryMode]=useState(initialRace?.entryMode||'bets'),[horses,setHorses]=useState(()=>freshHorseNames(makeHorses,initialRace?.horses));
  const [theme,setTheme]=useState(()=>stagedTheme(initialRace?.theme,initialRace?.raceType||'standard'));
  return <form className="night-setup" data-race-theme={theme} onSubmit={e=>{e.preventDefault();onSubmit({name,race:{name,raceType:type,condition:type==='magic_dice'?'sunny':condition,entryMode,horses,theme}});}}><h2>{creating?'Create a private race':'Set up race '+roundNumber}</h2><label>Race name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>Entry style<select aria-label="Entry style" value={entryMode} onChange={e=>setEntryMode(e.target.value)}><option value="bets">Regular betting</option><option value="auction">Horse auction + betting</option></select></label><label>Race type<select aria-label="Race type" value={type} onChange={e=>{setType(e.target.value);if(!validConditions(e.target.value).includes(condition))setCondition('sunny');}}>{Object.entries(RACE_FORMATS).map(([id,label])=><option key={id} value={id} disabled={!themeAllows(theme,id)}>{label}{themeAllows(theme,id)?'':' (not in 3D)'}</option>)}</select></label><label>Conditions<select aria-label="Conditions" value={condition} onChange={e=>setCondition(e.target.value)}>{validConditions(type).map(id=><option key={id} value={id}>{id==='sunny'?'Clear':id==='rain'?'Rain':'Fog'}</option>)}</select></label><label className="race-theme-choice">Theme<select aria-label="Theme" value={theme} onChange={e=>{const next=e.target.value;setTheme(next);if(!themeAllows(next,type))setType('standard');}}>{Object.entries(RACE_THEMES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><ThemePreview theme={theme}/><details className="private-horse-settings"><summary>Fresh horse names · edit all six</summary>{horses.map((horse,id)=><label key={id}>Horse #{id+1}<input required maxLength={80} value={horse} onChange={e=>setHorses(old=>old.map((value,n)=>n===id?e.target.value:value))}/></label>)}<button type="button" className="track-secondary" onClick={()=>setHorses(freshHorseNames(makeHorses,[...(initialRace?.horses||[]),...horses]))}>Shuffle horse names</button></details><button className="track-primary" disabled={pending}>{pending?'Opening…':creating?'Create private race':'Open betting'}</button><p>{creating?'Share one invite. Everyone stays together for the next race.':'Everyone stays joined. Bets and readiness reset; previous prize tickets stay available.'} The host starts the race when ready.</p></form>;
}
export function ContinuePrivateRace({race,api,makeHorses,qa}){
  const [open,setOpen]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(''),busy=useRef(false);
  if(!race.isHost||!race.finished)return null;
  return <><button className="track-primary" onClick={()=>race.continuationCode?location.assign(raceNightUrl(race.continuationCode,qa)):setOpen(true)}>{race.continuationCode?'Open current race':'Next race'}</button>{open&&<PrivateDialog title="Next race" onClose={()=>!pending&&setOpen(false)}>{error&&<p role="alert">{error}</p>}<RaceSetup number={2} initialRace={race} makeHorses={makeHorses} pending={pending} onSubmit={async payload=>{if(busy.current)return;busy.current=true;setPending(true);try{await api.raceNightAction(race.code,'continue',payload);location.assign(raceNightUrl(race.code,qa));}catch(e){setError(e.message);busy.current=false;setPending(false);}}}/></PrivateDialog>}</>;
}
export function RaceNightLauncher({api,qa,onCount}){
  const [nights,setNights]=useState([]);useEffect(()=>{let active=true;api.readRaceNight(undefined,'list').then(data=>{if(active){setNights(data.nights);onCount?.(data.nights.filter(n=>!n.closed&&!n.removed).length);}}).catch(()=>{});return()=>{active=false;};},[api,onCount]);
  return <section className="night-launcher"><div><p className="track-kicker">Join once. Keep racing.</p><h3>Your private rooms</h3><p>Join once, race together, and put the action on TV.</p></div><a className="track-primary" href={raceNightUrl('new',qa)}>Create private race</a>{nights.length>0&&<details><summary>Your rooms and tickets</summary>{nights.map(n=><a key={n.code} href={raceNightUrl(n.code,qa)}>{n.name} · {n.closed||n.removed?'Tickets':'Race '+n.roundNumber} →</a>)}</details>}</section>;
}
function HostBetHistory({api,code,race,refresh}){
  const [rounds,setRounds]=useState([]),[selected,setSelected]=useState(String(race.roundNumber)),[before,setBefore]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    let active=true;setLoading(true);setError('');
    api.readRaceNight(code,'tickets').then(data=>{if(active){setRounds(data.tickets);setBefore(data.nextBefore);}},()=>{if(active)setError('Could not load earlier races.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[api,code,refresh,retry]);
  const older=async()=>{if(loading)return;setLoading(true);setError('');try{const data=await api.readRaceNight(code,'tickets',undefined,before);setRounds(old=>[...old,...data.tickets]);setBefore(data.nextBefore);}catch{setError('Could not load earlier races.');}finally{setLoading(false);}};
  const options=[race,...rounds.filter(round=>round.roundNumber!==race.roundNumber)],current=options.find(round=>String(round.roundNumber)===selected)||race;
  return <><label className="host-results-round">Race records<select aria-label="Race records" value={String(current.roundNumber)} onChange={event=>setSelected(event.target.value)}>{options.map(round=><option key={round.roundNumber} value={round.roundNumber}>Race {round.roundNumber} · {round.name}{round.finished?' · Finished':' · Current'}</option>)}</select></label>{loading&&<p role="status">Loading earlier races…</p>}{error&&<p role="alert">{error} <button className="cast-button" onClick={()=>setRetry(value=>value+1)}>Retry</button></p>}{before&&<button className="cast-button" disabled={loading} onClick={older}>Load earlier races</button>}<PrivateHostResults key={current.code} race={current}/></>;
}
function NightTickets({api,code,refresh,onError,excludeCode}){
  const [rounds,setRounds]=useState([]),[before,setBefore]=useState(null),[busy,setBusy]=useState(false);const working=useRef(false);
  const load=async append=>{try{const data=await api.readRaceNight(code,'tickets',undefined,append?before:undefined);setRounds(old=>append?[...old,...data.tickets]:data.tickets);setBefore(data.nextBefore);}catch(e){onError(e.message);}};
  useEffect(()=>{load(false);},[code,refresh]);
  const redeem=async(race,name)=>{if(working.current||race.redemptions?.[name]||!confirmPrizeRedemption(race,name))return;working.current=true;setBusy(true);try{await api.raceNightAction(code,'redeem',{roundNumber:race.roundNumber,data:{memberName:name}});await load(false);}catch(e){onError(e.message);}finally{working.current=false;setBusy(false);}};
  const shown=rounds.filter(race=>race.code!==excludeCode);
  return <section className="night-tickets" aria-label="Private race prize tickets"><h2>Prize tickets</h2>{shown.flatMap(race=>Object.entries(race.memberResults||{}).filter(([,r])=>r.payout>0).map(([name,result])=><PrivatePrizeTicket key={race.code+name} race={race} name={name} result={result} receipt={race.redemptions?.[name]} busy={busy} onRedeem={()=>redeem(race,name)}/>))}{!shown.some(r=>Object.values(r.memberResults||{}).some(p=>p.payout>0))&&<p>No winning tickets on this page yet.</p>}{before&&<button className="track-secondary" onClick={()=>load(true)}>Earlier races</button>}</section>;
}
function NightRace({race,night,display=false,host=false,api,onSettled,onError}){
  const [finished,setFinished]=useState(false),settling=useRef(false);
  const history=useMemo(()=>Number.isFinite(race.seed)?({...simulateRaceWithHistory(race.raceType,race.condition,race.seed,race.engineVersion),openingSeconds:openingSeconds(race)}):null,[race.seed,race.raceType,race.condition,race.engineVersion,race.openingSeconds]);
  const synthetic=useMemo(()=>({id:'private_'+race.code,_privateCode:race.code,name:race.name,type:race.raceType,condition:race.condition,theme:race.theme}),[race.code,race.name,race.raceType,race.condition,race.theme]);
  const completed=useCallback(async()=>{
    setFinished(true);if(host||display||race.finished||race.spectating||settling.current)return;settling.current=true;
    try{const data=await api.raceNightAction(night.code,'settle',{roundNumber:race.roundNumber});onSettled(data);}catch(e){onError(e.message);}finally{settling.current=false;}
  },[host,display,api,night.code,race.roundNumber,race.finished,race.spectating,onSettled,onError]);
  const late=history&&privateRaceNow()>privateStartAt(race)+raceTimeline(history).duration+25000;
  if(finished||late||(!host&&race.finished))return <PrivateCelebration display={host||display} race={{...race,winner:race.winner??history?.winner}} result={host||display?undefined:race.memberResults?.[race.viewerName]}/>;
  if(!history)return <PrivateGate race={race} host={host}/>;
  return <Broadcast key={race.code} race={synthetic} history={history} finalOdds={privateOdds(race)} names={race.horses} clock={privateRaceNow} startTime={privateStartAt(race)} onFinish={completed} silent={!host} presentation={host?'host':'guest'} privateTicket={host||display?null:livePrivateTicket(race)} nightMode/>;
}
function HostNightRoom({race,night,api,accept,onError,error,pending,act,makeHorses,qa,refresh,connected}){
  useAuctionAnnouncement({race,connected,enabled:!night.closed});
  const [panel,setPanel]=useState(null),[tab,setTab]=useState('players'),[notice,setNotice]=useState('');
  const [reminderStatus,setReminderStatus]=useState('');
  useEffect(()=>{raceAudio.load('odds-calls').catch(()=>{});},[]);
  useEffect(()=>{setPanel(null);setNotice('');setReminderStatus('');},[race?.code,race?.started,night.closed]);
  const invite=raceNightUrl(night.code,qa,night.inviteToken),member=race?.members?.[race.viewerName],readiness=privateReadiness(race);
  const action=(name,payload)=>act(name,payload).catch(()=>{});
  const drafts=privateDraftNames(race);
  const start=()=>{raceAudio.restart();action('start');};
  const chooseStart=()=>{
    if(!race.confirmReminders){if(confirmPrivateStart(race))start();return;}
    if(drafts.length){setReminderStatus('');setPanel('start');}
    else start();
  };
  const remind=async memberName=>{
    setReminderStatus('');
    try{await act('remindBets',{data:memberName?{memberName}:{}});setReminderStatus(memberName?'Reminder sent to '+memberName+'.':'Reminder sent to players with a draft.');}
    catch(error){setReminderStatus(error.message);}
  };
  const copy=async()=>{try{await navigator.clipboard.writeText(invite);setNotice('Invite copied.');}catch{setNotice('Select the link to copy it.');}};
  const share=async()=>{if(navigator.share){try{await navigator.share({title:night.name,text:'Join our private race. Enter your name once and stay for every race.',url:invite});return;}catch(e){if(e.name==='AbortError')return;}}await copy();};
  return <PrivateStage host theme={race?.theme}><main className="cast-stage-content">
    {race?.started?<NightRace key={race.code} {...{race,night,api}} host onSettled={accept} onError={onError}/>:night.closed?<section className="cast-intro"><h1>Thanks for racing.</h1><p>Prize tickets are available in Manage.</p></section>:race?.entryMode==='auction'&&race.auction?.phase!=='waiting'?<><header className="cast-heading"><div><p>Race {night.roundNumber} · Horse auction</p><h1>{race.name}</h1></div><AudioControls/></header><div className="cast-auction"><PrivateAuction key={race.code} race={race} displayOnly connected={connected}/></div></>:<PrivateGate race={race} host waitingContent={<PrivateReadyBoard race={race} join={<ReadyJoin url={invite} code={night.code}/>}/>}/>}
  </main>{(!race?.started||race.finished||error)&&<footer className="cast-host-bar" aria-label="Host controls"><span className={error?'cast-error':''}>{(!connected?'Reconnecting… ':error)||('Race '+night.roundNumber+' · '+(night.players?.length??Object.keys(race?.members||{}).length)+' players')}</span><button onClick={()=>setPanel('invite')}>Invite</button><button onClick={()=>{setTab(race.finished?'results':'players');setPanel('manage');}}>Manage</button>{!race?.started&&!night.closed&&<button onClick={()=>setPanel('ready')}>Ready {readiness.ready+readiness.watching}/{readiness.total}</button>}
    {!race?.started&&!night.closed&&(race?.entryMode==='auction'&&race.auction?.phase==='waiting'?<button className="cast-start" disabled={pending||!connected} onClick={()=>{raceAudio.restart();action('openAuction');}}>Open auction</button>:<button className="cast-start" disabled={pending||!connected||(race?.entryMode==='auction'&&race.auction?.phase!=='complete')} onClick={chooseStart}>Start race · 20s</button>)}
    {race?.finished&&!night.closed&&<button className="cast-start" onClick={()=>{raceAudio.recover();setPanel('next');}}>Next race</button>}
    {night.closed&&<a href={qa?'/?qa=1':'/'}>Back to lobby</a>}
  </footer>}
  {panel==='invite'&&<PrivateDialog title="Invite players" onClose={()=>setPanel(null)}><div className="night-share-grid"><div className="night-invite-identity"><QR url={invite}/><LobbyCode code={night.code}/></div><div><p>Scan the QR code or open the invite to join with your name. Account holders can also enter the lobby code in Private Races → Join.</p><button className="track-primary" onClick={share}>Share invite</button><input aria-label="Private race invite link" readOnly value={invite} onFocus={e=>e.target.select()}/><button className="track-secondary" onClick={copy}>Copy invite</button>{notice&&<p role="status">{notice}</p>}</div></div></PrivateDialog>}
  {panel==='ready'&&<PrivateDialog title="Who's ready" onClose={()=>setPanel(null)}>
    <PrivateReadyBoard race={race} join={<ReadyJoin url={invite} code={night.code}/>}/>
    {race.confirmReminders&&(race.entryMode!=='auction'||race.auction?.phase==='complete')&&<ul className="night-reminder-list">{Object.entries(race.members||{}).filter(([,player])=>canRemindBettor(player)).map(([name,player])=><li key={name}><span><strong>{name}</strong> · {player.draftPending?'Unconfirmed draft':'No draft'}</span><button className="cast-button" disabled={pending||!connected} onClick={()=>remind(name)}>Remind {name}</button></li>)}</ul>}
    {reminderStatus&&<p role="status">{reminderStatus}</p>}
  </PrivateDialog>}
  {panel==='start'&&<PrivateDialog title="Start this race?" onClose={()=>setPanel(null)}>
    {drafts.length?<><p>These players have unconfirmed bets.</p><ul>{drafts.map(name=><li key={name}>{name}</li>)}</ul></>:<p>No unconfirmed drafts left.</p>}
    <p>Starting closes betting.</p>
    <div className="night-start-actions"><button className="cast-button" disabled={!drafts.length||pending||!connected} onClick={()=>remind()}>Send reminder</button><button className="track-primary" disabled={pending||!connected} onClick={start}>Start race now</button></div>
    {reminderStatus&&<p role="status">{reminderStatus}</p>}
    {error&&<p role="alert">{error}</p>}
  </PrivateDialog>}
  {panel==='next'&&<PrivateDialog title="Next race" onClose={()=>setPanel(null)}><RaceSetup initialRace={race} number={night.roundNumber+1} pending={pending} makeHorses={makeHorses} onSubmit={payload=>{raceAudio.recover();return action('next',{...payload,expectedRound:night.roundNumber});}}/></PrivateDialog>}
  {panel==='manage'&&<PrivateDialog title="Private host controls" onClose={()=>setPanel(null)}><nav className="cast-private-tabs"><button className="cast-button" aria-pressed={tab==='results'} onClick={()=>setTab('results')}>Bets &amp; results</button><button className="cast-button" onClick={()=>setTab('players')}>Players</button><button className="cast-button" onClick={()=>setTab('bets')}>My bets</button><button className="cast-button" onClick={()=>setTab('tickets')}>Prize tickets</button></nav>
    {tab==='players'&&<><p>{night.name}</p><LobbyCode code={night.code}/>{night.players&&!night.closed&&<RoomPlayers {...{night,race,act}} disabled={pending||!connected}/>}<details className="night-player-bets"><summary>Players & private bets</summary>{Object.entries(race.members||{}).map(([name,m])=><p key={name}><strong>{name}</strong> · {m.confirmed?Object.entries(m.bets||{}).filter(([,v])=>v>0).map(([id,value])=>horseLabel(id,race.horses?.[id])+' — '+number(value)).join(' · '):'No confirmed bets'}</p>)}</details>{race.entryMode==='auction'&&!race.started&&<PrivateAuction key={race.code} race={race} connected={connected} onAction={(name,payload)=>act(name,{data:payload})}/>} {!night.closed&&(!race.started||race.finished)&&<button className="cast-button" disabled={pending} onClick={()=>{if(window.confirm('Close this room? Everyone can still access their tickets.'))action('end');}}>Close room</button>}</>}
    {tab==='players'&&<><HostBettors key={race.code} race={race} closed={night.closed} pending={pending} connected={connected} act={act}/><PrivateHostOdds key={race.code} race={race}/></>}
    {tab==='players'&&night.roundNumber===1&&!race.started&&!race.finished&&<button className="cast-button private-delete-button" disabled={pending} onClick={()=>{if(window.confirm(`Delete "${night.name}"?\n\nThis removes the unused room for everyone and cancels pending bets and auction bids. Its invite will stop working. This cannot be reopened.`))action('delete');}}>Delete unused room</button>}
    {tab==='results'&&<HostBetHistory api={api} code={night.code} race={race} refresh={refresh}/>}
    {tab==='bets'&&<PrivateBetting key={race.code} race={race} member={member} onWatch={watching=>act('watch',{data:{watching}})} onConfirm={bets=>act('confirm',{data:bets})}/>}
    {tab==='tickets'&&<NightTickets api={api} code={night.code} refresh={refresh} onError={onError}/>}
  </PrivateDialog>}
  </PrivateStage>;
}
export default function RaceNight({api,auth,getProfile,AuthScreen,makeHorses,qa,code,display=false,token=''}){
  const [ticketError,setTicketError]=useState('');
  const [identity,setIdentity]=useState(null),[ready,setReady]=useState(display),[data,setData]=useState(null),[error,setError]=useState(''),[name,setName]=useState(''),[pending,setPending]=useState(false),[refresh,setRefresh]=useState(0),[showAuth,setShowAuth]=useState(false),[tickets,setTickets]=useState(false),[notice,setNotice]=useState(''),[auctionOpen,setAuctionOpen]=useState(false);
  const lastSync=useRef(0),responseEpoch=useRef(0),latestServer=useRef(0),[online,setOnline]=useState(()=>navigator.onLine),[readFailed,setReadFailed]=useState(false);
  const working=useRef(false),lastRound=useRef(null),settlement=useRef(null),removed=useRef(false),nextStart=useRef(0),auctionRefresh=useRef(null),auctionSeen=useRef(null);
  const [now,setNow]=useState(privateRaceNow);useEffect(()=>{const timer=setInterval(()=>setNow(privateRaceNow()),250);return()=>clearInterval(timer);},[]);
  useEffect(()=>{if(display)return;return onAuthStateChanged(auth,async user=>{setReady(false);setData(null);if(!user){setIdentity(null);setReady(true);return;}try{const profile=user.isAnonymous?{}:await getProfile(user.uid);if(auth.currentUser?.uid===user.uid)setIdentity({uid:user.uid,isGuest:user.isAnonymous,...profile});}catch(e){setError(e.message);}finally{if(auth.currentUser?.uid===user.uid)setReady(true);}});},[auth,display,getProfile]);
  const accept=useCallback(value=>{if(Number.isFinite(value.serverNow)&&value.serverNow<latestServer.current)return;latestServer.current=value.serverNow||latestServer.current;lastSync.current=performance.now();setReadFailed(false);if(value.deleted){removed.current=true;setData(value);setError('');return;}if(removed.current)return;if(value.night&&lastRound.current!==null&&value.night.roundNumber<lastRound.current)return;setData(value);auctionRefresh.current=!value.race?.started&&['live','result'].includes(value.race?.auction?.phase)?{boundary:value.race.auction.phase==='result'?value.race.auction.nextLotAt:value.race.auction.lotEndsAt}:null;nextStart.current=value.race?.started&&!Number.isFinite(value.race.seed)?privateStartAt(value.race):0;setError('');if(value.night&&value.night.roundNumber!==lastRound.current){if(lastRound.current!==null){setTickets(false);setAuctionOpen(false);setNotice('The next race is open. Choose your numbers.');window.scrollTo(0,0);}lastRound.current=value.night.roundNumber;}},[]);
  useEffect(()=>{
    if(code==='new'||!ready)return;let active=true,timer,busy=false;
    const load=async()=>{if(!active||busy)return;busy=true;const epoch=responseEpoch.current;clearTimeout(timer);try{let value=await privateRequest(api.readRaceNight(code,display?'display':'preview',token));if(!active)return;
      if(!display&&identity&&!identity.isGuest&&!value.night&&value.preview?.canJoin)value=await api.raceNightAction(code,'join',{token});if(active&&epoch===responseEpoch.current&&!working.current)accept(value);
    }catch(e){if(active){setReadFailed(true);if(e.code==='functions/not-found'){if(!removed.current)setData({unavailable:true});removed.current=true;setError('');}else{setError(e.message);if(display&&e.code==='functions/permission-denied')setData(null);}}}finally{busy=false;if(active&&!removed.current){const now=privateRaceNow(),start=nextStart.current,auction=auctionRefresh.current,interval=auction?1000:2000,boundary=start>now?start:auction?.boundary;timer=setTimeout(load,boundary>now?Math.min(interval,Math.max(60,boundary-now+25)):auction&&Number.isFinite(boundary)&&now-boundary<2500?150:interval);}}};
    const resume=()=>{setOnline(navigator.onLine);if(document.visibilityState==='visible'&&navigator.onLine)load();};const offline=()=>setOnline(false);load();window.addEventListener('pageshow',resume);window.addEventListener('online',resume);window.addEventListener('offline',offline);document.addEventListener('visibilitychange',resume);return()=>{active=false;clearTimeout(timer);window.removeEventListener('pageshow',resume);window.removeEventListener('online',resume);window.removeEventListener('offline',offline);document.removeEventListener('visibilitychange',resume);};
  },[api,code,display,token,ready,identity?.uid,identity?.isGuest,refresh,accept]);
  const connected=online&&!readFailed&&lastSync.current>0&&performance.now()-lastSync.current<6500;
  const night=data?.night,race=data?.race,isHost=night?.isHost===true,member=race?.members?.[race.viewerName],silent=!isHost;
  const currentReceipt=race?.redemptions?.[race?.viewerName];
  const draftRound=race?.roundNumber;
  const setDraftStatus=useCallback(pending=>api.raceNightAction(code,'draftStatus',{roundNumber:draftRound,data:{pending}}),[api,code,draftRound]);
  const reminderAt=member?.confirmReminderAt;
  useEffect(()=>{
    if(display||isHost||!reminderAt||race?.started||member?.confirmed||member?.watching)return;
    setTickets(false);setAuctionOpen(false);
  },[display,isHost,reminderAt,race?.started,member?.confirmed,member?.watching]);
  useEffect(()=>{setTicketError('');},[race?.code,Boolean(currentReceipt)]);
  useEffect(()=>{
    if(display||isHost||race?.started||!race?.auction)return;
    const key=race.code+'@'+race.auction.startedAt,phase=race.auction.phase;
    if(['live','result'].includes(phase)&&auctionSeen.current!==key){auctionSeen.current=key;setTickets(false);setAuctionOpen(true);}
    if(phase==='complete'&&auctionSeen.current===key){setAuctionOpen(false);setNotice('Auction complete. Place or confirm your race bets.');}
  },[display,isHost,race?.code,race?.started,race?.auction?.startedAt,race?.auction?.phase]);
  const act=async(action,payload={})=>{if(working.current)throw Error('Another request is finishing. Please try again.');responseEpoch.current++;working.current=true;setPending(true);setError('');try{const result=await privateRequest(api.raceNightAction(code,action,{roundNumber:race?.roundNumber,...payload}),12000);accept(result);return result;}catch(e){setError(e.message);if(/unavailable|network|deadline|internal/i.test(e.code||''))setReadFailed(true);setRefresh(n=>n+1);throw e;}finally{working.current=false;setPending(false);}};
  const redeemCurrent=async name=>{if(working.current||race?.redemptions?.[name]||!confirmPrizeRedemption(race,name))return;setTicketError('');try{await act('redeem',{data:{memberName:name}});setRefresh(n=>n+1);}catch(error){setTicketError(error.message||'Could not save redemption. Please try again.');}};
  useEffect(()=>{
    if(display||!race?.started||race.finished||race.spectating||!Number.isFinite(race.seed))return;
    const history=({...simulateRaceWithHistory(race.raceType,race.condition,race.seed,race.engineVersion),openingSeconds:openingSeconds(race)}),due=privateStartAt(race)+raceTimeline(history).duration;
    if(now<due||settlement.current===race.code)return;settlement.current=race.code;
    api.raceNightAction(code,'settle',{roundNumber:race.roundNumber}).then(accept).catch(e=>{settlement.current=null;setError(e.message);});
  },[now,api,code,race?.code,race?.started,race?.finished,race?.seed,race?.spectating,accept]);
  const join=async e=>{e.preventDefault();if(working.current)return;working.current=true;setPending(true);setError('');try{const user=auth.currentUser||((await signInAnonymously(auth)).user);const result=await api.raceNightAction(code,'join',{name,token});if(auth.currentUser?.uid===user.uid){accept(result);setRefresh(n=>n+1);}}catch(e){setError(e.message);}finally{working.current=false;setPending(false);}};
  const create=async payload=>{if(working.current)return;working.current=true;setPending(true);setError('');try{const generated=newCode();await api.raceNightAction(generated,'create',payload);location.assign(raceNightUrl(generated,qa));}catch(e){setError(e.message);working.current=false;setPending(false);}};
  const invite=night?.inviteToken?raceNightUrl(code,qa,night.inviteToken):'';
  if(!display&&((code==='new'&&ready&&(!identity||identity.isGuest))||showAuth))return <div className="track-app"><p className="night-login-note">{code==='new'?'Sign in to host a private race.':'Sign in with your account to join.'}</p><AuthScreen onLogin={()=>{setShowAuth(false);setRefresh(n=>n+1);}}/></div>;
  if(data?.deleted||data?.unavailable)return <main className="track-app night-unavailable"><h1>{data.deleted?'Room deleted':'Room unavailable'}</h1><p>{data.deleted?'The unused room has been removed.':'This room may have been deleted by the host. Ask for a new invitation.'}</p><a className="track-primary" href={qa?'/?qa=1':'/'}>Back to lobby</a></main>;
  if(night?.removed)return <main className="track-app race-night"><div className="night-main">
    <h1>{night.name}</h1><p>The host removed you from this room. You can still collect credits from your existing tickets.</p>
    {error&&<p role="alert">{error}</p>}
    <NightTickets key={night.roundNumber+':'+night.currentRaceFinished} api={api} code={code} refresh={refresh} onError={setError}/>
    <a className="track-secondary" href={qa?'/?qa=1':'/'}>Back to lobby</a>
  </div></main>;
  if(isHost&&race)return <HostNightRoom {...{race,night,api,accept,pending,act,makeHorses,qa,refresh,error,connected}} onError={setError}/>;
  if(race?.started&&!race.finished)return <PrivateStage theme={race?.theme}><main className="cast-stage-content"><NightRace key={race.code} {...{race,night,display,api}} onSettled={accept} onError={setError}/></main>{!display&&<footer className="cast-host-bar cast-player-bar"><span>Your tickets stay private.</span>{night.playerControls&&!night.closed&&<RoomNameEditor currentName={night.viewerName} appliesNext disabled={pending||!connected} act={act}/>}<button onClick={()=>setTickets(true)}>My ticket</button></footer>}{tickets&&!display&&<PrivateDialog title="My ticket" onClose={()=>setTickets(false)}><LivePrivateBets ticket={livePrivateTicket(race)} names={race.horses}/></PrivateDialog>}</PrivateStage>;
  return <div className={'track-app race-night'+(display?' is-tv':'')+(!display&&race&&!race.started&&!night.closed&&!race.spectating&&!tickets?' is-betting-room':'')} data-race-theme={raceTheme(race?.theme||data?.preview?.theme)}><HolidayTrim theme={race?.theme||data?.preview?.theme}/><header className="night-header"><a href={qa?'/?qa=1':'/'}>Ⅲ THE TRACK</a><span>{display?'RACE BOARD':'PRIVATE RACE'}</span>{!display&&<button className="track-secondary" onClick={()=>setTickets(open=>!open)} disabled={!night}>Tickets</button>}{display&&<button className="track-secondary" onClick={()=>document.documentElement.requestFullscreen?.().catch(()=>setNotice('Use your browser’s fullscreen control.'))}>Fullscreen</button>}</header><main className="night-main">
    {night&&!connected&&<p className="night-notice" role="status">Reconnecting… Your place in the room is saved.</p>}{error&&error!==ticketError&&<p className="night-error" role="alert">{error} <button onClick={()=>setRefresh(n=>n+1)}>Retry</button></p>}{notice&&<p className="night-notice" role="status">{notice}</p>}
    {code==='new'?ready&&identity&&!identity.isGuest&&<RaceSetup creating onSubmit={create} pending={pending} makeHorses={makeHorses}/>:!data?<p role="status">Opening private race…</p>:!night?<section className="night-welcome"><ThemeBadge theme={data.preview?.theme}/><p className="track-kicker">You’re invited</p><h1>{data.preview?.name}</h1><p>Hosted by {data.preview?.hostName}</p>{data.preview?.canJoin?<><button className="track-secondary" onClick={()=>setShowAuth(true)}>Sign in to rejoin</button><form onSubmit={join}><label>Your name<input aria-label="Your name" autoComplete="given-name" minLength={2} maxLength={30} required value={name} onChange={e=>setName(e.target.value)}/></label><button className="track-primary" disabled={pending}>{pending?'Joining…':'Join as a guest'}</button></form><p>Guest tickets stay with this browser. To return with an account, use the same email and password.</p></>:<p>This room has closed. Return in the browser you joined with to see your tickets.</p>}</section>:<>
      <div className={'night-title'+(race?.finished?' is-result-title':'')}><div><p className="track-kicker">{night.closed?'Room closed':'Race '+night.roundNumber}</p><h1>{night.name}</h1>{!display&&<div className="night-player-name"><p>Playing as <strong>{night.viewerName}</strong></p>{night.playerControls&&!night.closed&&<RoomNameEditor currentName={night.viewerName} appliesNext={race?.started||race?.finished} disabled={pending||!connected} act={act}/>}</div>}</div>{silent?<span className="night-audio-routing">Commentary on the host’s screen</span>:race?.started&&Number.isFinite(race.seed)?null:<AudioControls/>}</div>
      {!display&&tickets?<><button className="track-secondary" onClick={()=>setTickets(false)}>Back to current race</button><NightTickets api={api} code={code} refresh={refresh} onError={setError}/></>:<>
      {!display&&race?.finished&&Number(race.memberResults?.[race.viewerName]?.payout)>0&&<section className="night-current-prize" aria-label="Your race ticket">{ticketError&&<p className="night-error" role="alert">{ticketError}</p>}<PrivatePrizeTicket race={race} name={race.viewerName} result={race.memberResults[race.viewerName]} receipt={currentReceipt} busy={pending} saving={pending} onRedeem={redeemCurrent}/></section>}
      {display&&!race?.started&&!night.closed&&<section className="night-tv-welcome"><div><p className="track-kicker">Scan. Enter your name. Race.</p><h2>Everyone’s invited.</h2><p>Stay connected for the whole evening.</p><strong className="night-room-code">{code}</strong></div><QR url={invite}/></section>}
      {race?.started?<NightRace key={'broadcast-'+race.code} race={race} night={night} display={display} api={api} onSettled={accept} onError={setError}/>:race&&!night.closed?<><div className="night-round-heading"><ThemeBadge theme={race.theme}/><h2>{race.name}</h2><p>{RACE_FORMATS[race.raceType]} · {race.condition==='sunny'?'Clear':race.condition==='rain'?'Rain':'Fog'}</p></div>{race.entryMode==='auction'&&(display?<PrivateAuction key={race.code} race={race} connected={connected} displayOnly/>:<><button type="button" className="night-open-auction track-secondary" onClick={()=>setAuctionOpen(true)}>{race.auction?.phase==='complete'?'Auction results':race.auction?.phase==='live'?'Horse auction · Live':'Horse auction'}</button>{auctionOpen&&<PrivateDialog title="Horse auction" className="private-auction-dialog" onClose={()=>setAuctionOpen(false)}><PrivateAuction key={race.code} race={race} connected={connected} onAction={(action,payload)=>act(action,{data:payload})}/></PrivateDialog>}</>)} {display?<div className="night-tv-field">{race.horses.map((name,id)=><strong key={id}>{horseLabel(id,name)}</strong>)}</div>:race.spectating?<p>You’re in! Watch this race, then join the next automatically.</p>:<PrivateBetting compact key={race.code+identity?.uid} race={race} member={member} draftKey={identity?.uid?'track-draft:'+identity.uid+':'+race.code:undefined} onDraftStatus={race.confirmReminders?setDraftStatus:undefined} showReminder={!auctionOpen} onWatch={watching=>act('watch',{data:{watching}})} onConfirm={bets=>act('confirm',{data:bets})}/>}</>:null}
      {!display&&isHost&&race?.members&&<details className="night-player-bets"><summary>Players & private bets</summary>{Object.entries(race.members).map(([name,m])=><p key={name}><strong>{name}</strong> · {m.confirmed?Object.entries(m.bets||{}).filter(([,v])=>v>0).map(([id,value])=>horseLabel(id,race.horses?.[id])+' — '+number(value)).join(' · '):'No confirmed bets'}</p>)}</details>}
      {!display&&(race?.finished||night.closed)&&<details className="night-ticket-history"><summary>Earlier prize tickets</summary><NightTickets key={'tickets-'+race?.code} api={api} code={code} refresh={refresh} onError={setError} excludeCode={race?.finished?race.code:undefined}/></details>} {night.closed&&<p className="night-status">Thanks for racing.{!display&&' Your prize tickets remain available here.'}</p>}
      </>}
    </>}
  </main></div>;
}
