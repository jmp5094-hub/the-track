import {raceTheme} from '../../functions/race-theme.mjs';
import './race-theme.css';

export function ThemeBadge({theme}){
  if(raceTheme(theme)==='3d')return <span className="race-theme-badge is-3d">3D</span>;
  return raceTheme(theme)==='christmas'?<span className="race-theme-badge"><svg viewBox="0 0 20 24" aria-hidden="true"><path d="m10 1 6 8h-3l5 7h-5l5 5H2l5-5H2l5-7H4z" fill="currentColor"/><path d="M9 21h2v3H9z" fill="#d6b46c"/></svg>Christmas</span>:null;
}
export function HolidayTrim({theme,scenery=true}){
  if(raceTheme(theme)!=='christmas')return null;
  return <><div className="christmas-trim" aria-hidden="true"><svg viewBox="0 0 1200 36" preserveAspectRatio="none"><path d="M0 3 Q150 22 300 3 T600 3 T900 3 T1200 3" fill="none" stroke="#375d3d" strokeWidth="9"/><path d="M0 1 Q150 18 300 1 T600 1 T900 1 T1200 1" fill="none" stroke="#e6e8ce" strokeOpacity=".7" strokeWidth="2"/>{Array.from({length:32},(_,i)=>{const x=18+i*37.5,y=4+8*Math.abs(Math.sin(x/300*Math.PI));return <g key={i} transform={`translate(${x} ${y})`}><path d="m-8-1 8 5 8-5M0 0v7" stroke="#829465" strokeWidth="2"/><ellipse cy="13" rx="5" ry="7" fill={['#fce0a0','#d98c75','#f7cb78','#a7c39b'][i%4]}/><ellipse cx="-1" cy="11" rx="1.5" ry="3" fill="#fff6d5" opacity=".8"/></g>;})}{[150,450,750,1050].map(x=><g key={x} transform={`translate(${x} 6)`}><path d="M0 0C-22-12-29 9-7 10l-6 16 11-5L0 6l3 15 11 5-7-16C29 9 22-12 0 0" fill="#a74442" stroke="#d9b478" strokeWidth="1"/><circle r="4" cy="4" fill="#e5c586"/></g>)}</svg></div>{scenery&&<div className="christmas-scenery" aria-hidden="true"><div className="christmas-snowfall">{Array.from({length:20},(_,i)=><i key={i} style={{'--x':((i*47)%101)+'%','--rest-y':((i*29)%100)+'%','--delay':(-i*2.7)+'s','--duration':(18+i%7*2)+'s','--size':(2+i%3)+'px','--drift':(i%2?-22:26)+'px'}}/>)}</div></div>}</>;
}
export function ThemePreview({theme}){
  if(raceTheme(theme)==='3d')return <figure className="race-3d-preview"><img src="/broadcast/race-3d-preview.jpg" width="960" height="400" alt="Six racehorses galloping toward the finish in the 3D style"/><figcaption>Full-gallop 3D racing on the host screen. Standard races only.</figcaption></figure>;
  if(raceTheme(theme)!=='christmas')return null;
  return <div className="christmas-preview"><HolidayTrim theme={theme} scenery={false}/><svg className="christmas-preview-art" viewBox="0 0 110 90" aria-hidden="true"><path d="m24 7 17 25H30l17 24H34l18 22H0l18-22H5l17-24H11z" fill="#497152"/><path d="m24 7 12 18-12-4-11 4zm0 30 15 16-15-4-14 4z" fill="#eff0dd"/><path d="m76 26 22 39H54z" fill="#a63438"/><path d="M54 66h45v10H54z" fill="#fff3dc"/><circle cx="76" cy="25" r="6" fill="#fff3dc"/><circle cx="23" cy="43" r="3" fill="#eac26e"/><circle cx="33" cy="64" r="3" fill="#ce4e44"/><circle cx="14" cy="66" r="3" fill="#eac26e"/></svg><div><ThemeBadge theme={theme}/><strong>Christmas at The Track</strong><p>Snowy rails, glowing garlands and festive hats. A little Christmas from your first ticket to the winner’s circle.</p></div></div>;
}
