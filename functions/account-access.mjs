export const isGuestRequest=request=>request.auth?.token?.firebase?.sign_in_provider==='anonymous';
export function requireAccount(request){
  if(!request.auth?.uid)throw Object.assign(Error('Sign in to continue'),{code:'unauthenticated'});
  const provider=request.auth.token?.firebase?.sign_in_provider;
  if(!provider||provider==='anonymous')throw Object.assign(Error('A registered account is required for this feature'),{code:'permission-denied'});
  return request.auth.uid;
}
