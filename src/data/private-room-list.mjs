export const FINISHED_ROOM_VISIBILITY_MS=5*60*1000;

// This only controls the current-room list; saved records remain available.
export function visiblePrivateRooms(rooms,now) {
  return Object.values(rooms||{})
    .filter(race=>!race.continuationCode)
    .filter(race=>!race.finished||(Number.isFinite(race.finishedAt)&&race.finishedAt>0&&now<race.finishedAt+FINISHED_ROOM_VISIBILITY_MS))
    .sort((a,b)=>Number(Boolean(a.finished))-Number(Boolean(b.finished))||
      (b.finished?b.finishedAt:b.created||0)-(a.finished?a.finishedAt:a.created||0));
}
