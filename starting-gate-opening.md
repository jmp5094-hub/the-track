# Starting-gate opening

The shared 3D broadcast begins with a front three-quarter view of all six horses in their numbered stalls. It holds while the bugle begins, then follows one eased camera path into the normal whole-field view. The camera arrives before the starter, without cutting, changing horse positions or delaying an individual viewer's clock.

New races retain their 20-second odds countdown. After it reaches zero:

- 0.0–2.1 seconds: close gate view; bugle begins at 1.7.
- 2.1–4.6 seconds: smooth pullback into the whole-field view.
- 4.6 seconds: starter and opening gates.
- 4.64 seconds: the complete “And they're off!” clip.
- 5.3 seconds: first dice roll, during the off call.

This adds 1.6 seconds to the previous opening. Opening metadata is shared with the authoritative settlement timeline. Recorded 2.4-second openings and legacy races without opening metadata retain their clocks; the scheduler migrates only future races outside the active countdown. Private starts, public races, auctions and the demo use the same opening. Guests retain their silent numbered board.

The dolly samples the race clock directly with zero velocity and acceleration at both endpoints. Tracking after the opening uses elapsed-time damping instead of a fixed amount per frame. The rendering loop uses browser animation frames, and shaders compile behind the loading screen. Reduced motion and the steady view omit the dolly. Late arrivals, seeks and returns from the background sample their current time without restarting the opening.

Validation: 329 unit tests; 8 Firebase emulator tests for finance, private settlement and scheduler migration; Chrome and WebKit visual checks at desktop, portrait and two landscape sizes; real host countdown-to-race audio handoff, a second race and silent guest checks. Both host runs rendered before the bugle, played each opening sound once and rolled first at 5.30 seconds. Physical iPhone/AirPlay playback still needs an on-device check.

Release order: publish the compatible frontend first, then the Firebase functions that record the extended opening.
