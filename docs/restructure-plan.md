# Dodgy restructure plan: events, Library, Sandbox, and Archive

Status: **approved, being built** (Dec 11, 2026). This file is the brief for whoever builds it, and the source of
truth for every phase: when a phase changes course, update this file in the same pull request.
It stands on its own: read it top to bottom before touching code. The slide deck that Goldy reviewed shows
the same plan with mockups; the key mockups are copied into [`docs/restructure/`](restructure/).

---

## 1. Why

Goldy runs the Seattle Uprising's Pro team through four or five major NXL events a year. Each event needs new
layouts, travel, logistics, a schedule, tracking, and stats. Teams, rosters, rules, bunker kits, and past results
mostly stay the same from event to event. Goldy also wants to build a stand-alone layout (or just lanes) and
share it without it belonging to any event, and to close a finished event so it is stored small but still counts
in stats.

Today the app has no single "event" to hold things together:

| What | Where it lives now | Why it hurts |
| --- | --- | --- |
| Event name, dates, and place | `Layout.event` (src/lib/types.ts) **and** `Tournament.event` label (src/track/types.ts) | Two copies that can disagree, and nothing to open as "the event" |
| Rosters | Copied into every `Tournament.teams` | Fix a player once and the other copies stay wrong |
| Synced team notes | Firebase, matched by `layoutKey(layout.name)` (src/lib/teamSync.ts) | Renaming a layout cuts it off from its notes |
| Breakouts | `track:breakouts:<layoutId>` | Fine, but invisible from an event |
| Travel and logistics | Nowhere | Lives in texts and spreadsheets |
| Finished events | Stay full size in every list | No close-out, no compact storage |

![Home today](restructure/today-home-lodge.png)

---

## 2. Goldy's decisions (do not re-ask these)

1. **Pro only, Uprising only, for now.** Each event is one Pro competition for our team. Other divisions (WNXL,
   Semi-Pro, D2) come later. Their existing data must be kept, not deleted, and not shown in the new screens.
2. **No time limits and no fixed phases.** An event averages about three weeks, but the app must never move an
   event along by date. The life of an event is manual: **create → fill in and use → close and save.** Dates
   are information only (shown on cards, used for sorting).
3. **Travel is visible to the whole team** (same reach as team notes, via the team code, once online returns in Phase 7). Accounts, logins,
   and security come later. Don't build permissions now.
4. **Plan and Review don't have to be Home tiles.** Goldy wants a bold Home: **Home follows the current event's
   state** (see section 5).
5. **Names:** the stand-alone layouts section is called **Sandbox** (decided). "Events", "Library", and
   "Archive" are placeholders that Goldy may still rename. Put every section name in one constants file
   (`src/lib/names.ts`) so a rename is a one-line change.
6. **Per-event shortcuts and settings**, such as "open straight to this page" for when time is short (section 6).
7. **Renames, done properly everywhere (Phase 0):**
   - "Study" is now **Review**. PR #63 changed the words on screen; Phase 0 changes the code too (section ids,
     props, CSS classes, guide page ids) and maps any saved `study` value to `review`. The mockup pictures were
     made just before that rename and still say Study in a few places.
   - The **Cozy** theme is now **Linen**, and the **Woodsy** theme is now **Lodge**. Same looks, new names. Theme ids
     become `linen` and `lodge`; a saved `cozy` or `woodsy` setting is mapped on launch so nobody loses their theme.
     The four themes are Standard, Linen, Lodge, and Blaze.
8. **Lean and fast.** Everything stays small, quick, and light: no new libraries unless there is no other way,
   new data loads only when a screen needs it, and pictures are stored small (field photos at most 1600 px on the
   long side, JPEG quality 0.75; team and player photos stay small squares).
9. **Same-named tournaments are told apart by year, always** (World Cup 2021, World Cup 2026). If two records
   really are the same event, the most recent one is the one to use; the older one is kept, not deleted.
10. **Online (Firebase) comes last.** It is parked today. Travel sync, read-only share links, and the team notes
    re-key wait until everything else is reliable (Phase 7). Never use paid services.
