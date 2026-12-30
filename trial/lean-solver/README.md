# The lean Goldy picked (MV-E)

[AC] For Dodgy, Dec 29. Goldy on MV-E: "MVE is good!" A trial only: nothing here is in the app, and there's no pull request.

`pose.jpg` shows a full lean (2.6 ft). The two in the middle are the picked pose. The last one is your PR 370 at dee7c8c, which already fixes the stretched neck its own way. The picked one tips the body more, and takes a wider step.

`node trial/lean-solver/film.cjs` draws it (about 10 s, into /tmp/lean-solver). `limited()` in `lean.js` is all of it.

## Joint limits, in degrees

The solver is three.js's own `CCDIKSolver` (`three/examples/jsm/animation/CCDIKSolver.js`). The chain runs from the foot on the leaning side up to the collar. Each joint is measured from the one below it.

| Joint | To the side | Forward and back |
|---|---|---|
| Ankle | 22 each way | 35 forward, 5 back |
| Knee | 0 | 0 to 130, one way only |
| Hip | 22 each way | 80 forward, 15 back |
| Waist | 22 each way | 30 forward, 8 back |

None of them twist. 12 rounds, at most .2 rad (11 degrees) a step. The start bend is ankle -.2, knee .42, hip -.38, and waist 0 rad. I chose these limits by eye and general knowledge of how people bend, not from a measured source.

- **Neck:** the solver doesn't cover it. The head tilts with 45% of the back's tip, up to 20 degrees, and always sits on the collar, so the neck can't stretch.
- **Foot:** past 1.35 ft of lean, the foot on that side steps out by the rest, lifting up to .35 ft on the way.
- **Small leans:** under .9 ft, the pose fades to standing straight, so nothing jumps when the lean changes sides.

## Where it goes in pose()

1. It replaces how `hip` and `nk` are worked out from `lean` (`ts`, `tc`, and `tipped` in PR 370). The solver gives the hips' middle (`h`), the collar (`nn`), and which way the hips point (`u`).
2. `w.set` for the pelvis and chest take those. The head and marker are placed from `nn`, as now.
3. The feet go into `to`, so your blending between moves still works. `limb()` still bends the arms and legs.
4. **The middle is different.** `pose()` draws the player at `p.x + p.lx`, and `limited()` draws them at `p.x`. Take the lean off every side-to-side number.

## Gaps

- Standing only. Crouched, on a knee, prone, sliding, diving, out, reloading, and running aren't done.
- The body leans only straight to the side of where it faces.
- At a full lean the collar is about .2 ft lower than standing, so the drawn marker is lower too. Shots and hits weren't changed or checked.
- PR 370's `bend()` moves the hit area with the body. It would have to follow this pose instead.
- The start and end of the lean are smoothed by time (`dt`). Replays that jump around need the last pose cleared.
- One shared solver and one shared `last` pose. Each player needs their own feet, lift, and last pose.
- Cost: about .08 ms for each player in each picture, and 5 KB more download (2 KB squeezed). Not timed on an iPhone or iPad.
