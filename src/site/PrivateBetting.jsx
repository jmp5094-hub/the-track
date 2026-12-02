import {HorsePortrait} from './HorsePortrait';
import {useRef,useState} from 'react';
import {horseLabel} from '../data/horse-label.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import './race-night.css';
import {WinnerCircle} from '../broadcast/WinnerCircle';
import {PrivateFinishShow} from './PrivateFinishShow';
const amount=value=>Number(value||0).toLocaleString('en-US',{maximumFractionDigits:2});
export function PrivateBetting({race,member,onConfirm,onWatch,disabled=false,compact=false}){
  const [selected,setSelected]=useState(0),[placed,setPlaced]=useState(()=>({...member?.bets}));const amountInput=useRef(null);
  const [draft,setDraft]=useState(()=>({...member?.bets})),[editing,setEditing]=useState(!member?.confirmed),[pending,setPending]=useState(false),[error,setError]=useState('');const busy=useRef(false);
  const ticket=compact?placed:draft,total=Object.values(ticket).reduce((n,v)=>n+(Number(v)||0),0),locked=disabled||race.started;
  const unplaced=Array.from({length:6},(_,id)=>id).filter(id=>Number(draft[id]||0)!==Number(placed[id]||0));
  const selectedAmount=Number(draft[selected]||0),canPlace=Number.isFinite(selectedAmount)&&selectedAmount>0&&selectedAmount<=1000000&&Math.abs(selectedAmount*100-Math.round(selectedAmount*100))<1e-7&&unplaced.includes(selected);
  const update=(id,value)=>setDraft(previous=>({...previous,[id]:value}));
  const place=()=>{if(pending||locked||!canPlace)return;setPlaced(previous=>({...previous,[selected]:selectedAmount}));setError('');amountInput.current?.blur();};
  const clear=()=>{if(pending||locked)return;update(selected,'');setPlaced(previous=>{const next={...previous};delete next[selected];return next;});setError('');};
  const confirm=async e=>{e.preventDefault();if(busy.current||locked||total<=0)return;if(compact&&unplaced.length){setSelected(unplaced[0]);setError(`Place or clear bet #${unplaced[0]+1} before confirming.`);return;}if(compact)document.activeElement?.blur();busy.current=true;setPending(true);setError('');try{await onConfirm(ticket);setEditing(false);}catch(e){setError(e.message);}finally{busy.current=false;setPending(false);}};
  const watch=async watching=>{if(busy.current)return;busy.current=true;setPending(true);setError('');try{await onWatch(watching);setDraft({});setPlaced({});}catch(e){setError(e.message);}finally{busy.current=false;setPending(false);}};
  if(member?.watching&&!locked)return <section className="night-ticket-summary" data-race-theme={race.theme} aria-label="Ready without bets"><p className="track-kicker">✓ You’re ready</p><h2>Watching this race.</h2><p>You have no bets placed. You can still take part in the horse auction.</p><button className="track-secondary" disabled={pending} onClick={()=>watch(false)}>Place bets instead</button>{error&&<p role="alert">{error}</p>}</section>;
  if(member?.confirmed&&!editing)return <section className="night-ticket-summary" data-race-theme={race.theme} aria-label="Your confirmed bets"><p className="track-kicker">✓ Your bets are confirmed</p><h2>You’re backing {Object.keys(member.bets||{}).filter(id=>member.bets[id]>0).map(id=>'#'+(Number(id)+1)).join(' and ')}.</h2><div>{Object.entries(member.bets||{}).filter(([,v])=>v>0).map(([id,value])=><p key={id}><HorsePortrait race={race} id={Number(id)}/><strong>{horseLabel(id,race.horses?.[id])}</strong><span>{amount(value)}</span></p>)}</div><p>Total <strong>{amount(member.pot)}</strong> · Look up at the TV!</p>{!locked&&<button className="track-secondary" onClick={()=>{setDraft({...member.bets});setPlaced({...member.bets});setError('');setEditing(true);}}>Edit my bets</button>}</section>;
  if(locked)return <p className="night-status">Betting is closed. Enjoy the race.</p>;
  if(compact)return <form className="night-betting night-betting-compact" data-race-theme={race.theme} onSubmit={confirm} aria-label="Place your bets">
    <header className="night-bet-heading"><p role={error?'alert':undefined} className={error?'night-bet-error':undefined}>{error||'Place each bet, then confirm all.'}</p>{onWatch&&!member?.confirmed&&<button type="button" className="track-secondary" disabled={pending} onClick={()=>watch(true)}>Just watching</button>}</header>
    <div className="night-bet-picks" role="group" aria-label="Choose a horse">
      {Array.from({length:6},(_,id)=><button type="button" key={id} className={'night-horse-card night-bet-pick'+(Number(placed[id])>0?' is-backed':'')+(selected===id?' is-selected':'')} style={{'--silk':SILKS[id]}} aria-pressed={selected===id} aria-label={'Choose '+horseLabel(id,race.horses?.[id])+', placed '+amount(placed[id])+(unplaced.includes(id)?', unplaced changes':'')} disabled={pending} onClick={()=>setSelected(id)}>
        <HorsePortrait race={race} id={id}/><span className="night-bet-name" title={horseLabel(id,race.horses?.[id])}>{horseLabel(id,race.horses?.[id])}</span><strong>{Number(placed[id])>0?'✓ '+amount(placed[id])+' placed':unplaced.includes(id)?amount(draft[id])+' not placed':'No bet'}{Number(placed[id])>0&&unplaced.includes(id)&&<small>Unplaced change</small>}</strong>
      </button>)}
    </div>
    <div className="night-bet-editor" style={{'--silk':SILKS[selected]}}>
      <label><span>Bet on <strong title={horseLabel(selected,race.horses?.[selected])}>{horseLabel(selected,race.horses?.[selected])}</strong></span><input ref={amountInput} aria-label={'Bet on '+horseLabel(selected,race.horses?.[selected])} type="number" inputMode="decimal" min="0" max="1000000" step="0.01" value={draft[selected]??''} placeholder="0" disabled={pending} onChange={e=>update(selected,e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();place();}}}/></label>
      <div className="night-bet-add-row"><div className="night-quick-add">{[1,5,10].map(value=><button type="button" key={value} disabled={pending} aria-label={`Add ${value} to horse #${selected+1}`} onClick={()=>update(selected,Math.round(((Number(draft[selected])||0)+value)*100)/100)}>+{value}</button>)}<button type="button" aria-label={'Clear horse #'+(selected+1)} disabled={pending||(!draft[selected]&&!placed[selected])} onClick={clear}>Clear</button></div><button type="button" className="track-primary night-place-bet" disabled={pending||!canPlace} onClick={place}>{Number(placed[selected])>0?(unplaced.includes(selected)?'Update bet':'✓ Placed'):'Place bet'}</button></div>
    </div>
    <div className="night-confirm-bar"><span>Placed total <strong aria-live="polite">{amount(total)}</strong></span><button className="track-primary" disabled={pending||total<=0}>{pending?'Confirming…':'Confirm my bets'}</button></div>
  </form>;
  return <form className="night-betting" data-race-theme={race.theme} onSubmit={confirm} aria-label="Place your bets"><p className="track-kicker">Choose your numbers</p><h2>Who are you backing?</h2>{onWatch&&!member?.confirmed&&<button type="button" className="track-secondary private-watch-button" disabled={pending} onClick={()=>watch(true)}>Ready without bets</button>}<div className="night-horse-cards">{Array.from({length:6},(_,id)=><div className={'night-horse-card'+(Number(draft[id])>0?' is-backed':'')} key={id} style={{'--silk':SILKS[id]}}><div className="night-horse-title"><HorsePortrait race={race} id={id}/><strong>{horseLabel(id,race.horses?.[id])}</strong></div><label>Amount<input aria-label={'Bet on '+horseLabel(id,race.horses?.[id])} type="number" inputMode="decimal" min="0" max="1000000" step="0.01" value={draft[id]??''} placeholder="0" disabled={pending} onChange={e=>update(id,e.target.value)}/></label><div className="night-quick-add">{[1,5,10].map(value=><button type="button" key={value} disabled={pending} aria-label={`Add ${value} to horse #${id+1}`} onClick={()=>update(id,Math.round(((Number(draft[id])||0)+value)*100)/100)}>+{value}</button>)}<button type="button" aria-label={'Clear horse #'+(id+1)} disabled={pending||!draft[id]} onClick={()=>update(id,'')}>Clear</button></div></div>)}</div><div className="night-confirm-bar"><span>Your total <strong>{amount(total)}</strong></span><button className="track-primary" disabled={pending||total<=0}>{pending?'Confirming…':'Confirm my bets'}</button></div>{error&&<p role="alert">{error}</p>}</form>;
}
export function PrivateCelebration({race,result,display=false}){
  const won=!display&&Number(result?.payout)>0,winner=race.winner;
  if(display&&race.isHost===true)return <PrivateFinishShow key={race.code||race.id||race.name+'-'+winner} race={race}/>;
  return <WinnerCircle race={race} announce={race.isHost===true} winner={winner} name={race.horses?.[winner]} raceName={race.name} theme={race.theme} compact={!display}
    owner={race.entryMode==='auction'?race.auction?.owners?.[winner]?.username:undefined}
    label={won?'Your winning celebration':'Race winner'}>
    {won&&<><p><strong>Your ticket won!</strong></p><p>Your prize <strong>{amount(result.payout)}</strong></p><small>Show your winning ticket to the host below.</small></>}
  </WinnerCircle>;
}