11. Standing project rules: use the Oxford comma in all UI text, docs, and PR text. Plain, friendly wording in
    the UI. Each phase goes live only after Goldy's OK. Every time a change goes live, the announcement includes
    https://sewmischief.github.io/Dodgy/.

---

## 3. Target shape

| Place | Job | Built from today's |
| --- | --- | --- |
| **Home** | Follows the current event: a season strip of events by state, the current event's to-do list and tools while setting up, and Track's next game once live. A bottom dock opens Library, Sandbox, Archive, and Stats. | Home tiles, Home tile widget |
| **Events** | One workspace per event: Overview, Layouts, Teams, Schedule, Travel, Track, Stats, Notes, plus Shortcuts. | Build list, Rosters, Track home, Stats |
| **Library** | What stays put: teams and players, bunker kits, rules, templates, staff, and history (results of closed events). | Team pages, Rosters copies, Bunker library, Rulebook |
| **Sandbox** | Layouts with no event: drills, ideas, and lanes-only fields. Share as a file or a read-only link, and move into an event later. | Build list |
| **Archive** | Closed events packed into one file each, read only, reopenable, and copyable as a new event. | Nothing |

Plan, Review, the 3D walk, the 2D editor, Track, and Stats keep working the way they do now. They simply open
inside an event or a Sandbox layout. Rules (the rulebook search) stays as it is, reachable from Home's top row.

![Data model](restructure/data-model.png)

---

## 4. Data model

All storage stays on the iPad in IndexedDB through `idb-keyval`, like today. New code goes in `src/events/`.
Keep `Layout`'s inner shape unchanged so the editor, Plan, Review, and 3D need almost no changes.

```ts
// src/events/types.ts
export type EventStatus = 'setup' | 'live' | 'closed';
// 'setup'  = created, being filled in (default)
// 'live'   = the weekend is on; Home turns into Track (set by the Go live button only)
// 'closed' = packed into the Archive (set by Close out only); Reopen puts it back to 'setup'

export interface DodgyEvent {
  id: string;
  name: string;               // "Season Opener 2027", always with its year
  place?: string;             // same as Layout.event.place, e.g. "Kissimmee, FL"
  notes?: string;             // same as Layout.event.notes (the World Cup notes live there today)
  start?: string;             // YYYY-MM-DD, information only, never triggers anything
  end?: string;
  status: EventStatus;
  createdAt: number;
  updatedAt: number;
  liveAt?: number;
  closedAt?: number;
  templateId?: string;
  layoutIds: string[];        // first one is the main field
  /** Phase 1: the existing Pro Tournament record (rosters, games, brackets, matches point at it). */
  tournamentId?: string;
  /** Phase 3+: Library team ids entered in this event, with the roster as played. */
  entries?: Entry[];
  checklist: ChecklistItem[];
  trip?: Trip;
  shortcuts?: EventShortcuts;
  /** Set by the migration: where this event came from. */
  migratedFrom?: { layoutId?: string; tournamentIds?: string[] };
}

export interface Entry {
  teamId: string;             // Library team id
  roster: Player[];           // the roster as played at this event (snapshot), Player from src/track/types.ts
}

export interface ChecklistItem {
  id: string;
  text: string;
  done?: boolean;
  doneAt?: number;
  by?: string;                // staff name
  due?: string;               // optional YYYY-MM-DD, only shown, never enforced
  opens?: 'layouts' | 'teams' | 'schedule' | 'travel' | 'track' | 'notes'; // tapping the item jumps there
}

export interface Trip {
  people: TripPerson[];
  days: { label: string; text: string }[];          // "Thu", "Fly in, walk the field 4 to 6 pm"
  packing: { id: string; text: string; done?: boolean }[];
  costs: { id: string; label: string; amount?: number }[];
  splitPerPlayer?: boolean;
  hotel?: string;
  notes?: string;
  updatedAt: number;
}

export interface TripPerson {
  id: string;
  name: string;
  role: 'player' | 'staff';
  playerId?: string;          // link to the roster when it's a player
  flightIn?: string;          // free text: "Thu 9:40 am, AS 512"
  flightOut?: string;
  booked?: boolean;
  room?: string;
  ride?: string;
}

export interface EventShortcuts { /* section 6 */ }

// src/lib/types.ts, Layout gains:
//   eventId?: string;   // unset = Sandbox
//   kitId?: string;     // Phase 3, unset = the default kit

// Library (Phase 3), src/library/types.ts
export interface LibraryTeam {
  id: string;
  key: string;                // normalized name, same key src/track/teams.ts uses today for team pages
  name: string;
  ours?: boolean;             // Seattle Uprising
  players: Player[];
  home?: string;
  coaches?: string[];
  staff?: string[];
  photo?: string;
  updatedAt: number;
}
export interface BunkerKit { id: string; name: string; bunkers: BunkerType[]; }   // "2026 kit"
export interface EventTemplate {
  id: string; name: string;  // "NXL Pro event", "Practice or local"
  checklist: Omit<ChecklistItem, 'id'>[];
  packing: string[];
  shortcuts?: EventShortcuts;
  kitId?: string;
}
export interface HistoryRow {   // written at close-out so Stats keeps counting closed events
  eventId: string; eventName: string; end?: string;
  games: Game[];                // Game from src/track/types.ts, Pro only
  teamKeys: string[];
}
```

