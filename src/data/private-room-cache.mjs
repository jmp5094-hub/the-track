// Private responses stay in memory, scoped to a single authenticated session.
export function createPrivateRoomCache(currentUid) {
  let owner=null,rooms={};
  return {
    clear(){owner=null;rooms={};},
    get(){return owner&&owner===currentUid()?rooms:{};},
    set(next,uid){if(uid&&uid===currentUid()){owner=uid;rooms=next;}}
  };
}
