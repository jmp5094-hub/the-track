import {useEffect,useMemo,useState} from 'react';
import {appearanceKey,horseAppearances} from '../broadcast/horse-appearance.mjs';
import {raceTheme} from '../../functions/race-theme.mjs';
import {SILKS} from '../broadcast/playback.mjs';
import './horse-portrait.css';

export function HorsePortrait({race,id,size,className=''}){
  const key=appearanceKey(race),theme=raceTheme(race?.theme),identity=key+'|'+theme;
  const field=useMemo(()=>horseAppearances(key),[key]),profile=field[id];
  const [portraits,setPortraits]=useState(null);
  useEffect(()=>{
    let active=true;
    import('../broadcast/horse-portraits').then(({horsePortraits})=>horsePortraits(key,theme)).then(images=>{if(active)setPortraits({identity,images});}).catch(()=>{});
    return()=>{active=false;};
  },[key,theme,identity]);
  if(!profile)return null;
  const src=portraits?.identity===identity?portraits.images[id]:null;
  return <span className={'horse-portrait '+className} aria-hidden="true" data-horse-id={id} data-coat={profile.name} data-appearance-key={key} style={{'--silk':SILKS[id],...(size?{'--portrait-size':size+'px'}:{})}}>
    {src?<img src={src} alt="" width="144" height="144" draggable="false"/>:<svg viewBox="0 0 100 100"><path d="M16 96 28 44 40 26 42 7 53 24 66 14 70 35 88 58 79 72 63 65 58 96Z" fill={profile.body}/><path d="m18 96 8-55 13-18 4-16 5 20-13 23-7 46z" fill={profile.mane}/><path d="m52 32 18 29" stroke="#eae0ca" strokeWidth={profile.face===2?6:profile.face?3:0}/><circle cx="65" cy="44" r="2.5" fill="#17231b"/></svg>}
    <i className="horse-portrait-number">{Number(id)+1}</i>
  </span>;
}