**IndexedDB keys (new)**

| Key | Holds |
| --- | --- |
| `events:index` | `EventSummary[]` (id, name, status, start, end, updatedAt, layout count) |
| `events:undo` | What the move changed (which layouts got an `eventId`, which events it made), so it can be undone |
| `event:<id>` | `DodgyEvent` |
| `library:teams` | `LibraryTeam[]` (Phase 3) |
| `library:kits`, `library:templates`, `library:history` | Phase 3 and 6 |
| `archive:index`, `archive:<id>` | Closed events: a gzip blob of the event plus its layouts, matches, breakouts, and notes (Phase 6) |
| `backup:pre-events-v1` | The pre-migration copy, without pictures (section 7) |

Existing keys (`layouts:index`, `layout:<id>`, `track:tournaments`, `track:matches`, `track:match:<id>`,
`track:breakouts:<layoutId>`, `track:teamfile:<key>`, `track:prefs`, `photo:<id>`, `settings`, `library`)
stay. Do not rename them.

---

## 5. Home that follows the event

![Home while setting up](restructure/home-setup-lodge.png)
![Home when live](restructure/home-live-linen.png)

- **Top row** stays: logo, Sync, ?, Rules. Theme picking moves to a smaller control (Theme menu like other pages).
- **Season strip**: one card per event this season, in date order (undated ones last), each showing its state:
  Created/Setting up, Live, or Closed. Tapping a card makes it the current event. No timeline math.
- **Current event** = the live event if there is one, else the most recently opened event in `setup`.
- **Setting up** (status `setup`): the event card with its name, place, weekend, a "ready" count (checklist done of total),
  the unfinished checklist items, and two buttons: **Open the event** and **Go live**. Beside it, action
  tiles for the main field: **Plan breakouts**, **Walk the field** (Review and 3D), **Edit the layout**, and a
  dimmed **Track** ("takes over when you go live").
