# Race-aware announcer

`voice-insight.json` indexes `public/broadcast/audio/race-insight-v1.mp3`.
The 96 lines use the existing David Wolfe Radio Announcer voice
(`mR1dRpBxfiThJHgub8nr`) and ElevenLabs `eleven_v3`. December 1, 2026 sources:

- Finish lines: `k62CmFMX8nzgKiyqGJrH`.
- Doubles/triples, favorites, outsiders and price prefixes: `PtZsxSJ6IRV19J33rI8z`.
- Compact single-number and Magic Dice chances: `7B9qWxaZrBknRHsRGQ32`.

The actual audio was independently transcribed, matched word by word, and cut
at quiet phrase boundaries. Sources are normalized to -17 LUFS / -2 dBTP.
Finish lines keep their full delivery; other pickups use the same modest
pitch-preserving 1.12 preparation tempo as the odds reel. Runtime playback
remains at normal pitch and speed. Price prefixes are edited at whole-word
boundaries into short interjections ("Four at three to one!"). Existing number
recordings supply the rounded fractional price, assembled into one AudioBuffer.
No runtime speech API, extra speech engine, or overlapping per-word sources.

`race-insight.mjs` derives commentary facts from revealed state. It enumerates
possible next dice without inspecting the recorded next roll or eventual winner.
The projection mirrors versions 2–4: rain cancellation, fog reversals, hurdle
blocking, return legs, Magic Dice and active roll-off runners. A simple "needs"
call is only used when that matching-count threshold is sufficient and necessary;
ambiguous weather cases remain silent. Legacy version-1 races keep generic calls.

At most three precise chances in the main race and one per roll-off, separated
by at least three rolls. No identical chance is repeated within a round. Up to
two odds comments per main race, on distinct leaders and at least four rolls
apart; only finalized aggregate betting odds are supplied, never auction pots
or individual tickets. Favorites require a unique lowest price; an outsider must
have the highest backed price, at least 5-1, and a price above the favorite.
Ties and absent pools do not manufacture favorites or outsider labels.

These additions use existing speech gaps and never remove a dice call. They may
start during the last 0.4 seconds of the current, already-revealed move. A chance
sentence must finish before the next dice are revealed. Optional calls without
room are skipped, not truncated. Large odds that cannot fit use a short supported
favorite/outsider line or the existing lead call. Late frames obey the existing
whole-sentence, noninterrupting playback policy.

Finish descriptions use completed history only: strict last place with a deficit
of at least three spaces before winning; an uninterrupted lead from the first
roll with a final margin of at least three; a margin of one or less; or a roll-off
win. Otherwise the existing winner calls remain. The finish hold covers the
whole chosen sentence, with an existing winner recording as a fallback if the
optional new audio cannot load. Race timings, results and payouts are unchanged.

Host-only audio routing, mute/recovery, bugle, starter shot and "they're off"
remain on the site's existing shared audio system.
