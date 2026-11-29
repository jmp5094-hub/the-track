# Private odds narration

`voice-odds.json` indexes `public/broadcast/audio/odds-calls.mp3` in seconds.
The 45 source phrases were generated with ElevenLabs `eleven_v3`, using the
existing David Wolfe Radio Announcer voice (`mR1dRpBxfiThJHgub8nr`). Source
generation: `LhjdOPMgDDgOPuYshoJT`, November 29, 2026.

The source was normalized to -17 LUFS / -2 dBTP, split at verified phrase
pauses, and prepared with FFmpeg's pitch-preserving `atempo` filter. The base
tempo is 1.12; suffixes `@1.25` through `@2.5` select faster, preprocessed
versions. The planner chooses the slowest complete read that fits the existing
20-second server countdown. Web Audio playback stays at normal pitch for
supported amounts, using the site's single voice bus and mute/ducking controls.

Host waiting rooms preload the reel, including auctions and one-off private
races. PrivateGate retries loading when needed. At countdown time,
it assembles only public aggregate numbers locally: horse numbers, exact return
multipliers, and total pot. No ticket details, player identities, API keys, or
runtime speech requests are involved. Auction and betting pools stay separate
for settlement; the presentation shows their breakdown beneath the combined
total. Unbacked runners sort after backed runners and are announced as unbacked.

The shared server clock starts the narration at 19.2 seconds remaining and
finishes it with 0.6 seconds to spare. Late joins or an audio toggle do not replay
missed sentences. Guest boards are silent. Race-start commentary owns the voice
bus once the countdown ends.
