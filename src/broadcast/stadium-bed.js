import {createStadiumAmbience} from './stadium-ambience.mjs';
import {raceAudio} from './audio-session';
import {loadSoundscapeClip} from './soundscape-assets';
export const stadiumBed=createStadiumAmbience({audio:raceAudio,load:ctx=>loadSoundscapeClip(ctx,'crowd')});
