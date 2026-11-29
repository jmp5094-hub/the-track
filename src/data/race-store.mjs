import {doc,runTransaction} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {createRaceStore as createStore} from '../../functions/race-store.mjs';
import {privateRaceClock} from './private-clock.mjs';
export {money,cleanTicket,priceTicket} from '../../functions/race-store.mjs';
export function createRaceStore(db,options){
  const store=createStore({ref:(collection,id)=>doc(db,collection,id),transact:fn=>runTransaction(db,fn)},options);
  const call=async(name,input)=>{
    const sent=privateRaceClock.mark();
    const result=(await httpsCallable(getFunctions(db.app),name)(input)).data;
    if(['readPrivateRooms','privateRoomAction','previewPrivateInvite','joinPrivateInvite','readRaceNight','raceNightAction'].includes(name))privateRaceClock.sync(result.serverNow,sent);
    return result;
  };
  return {...store,
    readRaceNight:async(code,view,token,before)=>call('readRaceNight',{code,view,token,before}),
    raceNightAction:async(code,action,payload={})=>call('raceNightAction',{code,action,payload}),
    bid:async(user,race,horse,amount)=>call('placeAuctionBid',{raceId:race.id,horse,amount}),
    privateRace:async(user,code,action,payload={})=>call('privateRoomAction',{code,action,payload}),
    readPrivateRooms:async()=>call('readPrivateRooms',{}),
    previewPrivateInvite:async(code,token)=>call('previewPrivateInvite',{code,token}),
    joinPrivateInvite:async(code,token,name)=>call('joinPrivateInvite',{code,token,name}),
    readPublicRaceActivity:async uid=>(await call('readPublicRaceActivity',{uid})).confirmed
  };
}
