// Private responses stay in memory, scoped to a single authenticated session.
export function createPrivateRoomCache(currentUid) {
  let owner=null,rooms={};
  return {
    clear(){owner=null;rooms={};},
    get(){return owner&&owner===currentUid()?rooms:{};},
    set(next,uid){if(uid&&uid===currentUid()){
      const previous=owner===uid?rooms:{};
      // Redemption is permanent. An older in-flight poll must not revive a ticket.
      rooms=Object.fromEntries(Object.entries(next).map(([code,race])=>[code,
        previous[code]?.redemptions?{...race,redemptions:{...race.redemptions,...previous[code].redemptions}}:race
      ]));
      owner=uid;
    }}
  };
}
