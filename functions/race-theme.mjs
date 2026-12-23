export const RACE_THEMES=Object.freeze({classic:'Classic',christmas:'Christmas','3d':'3D'});
export const raceTheme=value=>typeof value==='string'&&Object.hasOwn(RACE_THEMES,value)?value:'classic';
// The 3D style is staged for Standard races only. Other styles cover every format.
export const themeAllows=(theme,raceType)=>raceTheme(theme)!=='3d'||raceType==='standard';
// What to draw: a stored combination that cannot be staged falls back to Classic.
export const stagedTheme=(theme,raceType)=>themeAllows(theme,raceType)?raceTheme(theme):'classic';
export function validateRaceTheme(value,raceType='standard'){
  if(value!==undefined&&(typeof value!=='string'||!Object.hasOwn(RACE_THEMES,value)))throw Object.assign(Error('Choose a valid race theme'),{code:'invalid-argument'});
  if(!themeAllows(value,raceType))throw Object.assign(Error('The 3D style is available for Standard races only'),{code:'invalid-argument'});
  return raceTheme(value);
}
