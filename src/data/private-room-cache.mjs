// Private responses stay in memory, scoped to a single authenticated session.
export function createPrivateRoomCache(currentUid) {
  let owner=null,rooms={},removed=new Set();
  return {
    clear(){owner=null;rooms={};removed=new Set();},
    get(){return owner&&owner===currentUid()?rooms:{};},
    remove(code,uid){if(uid&&uid===currentUid()){if(owner!==uid){owner=uid;rooms={};removed=new Set();}removed.add(code);const next={...rooms};delete next[code];rooms=next;}},
    set(next,uid){if(uid&&uid===currentUid()){
      const previous=owner===uid?rooms:{};
      if(owner!==uid)removed=new Set();
      // Redemption is permanent. An older in-flight poll must not revive a ticket.
      rooms=Object.fromEntries(Object.entries(next).filter(([code])=>!removed.has(code)).map(([code,race])=>[code,
        previous[code]?.redemptions?{...race,redemptions:{...race.redemptions,...previous[code].redemptions}}:race
      ]));
      owner=uid;
    }}
  };
}
