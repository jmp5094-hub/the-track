export const RACE_THEMES=Object.freeze({classic:'Classic',christmas:'Christmas'});
export const raceTheme=value=>value==='christmas'?'christmas':'classic';
export function validateRaceTheme(value){
  if(value!==undefined&&(typeof value!=='string'||!Object.hasOwn(RACE_THEMES,value)))throw Object.assign(Error('Choose a valid race theme'),{code:'invalid-argument'});
  return raceTheme(value);
}
