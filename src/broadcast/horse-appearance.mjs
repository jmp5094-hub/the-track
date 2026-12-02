// Visual identity only. Never used by the dice, movement or settlement engine.
export const COATS = [
  ['Bay','#98522f','#261c18','solid'],
  ['Chestnut','#b66a3c','#874322','solid'],
  ['Flaxen chestnut','#a95830','#e2c48b','solid'],
  ['Black','#38383b','#1f2024','solid'],
  ['Silver grey','#b7bab8','#707678','dapple'],
  ['Palomino','#c5a36a','#f1dfb4','solid'],
  ['Buckskin','#b49b73','#272320','solid'],
  ['Seal brown','#594137','#2a2423','solid'],
  ['Bay pinto','#925033','#292120','patches'],
  ['Chestnut pinto','#b77246','#cdaf7f','patches'],
  ['Appaloosa','#d8d2bc','#5a5147','spots'],
  ['Blanket appaloosa','#9f6545','#332b26','blanket'],
  ['Blue roan','#737c80','#30373c','roan'],
  ['Red roan','#a7796b','#6b4131','roan'],
  ['Cremello','#d9c9a9','#eee0c3','solid'],
  ['Steel grey','#747d82','#41484c','dapple'],
];

export function appearanceKey(race={}){
  return String(race._privateCode||race.code||race.id||race.name||'the-track').replace(/^private_/,'');
}
export function appearanceHash(text){
  let seed=2166136261;
  for(const char of String(text)){seed^=char.charCodeAt(0);seed=Math.imul(seed,16777619);}
  return seed>>>0;
}
export function horseAppearances(key){
  const privateRound=/^([A-Z2-9]{6})(?:-(\d+))?$/.exec(String(key));
  let state=appearanceHash(key)||1;
  const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296;};
  const order=COATS.map((_,i)=>i);
  // A shuffled stable deck, advanced six places per round, makes adjacent
  // private fields completely different. Markings still use the round seed.
  if(privateRound)state=appearanceHash(privateRound[1])||1;
  for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  const offset=privateRound?((Number(privateRound[2]||1)-1)*6)%order.length:0;
  const chosen=Array.from({length:6},(_,i)=>order[(offset+i)%order.length]);
  if(privateRound){state=appearanceHash(key)||1;for(let i=5;i>0;i--){const j=Math.floor(random()*(i+1));[chosen[i],chosen[j]]=[chosen[j],chosen[i]];}}
  return chosen.map(index=>{
    const [name,body,mane,pattern]=COATS[index];
    return {name,body,mane,pattern,seed:Math.floor(random()*100000),face:Math.floor(random()*4),
      socks:Array.from({length:4},()=>random()<.48?0:.08+random()*.25),
      marks:Array.from({length:pattern==='patches'?7:28},()=>({x:(random()-.5)*.4,y:-.1+random()*.54,z:-.85+random()*1.35,r:.035+random()*.055}))};
  });
}

const smooth=(a,b,v)=>{const x=Math.max(0,Math.min(1,(v-a)/(b-a)));return x*x*(3-2*x);};
// Positions are in the GLB's undeformed mesh space: markings follow the skin.
export function coatMark(profile,x,y,z){
  let white=0,dark=0;
  const leg=(z>-.2?0:2)+(x>0?0:1),sock=profile.socks[leg];
  if(sock)white=Math.max(white,1-smooth(-.74+sock-.015,-.74+sock+.015,y));
  if(z>.72&&y>.23&&y<.68){
    const width=profile.face===1?.024:profile.face===2?.052:profile.face===3?.065:0;
    const face=width?(1-smooth(width*.65,width,Math.abs(x+.006*Math.sin(y*35)))):0;
    white=Math.max(white,face*smooth(.75,.83,z)*(profile.face===3?1-smooth(.08,.13,Math.abs(y-.53)):1));
  }
  if(y>-.25&&z<.65){
    if(profile.pattern==='patches'){
      for(const m of profile.marks){const d=((x-m.x)/.28)**2+((y-m.y)/.27)**2+((z-m.z)/.27)**2;white=Math.max(white,1-smooth(.72,1,d));}
    }
    if(profile.pattern==='spots'||profile.pattern==='blanket'){
      const blanket=profile.pattern==='blanket'?1-smooth(-.2,.08,z+.035*Math.sin(y*35)):1;
      if(profile.pattern==='blanket')white=Math.max(white,blanket);
      for(const m of profile.marks){const d=((x-m.x)/(m.r*1.5))**2+((y-m.y)/m.r)**2+((z-m.z)/m.r)**2;dark=Math.max(dark,(1-smooth(.5,1,d))*blanket);}
    }
    if(profile.pattern==='dapple'||profile.pattern==='roan'){
      const grain=(Math.sin(x*91+profile.seed)*Math.sin(y*74+z*26)*Math.sin(z*87-y*13)+1)/2;
      white=Math.max(white,(profile.pattern==='dapple'?smooth(.62,.9,grain)*.38:grain*.21));
    }
  }
  return {white,dark};
}