- **Live** (status `live`): the **next game** (from the event's schedule: the first upcoming game for our team),
  their last result, our plan (the team page's plan box), the saved breakout, a field picture, and one big
  **Start tracking this game** button that opens Track with both teams filled in. Beside it: today's games and
  scores, Stats so far, and the opponent's team page. A **Close out** button appears when the last game has a
  score, but nothing closes by itself.
- **No current event**: the strip plus a big **New event** button and a link to the Sandbox.
- **Dock** along the bottom: Library, Sandbox, Archive, and Stats.

---

## 6. Per-event shortcuts and settings

![Shortcuts](restructure/event-shortcuts-lodge.png)

Stored on the event (`DodgyEvent.shortcuts`) and edited from the event's **Shortcuts** button. A new event (or a
template) can copy the last event's settings.

```ts
export interface EventShortcuts {
  /** Where the app opens while this event is live. Ignored in setup and closed. */
  openTo: 'home' | 'event' | 'track-next' | 'walk3d' | 'schedule' | 'last';
  /** For openTo 'walk3d': where to stand, in field feet, and which way to look. */
  walkSpot?: { x: number; y: number; heading: number };
  /** Up to 4 pages pinned to the top bar of every screen while the event is current. */
  pins: Array<{ kind: 'breakout' | 'team' | 'walk3d' | 'schedule' | 'layout' | 'stats'; ref?: string; label: string }>;
  track: { watching: 'ours' | 'both' | 'opponent'; prefillLineup: boolean; bigButtons: boolean };
  field: { keepAwake: boolean; sunTheme?: ViewStyle; reviewLayers?: Partial<Record<MarkLayer, boolean>> };
  offline: { savedAt?: number; bytes?: number };   // "Save everything for offline" result
  quickNote: { target: 'team' | 'personal'; tagOpponent: boolean };
}
```

Rules:
- `openTo` only applies while the event is `live`, and only on a cold start (not when returning from the
  background). Holding the logo for one second always goes to Home.
- `keepAwake` uses the Screen Wake Lock API (`navigator.wakeLock.request('screen')`, Safari 16.4 and later) on
  Track, Plan, Review, and Home while live; re-request it on `visibilitychange`.
- `sunTheme` switches the look only while live and restores the user's own theme after.
- "Save everything for offline" walks the event's layouts, photos, rulebook, and 3D models so the service worker
  and IndexedDB hold them, then records the size.
- The quick note button writes a `LayoutNote` on the main layout, tagged with the current opponent when asked.

---

## 7. Migration of existing data (runs once, automatically)

Run on launch, once, in `src/events/migrate.ts`, and add `'events-v1'` to the `settings.seeded` list when done
(it is a list of strings today). It must be idempotent, must never delete anything, and must be undoable.

1. **Back up first.** Copy every existing key's value into `backup:pre-events-v1` (one object), **except
   pictures** (`photo:*`, team and player photos inside team files, 3D models): the migration never touches them, and
   copying them would double the space they take. Phase 1b adds a "Download backup" action (in the ? guide)
   that shares it as a file.
   **Undo:** `undoEvents()` deletes the `event:*` and `events:*` keys, removes `eventId` from the layouts listed
   in `events:undo`, and swaps `'events-v1'` for `'events-v1-off'` in `settings.seeded`, so the move stays
   undone. Your profile › Undo a data move runs the undo, or lets the move run again next launch (Plan B step 1
   replaced the old `?undo-events` and `?redo-events` addresses). The pre-move backup is about 90 KB on today's data.
2. **Pro tournaments become events.** For each `Tournament` whose division is Pro (no `division`, or it matches
   /pro/i and not /wnxl|semi|d\d|div/i), group by `t.event ?? t.name` **plus year** (from the layout's start
   date, else the year in the name, else the year the tournament was created). Each group becomes one `DodgyEvent`
   with `tournamentId` set. If a group somehow has two Pro tournaments, link the most recently updated one and note
   the other in `migratedFrom` (both are kept). Its layout (`t.layoutId`) goes into `layoutIds`, and that layout
   gets `eventId`. The event's name is the group name with its year added if missing ("World Cup 2021").
   Place, start, end, and notes come from the layout's `event` details.
3. **Other divisions are parked.** WNXL, Semi-Pro, and D2 tournaments are not linked and not changed. New screens
   hide them. Keep them reachable from one "Other divisions (later)" list so nothing is lost.
4. **Layouts with tournament details but no event yet** (`layout.event` has a name or a start date, **and step 2
   did not already link the layout**) become their own `DodgyEvent`. Name from `layout.event.name ?? layout.name`,
   with the year added if missing; place, start, end, and notes from `layout.event`. Two events that end up with
   the same name and year are one event: the most recent layout is the main field, and the other joins it.
5. **Everything else goes to the Sandbox** (no `eventId`).
6. **Status:** every migrated event starts in `setup`. Events whose end date has passed get a gentle "Close out?"
   prompt on their card. Never close automatically.
7. **Keep `Layout.event` in sync** (write-through from the event) so older share files and codes still carry the
   tournament details. Write-through merges (it never drops a field), and the migration itself does not rewrite
   layouts' `event` details; the first write-through happens when someone edits the event. Old layout codes, `.dodgy.json` files, and tournament files must still import: an imported
   layout lands in the Sandbox unless the file is an event file.
8. **Seeds:** the World Cup 2021 and 2026 seeds (src/track/seedWorldCup*.ts, src/lib/seed.ts) should create their
   events too when they run on a fresh install.

Expected result on Goldy's iPad today: two events, "World Cup 2021" (layout "World Cup", 48 bunkers, Pro X-Ball
tournament with 20 teams, place and notes from the layout, whose details say "NXL World Cup") and "World Cup 2026" (its layout plus the Pro X-Ball tournament with 24 teams; the WNXL Pro,
Semi-Pro, and Division 2 tournaments parked), and any other layouts in the Sandbox. Division strings in the data are
"Pro X-Ball", "WNXL Pro X-Ball", "Semi-Pro X-Ball", and "Division 2 X-Ball".

