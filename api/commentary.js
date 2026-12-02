import {getCache} from '@vercel/functions';

export const config={maxDuration:60};
let handler;
export default async function commentary(req,res){
  handler??=import('../server/winner-commentary.mjs').then(({createWinnerCommentary})=>createWinnerCommentary({cache:getCache({namespace:'the-track-winner-voice-v1'})}));
  return (await handler)(req,res);
}
