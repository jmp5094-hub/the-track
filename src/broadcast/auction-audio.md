# Private auction audio

Sixteen short auction phrases use the existing David Wolfe Radio Announcer voice (`mR1dRpBxfiThJHgub8nr`), generated through ElevenLabs on November 30, 2026. Flow: `rfTYEUDY2RQ1Lqy5RkmH`; selected speech generation: `n3AlwiUNDgKo0rulNii9`. The generated source was aligned to word timestamps, cut with short edge fades and normalized to -17 LUFS / -2 dBTP. `voice-auction.json` indexes `auction-calls.mp3`.

The short gavel comes from generation `kY1Rag5zHGF33nIcakSr`, normalized to -23 LUFS / -7 dBTP. It uses the existing effects bus and is omitted in the Caller only mix.

Only HostNightRoom owns the auction caller. Guest phones and the separate display projection stay silent. Player names remain visible on screen; the caller reads current bid amounts using the existing number clips. No private identities, live bids or ticket details are sent to a voice service during play.

The pure caller policy coalesces rapid bid changes, cancels outdated bid/closing calls, resets closing calls after a late extension and waits for the authoritative result before announcing a sale. It never queues missed calls during mute or a disconnected session. Large amounts that cannot fit in the result hold fall back to the short sold call; live bid calls never stop at an unfinished numeric prefix. Field introduction is one short call alongside the owner board, with no extra countdown or delay before betting or race start.

Audio uses the site's shared Web Audio voice/effects buses, saved mute/mix preferences and music ducking. Existing race countdown, bugle, gunshot and race commentary retain control when the host starts the race.
