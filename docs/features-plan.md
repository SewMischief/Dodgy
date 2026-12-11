# Dodgy features plan: share links, sun at game time, and offline field mode

An addendum to [restructure-plan.md](restructure-plan.md). Planning only: nothing here is built yet.

Goldy asked for these on Dec 11, 2026:

1. **Shareable layout links** that open a layout straight into 3D walk, as a Sandbox option.
2. **A sun overlay** for the venue and game time (Goldy asked whether it already exists; see section 2).
3. **Offline field mode**, so everything for the current event works with no signal.

Not in this plan: the playable player and drills. Goldy said to skip those for now (Dec 11).

Recommended order: offline first (it matters at the very next event, and part of it is already promised in
section 6 of the restructure plan), then share links (small and stands alone), then the sun (largest, and it
needs a venue and a field direction that the app doesn't store yet).

Every PR follows the restructure plan's rules: it passes `npm run typecheck` and `npm run build`, and screens
come with Lodge and Linen screenshots.

---

## 1. Shareable layout links (Sandbox)

![Share link sheet](features/share-link-lodge.png)

### What it does

The Sandbox's top bar gets a **🔗 Share link** button, and the ⋯ menu on each field in the shelf gets one too.
It opens a sheet with these options:

- **Opens in:** 3D walk (default), 2D field, or Plan.
- **Start standing at:** left start box (default), right start box, or where I am now (only when opened from Walk).
- **Include:** bunkers and field size (always), bunker names, and lanes, bounces, and breakouts. Team notes are
  off by default so scouting stays private. They can be turned on for one link.
- **Copy link**, **Share…** (the iPad share sheet, so it can go out by Messages, Discord, or email), and
  **QR code** (for handing an iPad across the pit).

Whoever opens the link sees the field in their browser right away. They don't need an account, setup, or the
app installed. A bar across the top reads "Shared field · World Cup (sandbox)" with **Save a copy to my
Sandbox**. Nothing they do changes the sender's field.

### How it works (no server)

The whole field travels inside the link, so nothing is uploaded and it costs nothing:

```
https://sewmischief.github.io/Dodgy/#walk=v1.<data>
```

- `<data>` is the same payload `layoutToCode` already makes (`src/lib/share.ts`), with the chosen parts
  only, squeezed with `CompressionStream('deflate-raw')` (Safari 16.4 and later) and written as base64url.
  A 48-bunker field with lanes comes out around 2 KB, which is fine for Messages and Discord.
- The part after `#` never reaches a server, and GitHub Pages serves the same page for it, so deep links
  just work.
- Extra fields in the payload: `open` (`walk`, `2d`, or `plan`), `spot` (`{ x, y, heading }`), and `kit`
  (the bunker type ids used, so an older app can say "this field uses bunkers your app doesn't have yet;
  update to see them").
- On launch, `App.tsx` reads `location.hash`. When it starts with `#walk=`, it opens a **shared-field
  viewer**: the existing Walk screen in read-only mode (like Review), with the Save a copy bar. Then it
  clears the hash with `history.replaceState`, so a reload doesn't reopen it.
- Save a copy runs the existing `codeToLayout` and stores the field in the Sandbox as "World Cup (shared)".
- A link that is cut off or broken shows "This link is incomplete. Ask for it again." It never crashes.
- First open of a link needs signal, because the visitor has to load the app once. After that it works
  offline like everything else.

### Where it fits

**Phase 5b** (new, right after the Sandbox work that's already done). It takes the place of the "read-only
Sandbox share link" in Phase 7. Phase 7 can still add a link that updates when the field changes, but only if
Goldy asks for that later.

Ships: `src/lib/shareLink.ts` (make and read links), the share sheet, the viewer bar, and a "Share link" entry
in the Sandbox ⋯ menu.

Acceptance: a link copied from the Sandbox opens on another iPad straight into 3D walk at the left start box;
team notes are not in the link unless turned on; Save a copy adds the field to that iPad's Sandbox; a
cut-off link shows the friendly message.

---

## 2. Sun at game time

### What's there today

**Yes, a sun already exists, but you place it by hand.** The **☀️ Sun** button in Walk (3D and 2D) opens
a dial (`src/components/SunPanel.tsx`). You drag the sun around the field and up or down in the sky, and the
app does this:

- 3D walk lights the field from that spot and casts shadows (`src/lib/scene3d.ts`).
- The 2D field can draw each bunker's shadow (the **Shadows on field** button, `FieldCanvas.tsx`).
- **Theme's sun** puts it back to the theme's own sun (about 35 degrees up from the south-west).

What it doesn't know: the venue, the date, the time of the game, or which way the field faces. So it can't
answer "where will the sun be at our 9:40 game", and the hand-placed sun is one setting for the whole app,
not per field.

### The upgrade

![Sun at game time](features/sun-game-time-lodge.png)

The Sun panel gets a **Real sun / By hand** switch at the top. By hand is today's dial, unchanged. Real sun
adds these:

- **Venue:** where the field is, saved on the event (Sandbox fields can have their own). It can be set three
  ways: **Use my location** (at the field, using the iPad's location), **Pick a venue** from a short
  built-in list of NXL sites with their coordinates and time zone, or **Paste a map link** (Apple or Google
  Maps; the app reads the coordinates out of the link with no signal needed).
- **Field faces:** which way the far end of the field points from the left start box. It can be set two ways:
  **Set with compass** (stand at the left start box, face the far end, and tap; the iPad's compass does the
  rest) or by turning a compass arrow on the 2D field, on top of the field photo when there is one.
- **Game time:** a slider from 7 AM to 7 PM on any day of the event. When the schedule has games, it
  snaps to them and shows the opponent ("9:40 AM · vs Dynasty"). The 3D sun, the shadows, and the 2D
  shadows move with it.
- **Glare note:** a one-line warning when the sun is low (under about 25 degrees) and within about 35
  degrees of where a base looks off the break, for example "Sun is low behind the right base until about
  10:30, so the left base looks into it off the break."

### How it works

- `src/lib/solar.ts`: the standard NOAA sun-position formula (about 60 lines, no library and no internet).
  Given latitude, longitude, date, and local time, it returns the sun's height and compass direction.
  The app then turns the compass direction into field directions using the field's heading.
- `DodgyEvent.venue?: { label: string; lat: number; lon: number; tz: string }` (`tz` like
  `America/New_York`, so game times read as local time at the venue even if the iPad is set to Seattle).
- `Layout.fieldHeading?: number`: the compass direction, in degrees, from the left start box to the far end.
- The hand-placed sun stays a setting as it is today. The real sun is worked out live and never saved, so it
  can't go stale.
- Compass: `DeviceOrientationEvent` with `webkitCompassHeading` on iPad (Safari asks permission on the first
  tap). The arrow on the 2D field is the fallback for iPads without a compass reading.
- Game times come from the event's schedule (`src/track/schedule.ts` already reads times and days).
- The built-in venue list needs each site's coordinates checked by hand before it ships (Kissimmee, Dallas,
  Chicago, Philadelphia, and the rest of the current NXL Pro season).

### Where it fits

**Phase 2c** (an add-on to the event workspace). It needs the Event record (done in Phase 1a) for the venue,
and the event schedule for game times. The Sandbox gets it too, with a venue and heading per field.

Acceptance: with the venue at Kissimmee and the field facing a known direction, the sun at noon on Nov 15
matches a trusted calculator (for example NOAA's) within 1 degree; the slider moves 3D shadows and 2D
shadows together; By hand still works exactly as today; all of it works in airplane mode.

---

## 3. Offline field mode

![Ready for the field](features/offline-ready-linen.png)

### What's there today

More already works offline than it might seem:

- The app is an installable web app with a service worker (`vite-plugin-pwa`, `vite.config.ts`). Once loaded,
  it keeps the app itself on the iPad, including every screen, the 3D bunker models, and the rulebooks.
- Layouts, events, teams, rosters, tracked matches, breakouts, notes, and field photos are all stored on the
  iPad (IndexedDB), and the app asks Safari to keep them (`requestPersistence`).
- The only parts that need signal today are team notes sync (parked) and the PBLeagues lookups when setting up
  an event.

What's missing is **knowing** it's ready, and a few risks:

1. There's no screen that says "you're good to go with no signal".
2. The app updates itself as soon as it sees a new version. That could happen at the field on a weak signal,
   mid-event.
3. Safari can clear a website's saved data after about a week without use **unless the app is on the Home
   Screen**. The app doesn't check or warn.
4. Nothing shows whether anything is waiting to send once signal is back (this matters once sync returns in
   Phase 7).

### The upgrade

A **Ready for the field** card on the event's Overview, plus a **✓ Works offline** badge by the event's
name once the check passes. Section 6 of the restructure plan already promises "Save everything for
offline"; this is that, in full.

- **Save everything for offline** (and **Save again**) does this:
  - Checks that the service worker has every app file saved (the precache list) and fetches any that are
    missing.
  - Opens each of the event's layouts once, so their bunker models and field photos are loaded.
  - Loads the event's rulebook.
  - Works out the sun for each scheduled game (once section 2 ships).
  - Records the time and size (`navigator.storage.estimate()`) in `EventShortcuts.offline`.
- **A checklist** with a ✓ per item: app and 3D models, layouts, teams and rosters, rulebook, field photos,
  and sun at game time.
- **Home Screen check:** when the app is open in a Safari tab instead of from the Home Screen
  (`navigator.standalone` is false), the card says so with the steps to add it, because that's what stops
  Safari from clearing the data.
- **No surprise updates while live:** switch the service worker from updating by itself to updating when the
  app says so (`registerType: 'prompt'`). While an event is live, a new version waits until **Back to setup**
  or a tap on "Update now" in the ? guide. In setup it updates the same as today.
- **Test it:** a button with short steps for turning on airplane mode and checking the main screens.
- **Waiting to send:** a count of tracked points and notes queued for sync. It only shows once Phase 7
  turns sync back on.
- The Shortcuts "offline" option can run Save everything for offline automatically on **Go live**.

### Where it fits

**Phase 2b** (finishes the "Save everything for offline" item from section 6, which is still listed as to
come). It goes first in this plan because it's the smallest and it matters at the next event.

Acceptance: after Save everything for offline, in airplane mode, every screen of the live event opens
(Home, Overview, Layouts, 3D walk, Plan, Review, Track, Stats, Rules, and Notes); a new version deployed
while an event is live doesn't load until Back to setup or Update now; the Home Screen warning shows in a
Safari tab and not from the Home Screen.

---

## 4. Summary of changes to the restructure plan's phases

| Phase | Adds | Size |
| --- | --- | --- |
| 2b | Offline field mode: Ready for the field card, update hold while live, Home Screen check | Small |
| 2c | Sun at game time: venue, field direction, game-time slider, glare note | Medium |
| 5b | Share links from the Sandbox, opening straight into 3D walk | Small |
| 7 | Drops the read-only share link (5b covers it); a link that updates itself stays optional | None |
