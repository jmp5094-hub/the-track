import {useEffect} from 'react';
import {raceAudio} from './audio-session';
import {loadSoundscapeClip} from './soundscape';
import {playVictoryAudio} from './victory-audio.mjs';

export function useVictorySound(active){
  useEffect(()=>{if(active)return playVictoryAudio({audio:raceAudio,load:loadSoundscapeClip});},[active]);
}
