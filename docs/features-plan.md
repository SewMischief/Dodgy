# Dodgy features plan: share links and offline field mode

An addendum to [restructure-plan.md](restructure-plan.md). Planning only: nothing here is built yet.

Goldy asked for these on Dec 11, 2026:

1. **Shareable layout links** that open a layout straight into 3D walk, as a Sandbox option.
2. **Offline field mode**, so everything for the current event works with no signal.

**Update, Dec 15:** since this was written, main has moved to Plan B (`docs/plan-b/`). Two offline pieces have
already shipped there: app updates held while Live (PR #128), and a storage meter and Ready check on Your profile
(PR #132). When offline mode is built, start from those rather than the event Overview card shown below. Share
links are not built yet.

Not in this plan, by Goldy's call on Dec 11:
- The playable player and drills: skipped for now.
- Sun at game time: skipped for now, because the field's direction isn't known until later. A hand-placed sun
  already exists (the ☀️ Sun panel in Walk, `src/components/SunPanel.tsx`, with 3D and 2D shadows).

**Rule for everything here: no nudges.** Dodgy is a small, personal app. Nothing in it prompts, reminds, or
encourages anyone to use it more, install it, share it, or invite others. Features only do what they're
asked, when they're asked.

Recommended order: offline first (it matters at the very next event, and part of it is already promised in
section 6 of the restructure plan), then share links (small and stands alone).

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
- **Copy link** and **Share…** (the iPad share sheet, so it can go out by Messages, Discord, or email).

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

## 2. Offline field mode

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
3. Nothing shows whether anything is waiting to send once signal is back (this matters once sync returns in
   Phase 7).

### The upgrade

A **Ready for the field** card on the event's Overview. It only appears on the event's own
page and only changes when you tap Save. Section 6 of the restructure plan already promises "Save everything for
offline"; this is that, in full.

- **Save everything for offline** (and **Save again**) does this:
  - Checks that the service worker has every app file saved (the precache list) and fetches any that are
    missing.
  - Opens each of the event's layouts once, so their bunker models and field photos are loaded.
  - Loads the event's rulebook.
  - Records the time and size (`navigator.storage.estimate()`) in `EventShortcuts.offline`.
- **A checklist** with a ✓ per item: app and 3D models, layouts, teams and rosters, rulebook, field photos,
  and field photos.
- **No surprise updates while live:** switch the service worker from updating by itself to updating when the
  app says so (`registerType: 'prompt'`). While an event is live, a new version waits until **Back to setup**
  or a tap on "Update now" in the ? guide. In setup it updates the same as today.
- **Waiting to send:** a count of tracked points and notes queued for sync. It only shows once Phase 7
  turns sync back on.
- The Shortcuts "offline" option can run Save everything for offline automatically on **Go live**.

### Where it fits

**Phase 2b** (finishes the "Save everything for offline" item from section 6, which is still listed as to
come). It goes first in this plan because it's the smallest and it matters at the next event.

Acceptance: after Save everything for offline, in airplane mode, every screen of the live event opens
(Home, Overview, Layouts, 3D walk, Plan, Review, Track, Stats, Rules, and Notes); a new version deployed
while an event is live doesn't load until Back to setup or Update now; no pop-ups, banners, or reminders
anywhere.

---

## 3. Summary of changes to the restructure plan's phases

| Phase | Adds | Size |
| --- | --- | --- |
| 2b | Offline field mode: Ready for the field card and update hold while live | Small |
| 5b | Share links from the Sandbox, opening straight into 3D walk | Small |
| 7 | Drops the read-only share link (5b covers it); a link that updates itself stays optional | None |
