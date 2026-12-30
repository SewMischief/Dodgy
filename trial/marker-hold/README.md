# The marker at the shoulder

[AC] For Dodgy, Dec 29. Goldy: "can you also make the marker sit further to the side, instead of centered on the player’s chest?" Waiting for Goldy to look (`hold.jpg`).

- The change is in `src/play/game.js` on this branch. `on-pr-370.patch` is the same change for PR 370 at dee7c8c: `git apply trial/marker-hold/on-pr-370.patch`.
- `SIDE` (.66 ft) is how far the marker sits to the shooting side. It was .2. It mirrors for the left hand, as before.
- The chest turns a bit more behind it (.3 rad, was .16), and the head tips toward it (.2, was .1) and sits .14 ft over (was .05).
- Paint is drawn leaving the barrel's new place in third person. Computer players' paint starts at their barrel now too. Before, it started at the middle of their body. Where paint really goes and what it hits don't change.
- First person doesn't change.
- Checked on PR 370: players-fit, lean-shows, baseball, hit-words, third-person, and stances. Not checked: the slide, dive, and reload by eye, or an iPhone or iPad.
- For the solver's lean, use `SIDE` where `lean.js` has `.2*F.hd2`.
