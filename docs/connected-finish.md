# Connected finish presentation

The race renderer retains the official winning horse after the last roll, makes a 2.2-second camera move, and transfers that same canvas, rig and stride into the existing 6.2-second victory procession. The original race set fades into the winner podium. This changes presentation only; it cannot select a winner, move a horse in the race engine, alter a roll-off, or change payouts.

The shared crowd and existing winner announcement / payout sequence continue unchanged. Reduced motion, board viewers, manual replays and revisiting an already-seen result retain their existing behavior. A failed connected-view load falls back to the original winner scene. Context loss cannot block results or payouts.

## Compare or revert

- Add `finish=classic` to the current URL query, then reload before the race. Keep the room code and invitation hash intact. This selects the original camera and winner handoff for that browser tab.
- Set the build environment variable `VITE_CONNECTED_FINISH=off` and redeploy to turn off the connected transition site-wide. Host-entered bettors are independent of this switch.
- The transition is committed separately from the host betting feature, so its commit can also be reverted independently.

The retained scene has one owner, a 10-second unclaimed expiration, and explicit resource disposal on navigation. The original final-frame cover remains the loading fallback. The route handoff never reruns the last roll.

Finish lighting, transparency and shadow shaders are warmed behind the initial race loading cover. Their material references stay alive for the renderer's lifetime; the prepared spotlight and shadow map transfer into the ceremony. Old race lights fade to zero intensity but stay in the scene, avoiding a new shader configuration when the background disappears. Active victory movement renders every animation frame. If warming fails, the normal race and on-demand finish preparation remain available.
