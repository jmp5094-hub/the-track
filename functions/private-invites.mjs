export function guestName(value){
  if(typeof value!=='string')throw Error('Enter your name');
  const name=value.normalize('NFKC').trim().replace(/\s+/g,' ');
  if(name.length<2||name.length>30||/[\p{Cc}\p{Cf}<>]/u.test(name)||['__proto__','constructor','prototype'].includes(name.toLowerCase()))throw Error('Use a name between 2 and 30 characters');
  return name;
}
export function availableMemberName(members,name){
  const used=new Set(Object.keys(members).map(key=>key.normalize('NFKC').toLowerCase()));
  if(!used.has(name.normalize('NFKC').toLowerCase()))return name;
  for(let suffix=2;suffix<=201;suffix++){const candidate=`${name} (${suffix})`;if(!used.has(candidate.normalize('NFKC').toLowerCase()))return candidate;}
  throw Error('This race has reached its player limit');
}
export const validInviteToken=token=>typeof token==='string'&&/^[A-Za-z0-9_-]{32}$/.test(token);
