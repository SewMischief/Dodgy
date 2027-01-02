# Bot levels that feel real: design and trial
**The look is approved ("perfect"). It is not a go to put it live. Spare branch: no PR, and never merge it.** Nothing in `src/` is changed here.

## Not tested yet
- **How often each level does it.** Ending at the safer spot: Pro always, Semi-pro 4 in 5, D3 1 in 2, and Rookie and Rec never. Rookie's and Rec's mistakes: 2 in 3, and 3 in 4. Stop or straight through: 50/50. All are guesses.
- **The safer-spot rule on the bots' own routes.** It was only tried at the end of drawn runs.
- **1v1 and 3v3.**
- **Mixed levels**, and a person playing. Every test had both teams at one level, with computer players only.
- **Reacting to paint.** The trips out to shoot are scripted, and keep going whatever comes in. In the game they should react: stay in when paint is landing, cut a trip short, and go out on a gap.
- Hits on runners by themselves (the numbers count everyone out in the first 6 s), and speed on a real iPhone or iPad.

## What was liked, and has to stay
- D3's run: "D3 actually is the most realistic, and should be what everyone above them does. sometimes stopping in the snake, sometimes not."
- Semi-pro's run: "semi pro also did well in that vid".
- Smoother routes: "if you can make their running routes a bit smoother and less jerky, that'd be cool too".
- The protected spot behind the mini wall, near L7, then inside to shoot, and back: "perfect".
- The goal: "as the skill level decreases, the execution is what fails just as much as the playstyle, so it still 'feels real'".

Spots: numbers go downfield from our box, 10 ft each. Letters go across from the dorito tape, 10 ft each, A to L with no I. L7 is 70 ft out, and 110 ft across.

## 1. Two ways to run it: D3, Semi-pro, and Pro
A coin toss for each player, each point (50/50 in the trial; not tuned).
- Stop: off the break early, dive about 9 ft before the mark, crawl, come up to shoot once on the way, crawl in. Slides stop 3 to 4 ft short, then they step in.
- Through: shoots longer in the box, dives a step late, crawls straight through. Slides go all the way in.

Above D3, only execution changes:
| | D3 | Semi-pro | Pro |
| --- | --- | --- | --- |
| Off the break | .15 s late | .07 s late | on time |
| Off the line, ft | .8 | .3 | 0 |
| Up to shoot, s | 1.1 | .8 | .5 |
| Slides short by, ft | 4 | 3.5 | 3 |
| Steps in | standing | low | low |
| Dives late by, ft (Through) | 6 | 5 | 3 |
Aim stays as it is. Keep: "Make D3 shoot lots of paint, but miss by a little a lot."

## 2. Rookie and Rec: as shown in the first video (the owner had no comment)
| | Rookie | Rec |
| --- | --- | --- |
| Off the break | .45 s late | .9 s late |
| Delay | x 2.5 | x 1.5 |
| Shooting on the run | slows to 60% | gun down |
| Dive | ducks and walks instead | none |
| Crawl | crouched, head up | stops at the first beam and stays |
| Slide | runs past, comes back | stands in the open 1.3 s first |
| Off the line, ft | 1.6 | 2.2 |
The trial does these every time. In the game, some of the time: 2 in 3 and 3 in 4 are guesses, not tested.

## 3. Smoother running: every level, drawn and own routes
Cause: facing snaps when a target shows up or goes away, and on arriving in cover (up to 917 deg/s); and runners aim at each point of the line, then turn hard at it.
Per 10 s of running, Rec to Pro:
| | Today | Trial |
| --- | --- | --- |
| Snaps over 450 deg/s, drawn | 10.7, 10.9, 10.1, 8.4, 8 | 0 |
| Snaps, own routes | 9, 13.7, 17.4, 19.7, 16.9 | 0 |
| Sharp turns, drawn | 6, 6.1, 6.3, 4.9, 4.2 | 1.8, 2.7, 4.5, 1.6, 1.8 |
| Sharp turns, own routes | 2.9, 3.6, 4, 3.3, 2.6 | 1.8, 2.6, 2.8, 1.8, 1.7 |
Fix (trial/smooth-trial.py, bots only):
- Turning while moving builds up and eases off: 7 rad/s at most, 60 rad/s² build. At a bunker, unchanged.
- No target for a moment on the run: keep facing the same way for .4 s.
- Run toward a spot 2 to 7 ft ahead on the line when the way is clear, and drop points already passed.

## 4. Targets: keep points as long as they are now
Both teams at the same level, computer players only. 60 points a level drawn (World Cup 2026), 40 own routes (six layouts). "Out" is players out, of 10, in the first 6 s. It isn't only runners.
| | Rec | Rookie | D3 | Semi-pro | Pro |
| --- | --- | --- | --- | --- | --- |
| Point, s, own: today | 69 | 64 | 43 | 47 | 48 |
| own: trial | 72 | 62 | 44 | 43 | 44 |
| Out, own: today | 1.5 | 1.8 | 3.2 | 3.4 | 4.3 |
| own: trial | 1.5 | 2.1 | 2.5 | 2.9 | 4.4 |
| Point, s, drawn: today | 48 | 38 | 34 | 27 | 22 |
| drawn: trial | 51 | 42 | 34 | 30 | 24 |
| Out, drawn: today | 1.2 | 1.2 | 1.0 | 1.3 | 2.3 |
| drawn: trial | 1.1 | 1.7 | 1.6 | 1.5 | 2.3 |
| TARGET point, s, own | 60 to 80 | 50 to 70 | 38 to 50 | 38 to 52 | 38 to 55 |
| TARGET out, own | 1 to 2 | 1.5 to 2.5 | 2 to 3.5 | 2.5 to 3.5 | 3.5 to 5 |
Targets are a suggestion. pro-points.cjs already holds Semi-pro and Pro to 33 to 57 s. Most gaps between today and trial are small enough to be chance. Drawn Pro points were already short, about 22 s.

