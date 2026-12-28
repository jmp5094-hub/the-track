import {HorsePortrait} from './HorsePortrait';
import {useEffect,useRef,useState} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import './race-night.css';
import {WinnerCircle} from '../broadcast/WinnerCircle';
import {PrivateFinishShow} from './PrivateFinishShow';
import {PrivateDialog} from './PrivateStage';
const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
const validAmount=value=>{const n=Number(value);return Number.isFinite(n)&&n>=0&&n<=1000000&&Math.abs(n*100-Math.round(n*100))<1e-7;};
function savedDraft(key){
  if(!key)return {};
  try{
    const stored=JSON.parse(localStorage.getItem(key));
    return Object.fromEntries(Object.entries(stored||{}).filter(([id,value])=>/^[0-5]$/.test(id)&&validAmount(value)&&Number(value)>0));
  }catch{return {};}
}

export function PrivateBetting({race,member,onConfirm,onWatch,disabled=false,compact=false,bettorName,draftKey,onDraftStatus,showReminder=true}){
  const [selected,setSelected]=useState(0);
  const [draft,setDraft]=useState(()=>({...member?.bets,...(!member?.confirmed?savedDraft(draftKey):{})})),[editing,setEditing]=useState(!member?.confirmed),[pending,setPending]=useState(false),[error,setError]=useState('');const busy=useRef(false);
  const draftTouched=useRef(false);
  const [dismissedReminder,setDismissedReminder]=useState(null);
  const invalidId=Object.keys(draft).find(id=>!validAmount(draft[id]));
  const total=Object.values(draft).reduce((sum,value)=>sum+(validAmount(value)?Number(value):0),0),locked=disabled||race.started;
  const canConfirm=invalidId===undefined&&total>0;
  const draftPending=total>0;
  useEffect(()=>{
    if(!draftKey)return;
    try{
      if(locked||member?.confirmed||member?.watching||!draftPending)localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey,JSON.stringify(draft));
    }catch{}
  },[draftKey,draft,locked,member?.confirmed,member?.watching,draftPending]);
  useEffect(()=>{
    if(!onDraftStatus||locked||member?.confirmed||member?.watching||(!draftPending&&!draftTouched.current)||Boolean(member?.draftPending)===draftPending)return;
    let retry,active=true;
    const timer=setTimeout(()=>{
      onDraftStatus(draftPending).catch(error=>{
        if(active&&error.code==='functions/unavailable')retry=setTimeout(()=>onDraftStatus(draftPending).catch(()=>{}),1000);
      });
    },300);
    return()=>{active=false;clearTimeout(timer);clearTimeout(retry);};
  },[onDraftStatus,locked,member?.confirmed,member?.watching,member?.draftPending,draftPending]);
  const feedback=error||(invalidId!==undefined?`Check #${Number(invalidId)+1}: enter 0–1,000,000, with up to 2 decimals.`:'');
  const update=(id,value)=>{if(busy.current||locked)return;draftTouched.current=true;setDraft(previous=>({...previous,[id]:value}));setError('');};
  const finishTyping=e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}};
  const confirm=async e=>{e.preventDefault();if(busy.current||locked||!canConfirm)return;document.activeElement?.blur();const ticket=Object.fromEntries(Object.entries(draft).filter(([,value])=>Number(value)>0).map(([id,value])=>[id,Number(value)]));busy.current=true;setPending(true);setError('');try{await onConfirm(ticket);setEditing(false);}catch(e){setError(e.message);}finally{busy.current=false;setPending(false);}};
  const watch=async watching=>{if(busy.current)return;busy.current=true;setPending(true);setError('');try{await onWatch(watching);setDraft({});}catch(e){setError(e.message);}finally{busy.current=false;setPending(false);}};
  if(member?.watching&&!locked)return <section className="night-ticket-summary" data-race-theme={race.theme} aria-label="Ready without bets"><p className="track-kicker">{bettorName?bettorName+' is ready':'✓ You’re ready'}</p><h2>{bettorName?bettorName+' is watching.':'Watching this race.'}</h2><p>{bettorName?'No bets placed for this race.':'You have no bets placed. You can still take part in the horse auction.'}</p><button className="track-secondary" disabled={pending} onClick={()=>watch(false)}>Place bets instead</button>{error&&<p role="alert">{error}</p>}</section>;
  if(member?.confirmed&&!editing){
    const bets=Object.entries(member.bets||{}).filter(([,value])=>value>0);
    const wagered=member.pot??bets.reduce((sum,[,value])=>sum+Number(value),0);
    return <section className="night-ticket-summary" data-race-theme={race.theme} aria-label="Your confirmed bets">
      <p className="track-kicker">{bettorName?bettorName+'’s bets are confirmed':'✓ Your bets are confirmed'}</p>
      <div className="night-wager-total"><span>Total wagered</span><strong>{amount(wagered)} <small>credits</small></strong></div>
      <h2>{bettorName?bettorName+' is backing ':'You’re backing '}{bets.map(([id])=>'#'+(Number(id)+1)).join(' and ')}.</h2>
      <div>{bets.map(([id,value])=><p key={id}><HorsePortrait race={race} id={Number(id)}/><strong>{horseLabel(id,race.horses?.[id])}</strong><span>{amount(value)}</span></p>)}</div>
      {!locked&&<button className="track-secondary" onClick={()=>{setDraft({...member.bets});setError('');setEditing(true);}}>{bettorName?'Edit bets':'Edit my bets'}</button>}
    </section>;
  }
  if(locked)return <p className="night-status">Betting is closed. Enjoy the race.</p>;
  const reminder=showReminder&&member?.confirmReminderAt&&member.confirmReminderAt!==dismissedReminder;
  const dismiss=()=>setDismissedReminder(member.confirmReminderAt);
  if(compact)return <><form className="night-betting night-betting-compact" data-race-theme={race.theme} onSubmit={confirm} aria-label="Place your bets">
    <header className="night-bet-heading"><p role={feedback?'alert':undefined} className={feedback?'night-bet-error':'night-bet-draft-note'}>{feedback||(member?.confirmed?'Changes aren’t confirmed yet.':'Your bets aren’t confirmed yet.')}</p>{onWatch&&!member?.confirmed&&<button type="button" className="track-secondary" disabled={pending} onClick={()=>watch(true)}>Just watching</button>}</header>
    <div className="night-bet-picks" role="group" aria-label="Choose a horse">
      {Array.from({length:6},(_,id)=><button type="button" key={id} className={'night-horse-card night-bet-pick'+(Number(draft[id])>0?' is-backed':'')+(selected===id?' is-selected':'')} style={{'--silk':SILKS[id]}} aria-pressed={selected===id} aria-label={'Choose '+horseLabel(id,race.horses?.[id])+(invalidId===String(id)?', check amount':', draft '+amount(draft[id]))} disabled={pending} onClick={()=>setSelected(id)}>
        <HorsePortrait race={race} id={id}/><span className="night-bet-name" title={horseLabel(id,race.horses?.[id])}>{horseLabel(id,race.horses?.[id])}</span><strong>{invalidId===String(id)?'Check amount':Number(draft[id])>0?amount(draft[id])+' selected':'No bet'}</strong>
      </button>)}
    </div>
    <div className="night-bet-editor" style={{'--silk':SILKS[selected]}}>
      <label><span>Bet on <strong title={horseLabel(selected,race.horses?.[selected])}>{horseLabel(selected,race.horses?.[selected])}</strong></span><input aria-label={'Bet on '+horseLabel(selected,race.horses?.[selected])} aria-invalid={invalidId===String(selected)||undefined} type="number" inputMode="decimal" min="0" max="1000000" step="0.01" value={draft[selected]??''} placeholder="0" disabled={pending} onChange={e=>update(selected,e.target.value)} onKeyDown={finishTyping}/></label>
      <div className="night-quick-add">{[1,5,10].map(value=><button type="button" key={value} disabled={pending} aria-label={`Add ${value} to horse #${selected+1}`} onClick={()=>update(selected,Math.round(((Number(draft[selected])||0)+value)*100)/100)}>+{value}</button>)}<button type="button" aria-label={'Clear horse #'+(selected+1)} disabled={pending||!draft[selected]} onClick={()=>update(selected,'')}>Clear</button></div>
    </div>
    <div className="night-confirm-bar"><span>Draft total <strong aria-live="polite">{invalidId===undefined?amount(total):'—'}</strong></span><button className="track-primary" disabled={pending||!canConfirm}>{pending?'Confirming…':'Confirm bets'+(canConfirm?' · '+amount(total):'')}</button></div>
  </form>{Boolean(reminder)&&<PrivateDialog title="The host is getting ready to start" onClose={dismiss}>
    <p>{canConfirm?`You have ${amount(total)} credits waiting to be confirmed.`:'Review your race ticket and confirm it before betting closes.'}</p>
    {canConfirm&&<ul>{Object.entries(draft).filter(([,value])=>Number(value)>0).map(([id,value])=><li key={id}>{horseLabel(id,race.horses?.[id])} · {amount(value)} credits</li>)}</ul>}
    {feedback&&<p role="alert">{feedback}</p>}
    {canConfirm?<button type="button" className="track-primary" disabled={pending} onClick={confirm}>{pending?'Confirming…':`Confirm ${amount(total)} credits`}</button>:<button type="button" className="cast-button" onClick={dismiss}>Back to my bets</button>}
  </PrivateDialog>}</>;
  return <form className="night-betting" data-race-theme={race.theme} onSubmit={confirm} aria-label="Place your bets"><p className="track-kicker">Choose your numbers</p><h2>{bettorName?'Who is '+bettorName+' backing?':'Who are you backing?'}</h2><p className="night-bet-draft-note">{member?.confirmed?"Changes aren’t confirmed yet.":bettorName?"These bets aren’t confirmed yet.":"Your bets aren’t confirmed yet."}</p>{onWatch&&!member?.confirmed&&<button type="button" className="track-secondary private-watch-button" disabled={pending} onClick={()=>watch(true)}>Ready without bets</button>}<div className="night-horse-cards">{Array.from({length:6},(_,id)=><div className={'night-horse-card'+(Number(draft[id])>0?' is-backed':'')} key={id} style={{'--silk':SILKS[id]}}><div className="night-horse-title"><HorsePortrait race={race} id={id}/><strong>{horseLabel(id,race.horses?.[id])}</strong></div><label>Amount<input aria-label={'Bet on '+horseLabel(id,race.horses?.[id])} type="number" inputMode="decimal" min="0" max="1000000" step="0.01" value={draft[id]??''} placeholder="0" disabled={pending} onChange={e=>update(id,e.target.value)} onKeyDown={finishTyping}/></label><div className="night-quick-add">{[1,5,10].map(value=><button type="button" key={value} disabled={pending} aria-label={`Add ${value} to horse #${id+1}`} onClick={()=>update(id,Math.round(((Number(draft[id])||0)+value)*100)/100)}>+{value}</button>)}<button type="button" aria-label={'Clear horse #'+(id+1)} disabled={pending||!draft[id]} onClick={()=>update(id,'')}>Clear</button></div></div>)}</div><div className="night-confirm-bar"><span>Draft total <strong>{invalidId===undefined?amount(total):'—'}</strong></span><button className="track-primary" disabled={pending||!canConfirm}>{pending?'Confirming…':'Confirm bets'+(canConfirm?' · '+amount(total):'')}</button></div>{feedback&&<p role="alert">{feedback}</p>}</form>;
}
export function PrivateCelebration({race,result,display=false}){
  const won=!display&&Number(result?.payout)>0&&result.won!==false,winner=race.winner;
  if(display&&race.isHost===true)return <PrivateFinishShow key={race.code||race.id||race.name+'-'+winner} race={race}/>;
  return <WinnerCircle race={race} announce={race.isHost===true} winner={winner} name={race.horses?.[winner]} raceName={race.name} theme={race.theme} compact={!display}
    owner={race.entryMode==='auction'?race.auction?.owners?.[winner]?.username:undefined}
    label={won?'Your winning celebration':'Race winner'}>
    {won&&<><p><strong>Your ticket won!</strong></p><p>Your prize <strong>{amount(result.payout)}</strong></p></>}
  </WinnerCircle>;
}
