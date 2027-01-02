# Dodgy

Coaching app for the Seattle Uprising. It is a progressive web app (PWA): open it in Safari and use
**Share → Add to Home Screen** so it launches like an app and works with no signal.

Live link (once GitHub Pages is on): https://sewmischief.com/dodgy/

## What is in it so far (Feature 1)

- **2D layout editor**: NXL field (150 x 120 ft, 10 ft grid, start bases at each end). Drag bunkers from
  the tray, turn them with two fingers or the round handle, name them, draw soft-edged named zones.
  Snap and Mirror are on by default. Undo and redo. One layout per tournament, saved on the device.
- **3D fly-through**: double tap an empty spot on the 2D field (or press 3D) to stand there. Drag to look,
  use the Move stick to walk, slide the eye height line. Afternoon sun; shadows off by default.
- **Bunker library**: Goldy's names and sizes. Change a size once and every layout updates.
- **Share**: copy a layout code to paste on another device, or share the layout as a file.

## Rulebook search (Feature 3)

- **Three 2026 NXL rulebooks**: Pro, Divisional and WNXL, split into the rulebook's own chapters, sections
  and numbered rules. Works with no signal once the app has been opened once.
- **Your own rulebooks**: Library › Rulebooks turns a PDF into a book like the others (`src/rules/upload.ts`, `src/rules/parse.ts`).
  It's read and kept on the device, never in this repo.
- **Search as you type**, with matching words highlighted. Type a rule number (like `9.3.11`) to jump to it.
- **Topic tags** turn field words into rulebook wording: wiping, playing on, false start, overshooting,
  bonus balling, paint check, out of bounds, last 60 seconds and more (`src/rules/topics.ts`).
- **Bookmarks, colour highlights and notes** on any rule, saved on the device, listed under Saved.
- **Updating the rules**: when the NXL posts a new rulebook, update the PDF links in
  `scripts/rulebooks.json` and run `npm run rules:update`. It downloads the official PDFs and rebuilds
  `src/rules/data/*.json`. The official PDF is always the authority; the app links to it.

## Tech (chosen for this build)

React + TypeScript with Vite, Konva for the 2D editor, Three.js for 3D, IndexedDB (idb-keyval) for
on-device storage, MiniSearch for offline rulebook search, vite-plugin-pwa for offline use, and GitHub Pages for free hosting
(`.github/workflows/deploy.yml` publishes every change that lands on `main`).

## For developers

```
npm install
npm run dev
npm run build
```

