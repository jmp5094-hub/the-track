import {getCache} from '@vercel/functions';
import {createWinnerCommentary} from '../server/winner-commentary.mjs';

export const config={maxDuration:60};
export default createWinnerCommentary({cache:getCache({namespace:'the-track-winner-voice-v1'})});
