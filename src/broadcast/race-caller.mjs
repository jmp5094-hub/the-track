export const CALL_GAP=.18;
export const CALL_LATE=.28;
// Never seek into a word to catch up with the picture. A late optional call is
// discarded; a current call retries briefly while the previous sentence ends.
export function playRaceCall(manager,buffer,cue,time,speed=1){
  const late=time-cue.time;
  if(late<0||late>CALL_LATE||time+cue.duration>(cue.deadline??Infinity))return null;
  return manager.playVoice(buffer,{offset:cue.offset,duration:cue.duration,speed,interrupt:false});
}
