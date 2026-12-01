import {createAudioManager} from './audio-manager.mjs';
import {loadAnnouncer} from './announcer';
let storage;try{storage=window.localStorage;}catch{}
export const raceAudio=createAudioManager({storage,
  createContext:()=>{const Audio=window.AudioContext||window.webkitAudioContext;return Audio?new Audio():null;},
  loadBuffer:loadAnnouncer,visible:()=>document.visibilityState!=='hidden',
  setSession:()=>{try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}}});
// Saved 'on' is intent, not proof of an unlocked iPhone audio session.
const gesture=event=>{if(!event.target?.closest?.('.track-sound-toggle'))raceAudio.recover();};
// Capture the actual tap before React transitions or native confirmation dialogs.
window.addEventListener('click',gesture,{passive:true,capture:true});window.addEventListener('keydown',gesture,{capture:true});
window.addEventListener('touchend',gesture,{passive:true,capture:true});window.addEventListener('pointerup',gesture,{passive:true,capture:true});
document.addEventListener('visibilitychange',raceAudio.visibilityChanged);
window.addEventListener('pageshow',raceAudio.visibilityChanged);
// Some mobile app switches omit visibilitychange. A blur/focus pair is a backup;
// if visibility recovery already replaced the context, do not replace it twice.
let blurredGeneration=null;
window.addEventListener('blur',()=>{blurredGeneration=raceAudio.getSnapshot().generation;});
window.addEventListener('focus',()=>{
  if(blurredGeneration===raceAudio.getSnapshot().generation&&document.visibilityState!=='hidden')raceAudio.background();
  blurredGeneration=null;raceAudio.visibilityChanged();
});
window.addEventListener('pagehide',raceAudio.background);
document.addEventListener('freeze',raceAudio.background);
document.addEventListener('resume',raceAudio.visibilityChanged);
window.addEventListener('storage',event=>{if(event.key==='track-audio-v2'||event.key===null)raceAudio.reloadPreferences();});
