// Only one finish can own the screen. Stale readiness/cleanup callbacks from
// the previous race must never remove a new race's handoff.
export function createFinishHandoff({schedule=setTimeout,cancel=clearTimeout,defer=queueMicrotask}={}){
  let current=null;
  function clear(key){
    if(!current||(key!==undefined&&key!==current.key))return;
    const entry=current;current=null;cancel(entry.timer);entry.layer.dispose();
  }
  function begin(key,layer){
    clear();const entry={key,layer,owner:null,ready:false};current=entry;
    entry.timer=schedule(()=>{if(current===entry)clear();},12000);
  }
  function claim(key){
    const entry=current;
    if(!entry||entry.key!==key)return {ready(){},release(){}};
    const owner=Symbol('finish-view');entry.owner=owner;
    return {
      ready(){
        if(current!==entry||entry.owner!==owner||entry.ready)return;
        entry.ready=true;cancel(entry.timer);
        let duration;try{duration=entry.layer.fade();}catch{clear();return;}
        entry.timer=schedule(()=>{if(current===entry)clear();},duration+40);
      },
      release(){defer(()=>{if(current===entry&&entry.owner===owner)clear();});},
    };
  }
  return {begin,claim,clear};
}
