# 3D race style

A third private-race theme beside Classic and Christmas. It changes only how a race is drawn. Dice, seeds, odds, bets, auctions, payouts, commentary and the winner's circle flow are untouched.

- **Where:** Theme menu when setting up a private race. Try it without an account at `/?demo=1&theme=3d`.
- **Standard only:** other formats are disabled in the menu while 3D is selected, and the server rejects them (`functions/race-theme.mjs`). An unsupported stored combination is drawn as Classic.
- **Host screen:** guests keep the numbered board, as with the other themes.
- **Code:** `src/broadcast/race-3d/`, loaded only when the theme is used. `view.js` has the same contract as the classic view: it draws snapshots of the shared race clock. `motion.mjs` holds the staging maths and is covered by `race-3d.test.mjs`.
- **Finish:** the wire stands at the end of space 12 (space 2 in a roll-off). The move to space 13 carries the winner through it. That move plays in slow motion, spilling into the pause the site already holds after a result; the horse is always through the wire before the official end.
- **Setting:** a big-race afternoon on an original course (no real track's landmarks or names). The gate position varies so every race ends in front of the grandstand.
- **Cameras:** mostly the tracking shot, with rail, head-on and high cutaways between rolls. Coverage stays wide on portrait screens, in roll-offs, with reduced motion and once the leader is within three spaces.
- **Photo finish:** a second camera standing on the wire takes the picture as the winner's nose reaches it. The caption names the winner only after the official result.
- **Horses and names:** coats and markings come from `horse-appearance.mjs`, so betting portraits, race and winner's circle agree. Names come from the race.

## Going live

Deploy Firebase functions before or together with the site. Until then the server refuses the new theme when a private race is created. The demo needs no server change.

Horse model: [vinish.dev](https://vinish.dev/free-3d-models/horses), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), recoloured.
