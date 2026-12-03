// The classic presentation stays available without changing race logic or audio.
// Add ?finish=classic to compare it, or VITE_CONNECTED_FINISH=off to roll back.
export function connectedFinishEnabled(){
  return import.meta.env.VITE_CONNECTED_FINISH!=='off'&&new URLSearchParams(location.search).get('finish')!=='classic';
}
let pending;
export function clearConnectedFinish(){
  if(!pending)return;
  const old=pending;pending=null;clearTimeout(old.timer);old.view.release();
}
export function offerConnectedFinish(key,view){
  clearConnectedFinish();if(!view)return;
  pending={key,view,timer:setTimeout(clearConnectedFinish,10000)};
}
export function takeConnectedFinish(key){
  if(!pending||pending.key!==key)return null;
  const {view,timer}=pending;pending=null;clearTimeout(timer);return view;
}
