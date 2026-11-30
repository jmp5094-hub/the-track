// Remember what was actually heard, not every line in a precomputed race.
// Each race keeps a stable palette through rerenders, mute/unmute and replay.
const KEY='track-caller-memory-v1';
export function commentarySeed(value){let n=2166136261;for(const c of String(value))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;}
export function createCommentaryMemory(storage){
  let recent=[],palettes=new Map();
  try{const saved=JSON.parse(storage?.getItem(KEY));if(Array.isArray(saved?.recent))recent=saved.recent.filter(k=>typeof k==='string').slice(-32);
    if(Array.isArray(saved?.palettes))palettes=new Map(saved.palettes.slice(-16).filter(([id,p])=>typeof id==='string'&&Array.isArray(p?.recent)&&Number.isFinite(p.seed)));}catch{}
  const save=()=>{try{storage?.setItem(KEY,JSON.stringify({recent,palettes:[...palettes]}));}catch{}};
  return {
    forRace(id){id=String(id);if(!palettes.has(id)){palettes.set(id,{seed:commentarySeed(id),recent:[...recent]});if(palettes.size>16)palettes.delete(palettes.keys().next().value);save();}return palettes.get(id);},
    heard(key){recent=recent.filter(k=>k!==key);recent.push(key);recent=recent.slice(-32);save();},
  };
}
