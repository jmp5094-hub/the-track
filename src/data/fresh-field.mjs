// A new setup never inherits last round's runners. Hosts may still edit names.
export function freshHorseNames(makeHorses,previous=[],seed=globalThis.crypto.randomUUID()){
  const used=new Set(previous.map(name=>String(name).trim().toLowerCase())),names=[];
  for(let attempt=0;attempt<100&&names.length<6;attempt++){
    for(const name of makeHorses(seed+'-'+attempt)){
      const value=String(name).trim(),key=value.toLowerCase();
      if(value&&!used.has(key)){used.add(key);names.push(value);if(names.length===6)break;}
    }
  }
  // Bounded fallback for unusually small/custom name generators.
  for(let n=1;names.length<6;n++){
    const name=`Newcomer ${seed.slice(0,4)} ${n}`;
    if(!used.has(name.toLowerCase())){used.add(name.toLowerCase());names.push(name);}
  }
  return names;
}
