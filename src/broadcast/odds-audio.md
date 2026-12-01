# Private odds narration

`voice-odds.json` indexes `public/broadcast/audio/odds-fractional-v2.mp3` in seconds.
The loader maps the logical `odds-calls` key to this versioned asset to avoid
mixing a cached old reel with new clip offsets. The original reel remains for
already-open older clients.
The 45 source phrases were generated with ElevenLabs `eleven_v3`, using the
existing David Wolfe Radio Announcer voice (`mR1dRpBxfiThJHgub8nr`). Source
generation: `LhjdOPMgDDgOPuYshoJT`, November 29, 2026. Fractional vocabulary
(`to`, `evenMoney`, `stakeReturned`) was appended December 1, 2026 using the
same voice/model, source generation `3t2myMrxaT4cIphwzvRV`. Existing number and
horse clips retain their offsets and samples, including auction amount calls.

December 1 pronunciation repair: the former `to` source slice (3.21–3.42s)
included the trailing sound of "five" and ended during "to". Independent
transcription of the actual recording placed that word at 3.40–3.50s. The
replacement spans 3.366–3.516s, with boundaries checked against the waveform.
The same source also supplies intact "three to one" and "five to two" phrases,
plus "to one" and "to two" endings for other prices. All prepared tempos use
these corrected cuts, with short edge fades. Countdown narration and in-race
odds comments share this vocabulary. Displayed hyphens are never voice input.
The v1 asset remains for already-open clients; refreshed clients use v2. No new
voice generation was needed, and existing amount/auction clips remain intact.

The source was normalized to -17 LUFS / -2 dBTP, split at verified phrase
pauses, and prepared with FFmpeg's pitch-preserving `atempo` filter. The base
tempo is 1.12; suffixes `@1.25` through `@2.5` select faster, preprocessed
versions. The planner chooses the slowest complete read that fits the existing
20-second server countdown. Web Audio playback stays at normal pitch for
supported amounts, using the site's single voice bus and mute/ducking controls.

Host waiting rooms preload the reel, including auctions and one-off private
races. PrivateGate retries loading when needed. At countdown time,
it assembles only public aggregate numbers locally: horse numbers, rounded
fractional profit odds, and the exact total pot. No ticket details, player identities, API keys, or
runtime speech requests are involved. Auction and betting pools stay separate
for settlement; the presentation shows their breakdown beneath the combined
total. Unbacked runners sort after backed runners and are announced as unbacked.

`src/data/odds-format.mjs` subtracts the stake from the original total-return
multiplier for presentation only: 4 becomes 3-1, and 3.5 becomes 5-2. It selects
the nearest listed short price through 2-1, half-point steps through 5-1, and
whole points above 5-1. Tiny positive odds use a reciprocal price. 1-1 is read
as "even money"; 0-1 (no profit) as "stake returned". The screen and speech
share this conversion. Original multipliers, pool ordering, stake amounts,
auction prizes, bank balances, and settlement calculations are unchanged.

The shared server clock starts the narration at 19.2 seconds remaining and
finishes it with 0.6 seconds to spare. Late joins or an audio toggle do not replay
missed sentences. Guest boards are silent. Race-start commentary owns the voice
bus once the countdown ends.
