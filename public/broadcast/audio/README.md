# Race audio

Custom assets generated with ElevenLabs for The Track on November 27, 2026.

- `announcer.mp3`: David Wolfe — Radio Announcer, the same voice as the existing site. Expressive short calls using the Eleven v4 model. Timed cue offsets are in `src/broadcast/voice.json`; reverse-order dice pairs share a call.
- `gate-intro.mp3`: the same David Wolfe voice welcomes the field, describes clear/rain/fog conditions, then calls the horses to the gate. Three short cues fit inside the 20-second final odds countdown; offsets are in `src/broadcast/intro-plan.mjs`. The existing race reel supplies “And they're off!” at the start. Generated with Eleven v4; normalized to -17 LUFS / -2 dBTP. Source flow: https://elevenlabs.io/app/flows/PqP6veJiE8xcz7Byuh79
- `crowd.mp3`: outdoor race crowd atmosphere, looped quietly and raised in the home stretch.
- `pulse.mp3`: the lobby's original 136 BPM percussion bed.
- `derby-race-v1.mp3`: the user-selected Derby soundtrack for every race format, public and private. A 14.54-second, eight-bar loop from the approved 30-second ElevenLabs Music v2 preview (generation `UgeK8WKW3ujstkAXyUyG`, November 29, 2026). Source section begins at 4.8072 seconds, with a 150 ms equal-power tail/head blend; the preview's ending flourish and silence are excluded. Two-pass normalization targets -20 LUFS / -4 dBTP, stereo 44.1 kHz, 192 kbps MP3 with gapless metadata. Uses the shared music gain, commentary ducking, decisive-roll dips and finish fade; the lobby remains on `pulse.mp3`. Source flow: https://elevenlabs.io/app/flows/CG9r73hGXE8eR67XXcuZ
- `hooves.mp3`: short packed-dirt gallop, triggered only for actual movement.
- `roar.mp3`: the full finish cheer.
- `race-calls.mp3`: 76 additional David Wolfe calls, including alternate basic dice phrases, urgent dice takes, lead/winner variations and short reactions to hurdles, turns, weather, gaps and missed chances. Eleven v4; -17 LUFS / -2 dBTP. Word-aligned offsets in `src/broadcast/voice-variety.json`. Basic calls remain on every eligible two-dice roll; selection uses current race facts and avoids consecutive identical phrasing. No real-time speech service is required.
- `dice-rattle.mp3` / `dice-land.mp3`: short resin-dice and felt-tray foley, synchronized with roll and settle.
- `cheer.mp3` / `ooh.mp3`: distinct lead/jump and missed-chance crowd reactions. Missed chances have a three-roll cooldown; finishes take priority.
- `victory.mp3`: a compact warm-brass finish flourish beneath the caller. New effects use -20 LUFS / -3 dBTP and the shared ducking/mute controls.
- `tie-rolloff.mp3`: David Wolfe announces the tie and explains the separate three-space roll-off. Generated November 29, 2026 with Eleven v4; 10.48 seconds, normalized to -17 LUFS / -2 dBTP. Repeats if a roll-off also ties. Cue metadata: `src/broadcast/voice-tie.json`. Source flow: https://elevenlabs.io/app/flows/C5VwMWaSqz4l5w0EKM5i
- `start-bugle.mp3` / `starter-shot.mp3`: a short 2.56-second brass bugle and one 0.68-second sports starter-pistol cue, generated November 29, 2026 with ElevenLabs Sound Effects v2. Bugle normalized to -20 LUFS / -4 dBTP; starter shot to -23 LUFS / -6 dBTP. Both use the shared effects bus, mute and ducking. New races play the bugle 0.1 seconds after the 20-second odds countdown, the shot at 3 seconds, the existing excited “And they're off!” call at 3.04 seconds, and the first dice roll at 3.7 seconds. The stored `openingSeconds` metadata adds 2.4 seconds to the old timeline; historical races keep their original timing. Source flow: https://elevenlabs.io/app/flows/1cS4ww5lhHj5Y4HuIyPc

Polish asset source flow: https://elevenlabs.io/app/flows/eFk0tagdK02B5UTBZgJ9

All stems are normalized with headroom. Browser playback remains opt-in. Pause, mute, replay jumps, hidden tabs and unmount stop current playback. Audio never changes race results or roll timing.

Source flow: https://elevenlabs.io/app/flows/O7O6vET2DC8o9oN5Ax1g
