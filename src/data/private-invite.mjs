export function privateInviteRoute(url){
  const parsed=new URL(url),code=parsed.searchParams.get('join');
  if(code===null)return null;
  return {code:code.toUpperCase(),token:new URLSearchParams(parsed.hash.slice(1)).get('invite')||''};
}
export function privateInviteUrl(origin,code,token,qa=false){
  const url=new URL('/',origin);if(qa)url.searchParams.set('qa','1');url.searchParams.set('join',code);url.hash=new URLSearchParams({invite:token}).toString();return url.href;
}
