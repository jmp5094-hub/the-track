import {useId,useRef,useState} from 'react';
import {PrivateBetting} from './PrivateBetting';

export function HostBettors({race,closed,pending,connected,act}){
  const id=useId(),[name,setName]=useState(''),[selected,setSelected]=useState(''),[error,setError]=useState('');
  const request=useRef(null),busy=useRef(false);
  const entries=Object.entries(race.members||{}).filter(([,member])=>member.hostManaged&&!member.removed);
  const current=entries.find(([name])=>name===selected)||entries[0],locked=closed||race.started||race.finished;
  const add=async event=>{
    event.preventDefault();if(busy.current||locked||!connected)return;
    busy.current=true;setError('');
    const normalized=name.normalize('NFKC').trim().replace(/\s+/g,' ');
    if(request.current?.name!==normalized)request.current={name:normalized,requestId:crypto.randomUUID()};
    try{await act('manualAdd',{data:request.current});setSelected(normalized);setName('');request.current=null;}
    catch(error){setError(error.message);}finally{busy.current=false;}
  };
  return <section className="host-bettors" aria-labelledby={id}>
    <h2 id={id}>Bettors without phones</h2>
    <p>Add a family member and enter their bets here. They stay in the room for the next race; each race starts with fresh bets.</p>
    {!locked&&<form className="host-bettor-add" onSubmit={add}><label htmlFor={id+'-name'}>Bettor’s name<input id={id+'-name'} value={name} onChange={event=>setName(event.target.value)} required minLength={2} maxLength={30} autoComplete="off" placeholder="e.g. Grandma" disabled={pending||!connected}/></label><button className="track-primary" disabled={pending||!connected||name.trim().length<2}>Add bettor</button></form>}
    {error&&<p role="alert">{error}</p>}
    {current?<><label className="host-bettor-select">Manage bets for<select value={current[0]} disabled={pending} onChange={event=>{setSelected(event.target.value);setError('');}}>{entries.map(([name,member])=><option key={name} value={name}>{name}{member.confirmed?' · Confirmed':member.watching?' · Watching':' · No bets yet'}</option>)}</select></label>
      <div className="host-bettor-ticket"><p className="track-kicker">Entering for {current[0]}</p><PrivateBetting key={race.code+'-'+current[0]} race={race} member={current[1]} bettorName={current[0]} disabled={locked||!connected} onConfirm={bets=>act('manualConfirm',{data:{memberName:current[0],bets}})} onWatch={watching=>act('manualWatch',{data:{memberName:current[0],watching}})}/></div>
      {race.finished&&<p>Find wins, losses and prize redemption in Bets &amp; results and Prize tickets.</p>}
    </>:<p>No host-entered bettors yet.</p>}
  </section>;
}
