// Safe for the shared screen: names and participation state, never entries.
export function privateReadiness(race){
  const players=Object.entries(race?.members||{}).map(([name,member])=>({name,state:member.confirmed?'ready':member.watching?'watching':'choosing'}));
  return {players,total:players.length,ready:players.filter(p=>p.state==='ready').length,watching:players.filter(p=>p.state==='watching').length,waiting:players.filter(p=>p.state==='choosing').length};
}
