import {doc,runTransaction} from 'firebase/firestore';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {createRaceStore as createStore} from '../../functions/race-store.mjs';
export {money,cleanTicket,priceTicket} from '../../functions/race-store.mjs';
export function createRaceStore(db,options){
  const store=createStore({ref:(collection,id)=>doc(db,collection,id),transact:fn=>runTransaction(db,fn)},options);
  const call=async(name,input)=>(await httpsCallable(getFunctions(db.app),name)(input)).data;
  return {...store,
    bid:async(user,race,horse,amount)=>call('placeAuctionBid',{raceId:race.id,horse,amount}),
    privateRace:async(user,code,action,payload={})=>call('privateRoomAction',{code,action,payload}),
    readPrivateRooms:async()=>call('readPrivateRooms',{}),
    readPublicRaceActivity:async uid=>(await call('readPublicRaceActivity',{uid})).confirmed
  };
}
