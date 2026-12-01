# Returning to a race after switching apps

The shared audio manager preserves the sound preference while backgrounding,
stops the interrupted sentence and effects, and replaces the old audio context
on foreground return. It does not wait for the next race or a later click.
`pageshow`, visibility changes, and a blur/focus fallback cover browser and app
switches. A generation check prevents the focus fallback from replacing a
context that visibility recovery already rebuilt.

Recovery primes the fresh output and checks that its render clock advances.
Neither a `running` state nor a resolved `resume()` promise alone proves that
the render clock is progressing. Checks run every 250 ms for at most 1.5 seconds.
If recovery is blocked, the preference stays enabled, the graph stays muted,
and controls say **Resume sound**. Compact controls expose that button directly.
One real touch, click, key, or host action can retry synchronously. Duplicate
events from the same gesture share the pending recovery instead of creating
competing contexts. There is no unbounded automatic retry loop.

Every replacement reloads context-owned audio. Odds narration keeps its spoken
cue memory across replacements, so it does not replay missed sentences. Race
effects refuse to connect an old context's nodes to the new output during React
handoff. Muting or leaving again cancels recovery checks. The race clock and
outcomes continue independently of audio recovery.

The render-clock check detects frozen processing; it cannot measure physical
speaker or AirPlay audibility. Real output checks in Chrome plus simulated
blocked/interrupted contexts cover the code path; physical iPhone/AirPlay
testing is still required to establish device-specific behavior.

Platform references:

- [WebKit: resume can remain pending after background suspension](https://bugs.webkit.org/show_bug.cgi?id=281566)
- [Audio context states and interruption behavior](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state)