## 5. Where this clashes with drawn marks
- Dive: Stop leaves the feet about 9 ft before the mark. Suggested: the mark is where they land flat. Or keep it as take-off, and skip the early dive.
- Delay: Suggested: Semi-pro and Pro keep the drawn seconds, both ways. D3 is about 10% early. The trial's Through waits 1.5 times as long, so that part has to go for Semi-pro and Pro.
- Slide: stops short, but still ends where it's drawn.
- Snake: Stop adds one pop-up nobody drew. Suggested: only on a crawl with no shot drawn on it.
- Smoothing cuts inside corners of a drawn line by a little, only when the way is clear.

## 6. End protected, then work inside
The owner, on the video before: the snake player, "especially for pro, should end up closer to L7 than J7 in that position, so they're protected from more shooters trying to hit them. then they can move toward the middle of the field to shoot and stuff." Then, on this version: "perfect".

### What was wrong
Opp bunkers (of 25 on their half) with a clear shot at a player there, opp standing or leaned out 2.5 ft:
| Spot | Crouched | Lying |
| --- | --- | --- |
| J7 (70,90), in front of the snake | 18 | 13 |
| The first trial's end (65.5,99), closer to J7 | 13 | 0 |
| The approved end (64,104), behind the mini wall, closer to L7 | 4 | 0 |
| (65.5,106), same wall, closer still | 3 | |
| L7 itself (70,110), in the open | 13 | 4 |

### The rule, for any bunker on any layout
- Home: within 8 ft of where they'd end, the crouching spot the fewest opp bunkers can hit. On a tie, the one farther from the middle of the field.
- Work: go from home to where they can shoot, come up for the level's time (Pro .5 s, Semi-pro .8 s), then back home. The wait at home is random (trial: about .8 to 2.4 s).
- Across the six layouts, a bot's spots today can be hit from 8.6 to 13.8 opp bunkers on average. With the rule, 5.6 to 9.2.
- By level (a suggestion, not tested): Pro always picks home, Semi-pro 4 in 5, D3 1 in 2, and Rookie and Rec stay where the line ends.
- Speed: the search took 44 to 79 ms here in a test browser. Work it out once per spot when the layout loads, never mid-point.

### With a drawn line that ends somewhere else
- The line is followed up to its last point. If a safer spot is within 8 ft, they finish there, and the drawn end becomes where they come out to shoot.
- If nothing safer is that close, they stop exactly where it's drawn.
- A drawn slide, or a shot drawn at the end, clashes: Suggested is to do what's drawn first, then go home.

### What it does to points (drawn breakouts, 60 points a level, both teams that level)
| | Semi-pro | Pro |
| --- | --- | --- |
| Point without the rule, s | 30 to 34 | 22 to 24 |
| With it, 3 trips, then they move on, s | 32 | 32 |
| With it, and they never leave, s | 126 | 88 |
So they must move on after a few trips. At 3, drawn Pro points get closer to real length, and fewer go out in the first 6 s (1.5 of 10, was 2 to 2.3). Own routes: the trial doesn't use the rule there, so it isn't measured.

## Try it
Use a scratch copy of the repo, never this branch's `src/`. From this folder:
1. `python3 trial/smooth-trial.py <copy>`, then `levels-trial.py`, then `home-trial.py`, in that order. All three together are `trial/trial.patch`, made on main at 94d9d66 (v5.19).
2. `node trial/levels.cjs <copy> 60 1 1` measures points, per level. The last two numbers: 1 for the trial (0 for the plain game), and 1 for the drawn breakout (0 for own routes).
3. `node trial/jerk.cjs <copy> 12` measures snaps and sharp turns. Add 1 for the trial.
4. `node trial/exposure.cjs <copy>` maps how many opp bunkers can hit each spot near the snake.
5. `node trial/home-film.cjs <copy> <out folder> 16 4 0` saves the pictures of the snake player: seconds, level (4 is Pro), and 1 for the stop or 0 for straight through.

`trial/sample.cjs` is a made-up breakout, so drawn numbers from it differ from the tables. With 24 points a level, Rec to Pro: 50, 40, 33, 32, and 26 s today, and 64, 43, 33, 40, and 33 s with the trial.
The captions in `home-trial.py` name L7 and the mini wall for the video only. Its search isn't tied to them.
It doesn't do everything above: nobody picks by odds except the 50/50, Rookie and Rec fail every time, and the picks in part 5 aren't in it.

## Checks to run on the real change
Copy `checks/` into `scripts/e2e/play/`, then `node scripts/e2e/play/run.cjs <name>`:
- `own-moves`: your own slides and dives go as far as live.
- `own-fuzz`: you, by random touches. It has to print the same on live and on the new head, so run it on both.
- `snake-crawl`: nobody gets stuck crawling the snake.
- `old-lines`: breakouts saved before marks. Compare with live; smoothing will change the ways on purpose.
Also run `pro-points`, and the repo's own checks.