Phase 3 adds a second step (`'library-v1'`): merge every Pro `Tournament.teams` copy into `LibraryTeam`s by the same
normalized name key that team pages use, move `TeamFile` data (plan, photo, notes) onto them, and give each event
`entries` with the roster as played. Rename-safe team notes sync (key by event id plus layout id instead of layout
name), with a one-time re-key of existing synced notes, waits for Phase 7 (online).

---

## 8. Sharing between iPads

| Thing | Today | After |
| --- | --- | --- |
| One layout | Code to paste, or a layout file | Same, plus a read-only link from the Sandbox (Phase 7, uses the existing free Firebase project) |
| A whole event | Not possible | One `.dodgy` event file: layouts, Pro teams, checklist, schedule, and the trip |
| Team notes | Sync online (parked), matched by layout name | Matched by event and layout, so renaming is safe (Phase 7) |
| Tracked matches | A file per match, combined across staff | Unchanged, tagged with the event |
| The trip | Not in the app | In the event file (Phase 4); syncs to the whole team with the team code (Phase 7) |
| The Library | Not possible | One Library file, so a second coach's iPad matches |

---

## 9. Build phases

Each phase is its own pull request, goes live when merged (after Goldy's OK), and must pass `npm run typecheck`
and `npm run build`. Every PR with UI changes includes screenshots in the Lodge and Linen themes (theme ids
`lodge` and `linen` after Phase 0). To take screenshots: run `npm run build`, serve with `npx vite preview`, set
IndexedDB `keyval-store` key `settings` to include `viewStyle` (and `bodyColor` and `capColor` from
`src/lib/look.ts`), then reload.

Order: 0 renames, 1a data, 1b Build list, 2 Home and the event workspace, 3 Library, 4 Travel, 5 Sandbox,
6 Archive, 7 Online.

Added Dec 11 (see [features-plan.md](features-plan.md)): 2b offline field mode and 5b share links from the
Sandbox.

Done so far: Phase 0 (PR #66), Phase 1a (PR #67), and Phase 1b (Build, Plan, and Review lists grouped by event;
the Track list and Rosters picker put Pro first; the backup and undo buttons live in Build's ? guide). Phase 2 part one (the Home in section 5, with a dock of Build, Plan, Review, Track, and Stats until
Library and Archive exist; Home keeps the old section tiles while there are no events) is done too. Part two is done
too: each event's own page (Overview, Layouts, Notes, and Shortcuts; Teams, Schedule, Track, and Stats open those
screens for the event's tournament), and these shortcuts: where the app opens on a fresh start while live, keep the
screen awake, a field-side theme while live, and up to 4 pins. Pins show on Home rather than on every screen's top
bar, to keep every page simple. Still to come from section 6: the Track defaults, "Save everything for offline",
and the quick note.

**Sandbox change (Goldy, Dec 11), done:** the Sandbox is its own section on Home, a stripped-down playground to make
layouts, save them, walk them, and plan on them. Goldy picked designs A and C together (pictures in the project files,
`sandbox/`): Home has a big Sandbox panel (last fields, + New field, Open the Sandbox); opening the Sandbox lands
straight in the last field (C) with Make, Walk, and Plan at the top and a ☰ side list of fields that ends with
"All fields ›", which opens the shelf (A): every field with Make, Walk, and Plan, and three ways to start (blank field,
copy an event field, lanes only). No Track, Stats, rosters, team notes, or field photo in there. Sandbox fields are
plain layouts with no event; code in `src/sandbox/`. This replaces Phase 5's screen; the read-only share link still
waits for Phase 7.

### Phase 0: renames and smaller pictures

Ships: Cozy → **Linen** and Woodsy → **Lodge** (ids, names, CSS, home icons, theme posters, guide text, and a
launch-time map of saved `cozy` and `woodsy` settings), Study → **Review** in the code (section ids, props, CSS
classes, guide page ids, and a map of any saved `study` value), Track's inner stats page renamed from
`review` to `stats` in the code (so "review" means only the Review section), all old names read through
`src/lib/renames.ts`, and field photos stored at most 1600 px at JPEG
quality 0.75 from now on.

Acceptance: someone on Cozy before the update opens the app in Linen with the same colors; no "Study", "Cozy",
or "Woodsy" left in the code or on screen (old ids only in the mapping); typecheck and build pass.

### Phase 1a: the Event record and the automatic move (no screen changes)

Ships:
- `src/events/types.ts`, `src/events/store.ts` (list, load, save, delete, with `events:index`), and
  `src/events/migrate.ts` (section 7, steps 1 to 8, with the backup and `undoEvents()`).
- `src/lib/names.ts` with the section names (Events, Library, Sandbox, Archive) for the new UI.
- `Layout.eventId` (optional).
- Nothing on screen changes yet. The events load only when a screen asks for them, so launch stays fast.

Acceptance:
- On a copy of today's data, the migration produces the events listed in section 7, and running it twice changes
  nothing.
- `backup:pre-events-v1` exists, holds no pictures, and Your profile › Undo a data move puts everything back as it was.
- No layout, tournament, match, breakout, team page, or note is lost; counts before and after match.
- Nothing changes state by date.

### Phase 1b: the Build list grouped by event

Ships:
- **Build list grouped by event**: a header per event (name, place, dates, status chip), its layouts under it,
  and a **Sandbox** group for layouts with no event. **+ New layout** asks: which event, or Sandbox. The ⋯ menu
  gains **Move to an event** and **Move to the Sandbox**.
- An **event info sheet** (replaces Edit info for event layouts): name, place, start, end, notes, and status
  buttons **Go live**, **Back to setup**, and **Close out** (Close out only sets `closed` in this phase; packing
  comes in Phase 6). Editing writes through to `Layout.event`.
- Rosters and Track pickers show events (Pro) first, with parked divisions under "Other divisions (later)".
- **Download backup** and **Undo the event move** in the ? guide.

Acceptance: renaming an event updates the header and `Layout.event.name` on its layouts; a layout moved to the
Sandbox and back keeps its bunkers, layers, notes, and breakouts; screenshots in Lodge and Linen.

### Phase 2: Home and the event workspace

Ships: the Home in section 5, the event workspace tabs (Overview with ready check and status buttons, Layouts,
Teams, Schedule, Track, Stats, Notes), the shortcuts and settings in section 6, and Track and Stats opening inside
the current event (no tournament picker). Teams here come from the event's tournament until Phase 3.

Acceptance: Go live switches Home to the next-game view; Back to setup switches it back; `openTo` works on a cold
start only while live; holding the logo reaches Home; keep-awake holds while live; pins appear in the top bar.

![Event overview](restructure/event-overview-lodge.png)

### Phase 3: Library

Ships: Library screen (Teams, Rosters, Bunker kits, Rules, History, Staff, Templates), `LibraryTeam` merge
migration (`library-v1`, with its own backup and undo), event `entries` with roster snapshots, bunker kits (today's
bunker library becomes "2026 kit"; layouts get `kitId`), and event templates ("NXL Pro event", "Practice or
local", "Copy last year's").

Acceptance: fixing a player in the Library shows in every event in `setup` or `live`, but not in closed events;
team pages keep their notes; a layout keeps its look when a new kit is added; New event from a template fills the
checklist and packing list.

![Library](restructure/library-linen.png)
![New event](restructure/new-event-linen.png)

**Done (Dec 11):** Library is the sixth button in Home's dock (`src/library/`). Teams and rosters, split into Pro,
Semi-Pro, and WNXL; Bunker kits; History; Staff; Templates; and a Rules link. The move (`library-v1`, backup
`backup:pre-library-v1`, undo and redo in Your profile › Undo a data move) builds one team per name from every Pro
tournament, newest roster first. World Cup 2026's Semi-Pro (33) and WNXL (12) teams are added once
(`library-wc26-divs`) by name only: PBLeagues shows those rosters only when signed in, so each team has "Paste from
PBLeagues". New event has "Start from" a template. Kept simpler than planned, to stay lean: one kit for now (no
`kitId` yet; layouts keep today's sizes), team page notes stay keyed by team name, Staff is the same list Track uses,
and "Copy last year's" waits for Archive.

### Phase 4: Travel

Ships: the Travel tab (who is going, flights, rooms, rides, days, packing list, and costs) and a shareable one-page
trip sheet (image or PDF). Stored on the iPad and in the event file; team sync waits for Phase 7.

![Travel](restructure/event-travel-linen.png)

### Phase 5: Sandbox

Ships: the Sandbox screen (cards with a field picture, filters for Shared, Lanes only, and Drafts), lanes-only
layouts on a blank field, sharing as a file, and Move to an event.

![Sandbox](restructure/sandbox-lodge.png)

### Phase 6: Archive

Ships: Close out (checks that tracked matches are combined and scores are in; asks what to keep; travel details
and photos are optional), packing into `archive:<id>` with `CompressionStream('gzip')`, removing the live copies
only after the pack is verified, `library:history` rows so Stats and team pages still count the event, the Archive
screen, Reopen, Copy as new event, and Share file.

Acceptance: a closed event's results still appear in Stats and team pages; Reopen restores everything exactly;
the packed size is shown.

![Close out](restructure/close-out-lodge.png)
![Archive](restructure/archive-linen.png)

**Done (Dec 11), kept lean (Goldy: small files, text is best):** Archive is in Home's dock (`src/archive/`). ✓ Close
out anywhere (Home, the event page, or Build's Event info) packs the event into one plain JSON text file,
`archive:<id>` (layouts, layers, breakouts, tournament, and tracked matches; about 40 KB for a World Cup). The
layouts leave the live lists only after the pack reads back whole. The tournament and matches stay live, so Stats and
team pages keep counting them without reading the Archive. No gzip: text stays readable and is already small. A
shared file leaves out field photos, recordings, to-dos, and any notes that aren't the team's. Reopen (here, on Home,
or on the event page) puts everything back.
Copy as new event, Share file, and Import archive file work. The close-out checks in the mockup wait for later.
Travel (Phase 4) waits too (Goldy, Dec 11).

### Phase 7: Online (after everything else is reliable, and only when Goldy asks)

Ships: Firebase (free plan) turned back on and tested, rename-safe team notes sync with the one-time re-key, trip
sync with the team code, and a read-only Sandbox share link (a small Firebase document plus a viewer page).

---

## 10. Not now

Other divisions, accounts and logins, permissions, paid services of any kind, and any date-driven automation. Keep the code shaped so they
can be added later (for example, `Entry` can gain a `division` field).