Checks on simulated devices (Chromium, from the machine's Playwright), run after `npm run build`:

```
node scripts/e2e/planonend.mjs                        # Plan's 2D field on end on an upright iPhone: bigger, clear of the tools, and fingers land right
node scripts/e2e/namecards.mjs                        # every button on a bunker's or zone's name card can be tapped, in Dodgy and Field Day (build:field first)
node scripts/e2e/covered.mjs                          # Plan's cards, Redo, and the "couldn't finish" notice cover no button, on iPads and sideways iPhones
node scripts/e2e/openfail.mjs                         # a step that fails as Dodgy opens anywhere but Home says so, and unread settings are never saved over
node scripts/e2e/finished.mjs                         # a finished event leaves Now and Next up, unless it's picked again or reopened
node scripts/e2e/measure.mjs [--device="Pixel 7"]     # startup time and download size
node scripts/e2e/usage.mjs                            # what Goldy's Dodgy use page is told: once a day, waits without signal
node scripts/e2e/backup-restore.mjs                   # a backup made on one device restores on another, and undo works
node scripts/e2e/startup.mjs                          # a failing startup step still opens the app; updates wait while Live
node scripts/e2e/screens.mjs                          # every section opens on iPad, iPhone, and Android
node scripts/e2e/homescreen.mjs                       # the Home Screen app: top buttons clear of iOS's blur, and nothing moves in Safari
node scripts/e2e/bubbles.mjs                          # the buttons beside the logo never sit on a page's tabs or header, on 19 pages
node scripts/e2e/fieldscroll.mjs                      # Fields scrolls to its end by finger, in Field Day (build:field first) and Dodgy
node scripts/e2e/fieldhome.mjs                        # Field Day's home (build:field first): whole names, the Guide's first step, Start over, and nothing to hold a bunker for
node scripts/e2e/duel.mjs                             # the 1v1 layout in both apps (both builds first): start boxes moved in, a breakout from its box, Play opens on it, and a normal layout unchanged
node scripts/e2e/slides.mjs [--app=field|dodgy]       # nothing covers the field on its slide, and the slide tray covers no button, in Field Day (build:field first) and Dodgy
node scripts/e2e/friendsplan.mjs                      # a plan someone sends opens with everything on it, in Field Day (build:field first) and Dodgy; slides and pictures from Build
node scripts/e2e/newversion.mjs                       # a new version waits for a match, a scouted game, or slides not sent yet, and a first visit opens everything
node scripts/e2e/gameover.mjs                         # Game over saves, opens Review, and Back to Live is one tap
node scripts/e2e/lines.mjs                            # whole lines: a team's earlier fives for the next point, and nobody on without a tap
node scripts/e2e/profile.mjs                          # Import, storage meter, and Ready check
node scripts/e2e/live.mjs                             # Live: next game in one tap, Field, outdoor look, practice, broadcast time
node scripts/e2e/voice.mjs                            # hold to talk (fake mic), typed and attached notes, backups with or without clips
node scripts/e2e/voicecheck.mjs                       # what the voice check offers, and calls not checked yet still wait, also when Dodgy closes the moment they show up
node scripts/e2e/notetalk.mjs                         # talking in a quick note (fake mic): closing Dodgy while it's written down, or putting it away while talking, loses nothing
node scripts/e2e/fulldevice.mjs                       # scouting on a device that's out of room: "Not saved" shows on every page, on no button, until all of it is in
node scripts/e2e/notsaved.mjs                         # everything else on a device that's out of room: it says "Not saved", notes wait, and Refresh does too (needs build:field)
node scripts/e2e/idcheck.mjs                          # step 4 dry run: the ID move report, and nothing changes
node scripts/e2e/ids.mjs                              # step 4: the ID move runs once with a safety copy; Undo and Redo; waits while Live
node scripts/e2e/pbl.mjs                              # step 5: PBLeagues numbers (first 5 digits only), search, ask-first merges, Undo
node scripts/e2e/prep.mjs                             # step 6: Prep's things-left card opens each fix; the event's layouts list
node scripts/e2e/sendtoteam.mjs                       # Send to team, an event made from the team's trip, and the team's default tournament (teamTrips.mjs stands in for the team's app)
node scripts/e2e/pages.mjs                            # step 6a: Info and Scouting tabs, remembered tab, heat maps, print shows both
node scripts/e2e/review.mjs                           # step 7: Review › Games, staff copies lined up by score, to settle, Replay
node scripts/e2e/watch.mjs                            # step 8: per-game QR and link, the watcher page, Send (file or QR codes), Import, Scan, From watchers, Leave out, team inbox
node scripts/e2e/walkstick.mjs                        # 3D walk: the Move stick walks you and stops, a minimap tap puts you there
node scripts/e2e/playgame.mjs [--field]               # Play opens on your field, closes back to the same spot, and changes nothing saved (--field: Field Day)
node scripts/e2e/comeback.mjs                         # a device that takes the 3D away gives it back lit, in Walk and Play, in both apps (build:field first), and nothing keeps drawing
node scripts/e2e/play/run.cjs [name]                  # what happens inside the game, no build needed; one check by name, or all of them
node scripts/e2e/play/saved-fields.cjs                # the game on fields of your own: colors, sizes, added bunkers, empty, a blocked start
node scripts/e2e/play/buttons-fit.cjs                 # the game's buttons fit on 12 iPhone and iPad sizes (real-touch-*.cjs there use real taps)
node scripts/e2e/play/cards-fit.cjs                   # the game's cards keep their last buttons in view, and the layout list picks
node scripts/e2e/play/run.cjs natural-run              # the game's running: no bounce, no skating, any way while looking downfield, arms pumping only at a full sprint
node scripts/e2e/play/opens-first.cjs                 # the game's menu opens before its players are in, a match waits for them, and a failed download says so
node scripts/e2e/play/stays-sharp.cjs                 # the game draws a steady 30 pictures a second on phones and tablets, up to 60 on computers, and how sharp
node scripts/e2e/textsize.mjs [--device="iPhone SE (3rd gen)"] # step 9: no tiny words, no text box under 16 px, nothing wider than the screen, on 34 pages
```

## Real bunker shapes from 3D-printer files

Bunkers with a `model` in `src/lib/library.ts` use a real shape from an STL file instead of a
built-in guess. To add or replace one:

```
node scripts/stl-import.mjs path/to/File.stl <bunker id> [--front=+x|-x|+y|-y] [--tris=1600] [--error=0.0025]
```

`--front` is the direction in the file that should face the bunker's front (a wedge's tall end,
a Dorito's tip). The script slims the mesh for the iPad and writes `src/lib/shapes/<id>.json`
plus the 2D outline in `src/lib/shapes/outlines.json`. Then add `...fromModel('<id>')` to that
bunker in the library. The files are Goldy's full-size bunker collection, in millimeters (`FT_PER_MM`), so sizes come straight from the file. Where Goldy measured a bunker (Dec 22), `library.ts` has that size instead; `node scripts/belly.mjs` swells the ones that only reach it at their fattest spot. Use `--turn=<degrees>` for a file that sits at a slant (the snake beam) and `--outline=silhouette` for shapes with notches (the clover).

## Credits

How everyone runs in Play (`src/play/gait.ts` and `steps.json`) comes from recordings of real people, trimmed, mixed, and sped up:

- The 100STYLE Dataset, by Ian Mason ([ianxmason.com/100style](https://www.ianxmason.com/100style/)), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): the walks, side steps, and back steps.
- Carnegie Mellon University's motion capture library: the jog and the run. The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
