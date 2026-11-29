import {raceTheme} from '../../functions/race-theme.mjs';
import './race-theme.css';

export function ThemeBadge({theme}){
  return raceTheme(theme)==='christmas'?<span className="race-theme-badge"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="m10 1 6 8h-3l5 7h-5l5 5H2l5-5H2l5-7H4z" fill="currentColor"/><path d="M9 21h2v3H9z" fill="#d6b46c"/></svg>Christmas</span>:null;
}
export function HolidayTrim({theme}){
  if(raceTheme(theme)!=='christmas')return null;
  return <div className="christmas-trim" aria-hidden="true"><svg viewBox="0 0 1200 26" preserveAspectRatio="none"><path d="M0 3 Q150 18 300 3 T600 3 T900 3 T1200 3" fill="none" stroke="#72804e" strokeWidth="2"/>{Array.from({length:32},(_,i)=>{const x=18+i*37.5,y=4+6*Math.abs(Math.sin(x/300*Math.PI));return <g key={i} transform={`translate(${x} ${y})`}><path d="M0 0v4" stroke="#344b33" strokeWidth="2"/><ellipse cy="8" rx="3" ry="4.5" fill={['#fce0a0','#d98c75','#f7cb78','#a7c39b'][i%4]}/></g>;})}</svg></div>;
}
export function ThemePreview({theme}){
  if(raceTheme(theme)!=='christmas')return null;
  return <div className="christmas-preview"><HolidayTrim theme={theme}/><svg className="christmas-preview-art" viewBox="0 0 110 90" aria-hidden="true"><path d="m24 7 17 25H30l17 24H34l18 22H0l18-22H5l17-24H11z" fill="#497152"/><path d="m76 26 22 39H54z" fill="#a63438"/><path d="M54 66h45v10H54z" fill="#fff3dc"/><circle cx="76" cy="25" r="6" fill="#fff3dc"/><circle cx="23" cy="43" r="3" fill="#eac26e"/><circle cx="33" cy="64" r="3" fill="#ce4e44"/><circle cx="14" cy="66" r="3" fill="#eac26e"/></svg><div><ThemeBadge theme={theme}/><strong>Christmas at The Track</strong><p>Warm lights, evergreen garlands and festive hats for all six horses.</p></div></div>;
}
