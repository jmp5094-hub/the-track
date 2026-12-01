import {useEffect} from 'react';
import {raceAudio} from './audio-session';
import {preloadSoundscape} from './soundscape';

let scenePreparation;
export function prepareRace({scene=true,sound=true}={}){
  if(scene){scenePreparation??=import('./track-view').then(module=>module.preloadTrackView()).catch(()=>{scenePreparation=null;});}
  if(sound){preloadSoundscape();if(raceAudio.getSnapshot().enabled){raceAudio.prepare();raceAudio.load('race-insight-v1').catch(()=>{});raceAudio.load('odds-calls').catch(()=>{});}}
}
export function useRacePreparation({scene=true,sound=true}={}){
  useEffect(()=>{prepareRace({scene,sound});},[scene,sound]);
}
