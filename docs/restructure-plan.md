# Dodgy restructure plan: events, Library, Sandbox, and Archive

Status: **approved direction, not built yet** (Dec 11, 2026). This file is the brief for whoever builds it.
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
3. **Travel is visible to the whole team** (same reach as team notes, via the team code). Accounts, logins,
   and security come later. Don't build permissions now.
4. **Plan and Review don't have to be Home tiles.** Goldy wants a bold Home: **Home follows the current event's
   state** (see section 5).
5. **Names:** the stand-alone layouts section is called **Sandbox** (decided). "Events", "Library", and
   "Archive" are placeholders that Goldy may still rename. Put every section name in one constants file
   (`src/lib/names.ts`) so a rename is a one-line change.
6. **Per-event shortcuts and settings**, such as "open straight to this page" for when time is short (section 6).
7. "Study" was renamed **Review** in PR #63, so this plan says Review. The mockup pictures were made just
   before that rename and still say Study in a few places.
8. Standing project rules: use the Oxford comma in all UI text, docs, and PR text. Plain, friendly wording in
   the UI. Goldy prefers changes merged and made live without asking ("just make it live") unless they say hold.
   Every time a change goes live, the announcement includes https://sewmischief.github.io/Dodgy/.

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
  name: string;               // "Season Opener 2027"
  venue?: string;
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
  /** Phase 2+: Library team ids entered in this event, with the roster as played. */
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
//   kitId?: string;     // Phase 2, unset = the default kit

// Library (Phase 2), src/library/types.ts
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
| `event:<id>` | `DodgyEvent` |
| `library:teams` | `LibraryTeam[]` (Phase 2) |
| `library:kits`, `library:templates`, `library:history` | Phase 2 and 6 |
| `archive:index`, `archive:<id>` | Closed events: a gzip blob of the event plus its layouts, matches, breakouts, and notes (Phase 6) |
| `backup:pre-events-v1` | The full pre-migration copy (section 7) |

Existing keys (`layouts:index`, `layout:<id>`, `track:tournaments`, `track:matches`, `track:match:<id>`,
`track:breakouts:<layoutId>`, `track:teamfile:<key>`, `photo:<id>`, `settings`, `library`) stay. Do not
rename them.

---

## 5. Home that follows the event

![Home while setting up](restructure/home-setup-lodge.png)
![Home when live](restructure/home-live-linen.png)

- **Top row** stays: logo, Sync, ?, Rules. Theme picking moves to a smaller control (Theme menu like other pages).
- **Season strip**: one card per event this season, in date order (undated ones last), each showing its state:
  Created/Setting up, Live, or Closed. Tapping a card makes it the current event. No timeline math.
- **Current event** = the live event if there is one, else the most recently opened event in `setup`.
- **Setting up** (status `setup`): the event card with its name, venue, weekend, a "ready" count (checklist done of total),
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

Run on launch behind `settings.seeded` flag `'events-v1'`, in `src/events/migrate.ts`. It must be idempotent
and must never delete anything.

1. **Back up first.** Copy every existing key's value into `backup:pre-events-v1` (one object). Add a
   "Download backup" action (in the Library or the ? guide) that shares it as a file.
2. **Pro tournaments become events.** For each `Tournament` whose division is Pro (no `division`, or it matches
   /pro/i and not /wnxl|semi|d\d|div/i), group by `t.event ?? t.name`. Each group becomes one `DodgyEvent` with
   `tournamentId` set (if a group somehow has two Pro tournaments, link the newest and note the other in
   `migratedFrom`). Its layout (`t.layoutId`) goes into `layoutIds`, and that layout gets `eventId`.
3. **Other divisions are parked.** WNXL, Semi-Pro, and D2 tournaments are not linked and not changed. New screens
   hide them. Keep them reachable from one "Other divisions (later)" list so nothing is lost.
4. **Layouts with tournament details but no event yet** (`layout.event` has a name or a start date) become their
   own `DodgyEvent`. Name from `layout.event.name ?? layout.name`; venue, start, and end from `layout.event`.
5. **Everything else goes to the Sandbox** (no `eventId`).
6. **Status:** every migrated event starts in `setup`. Events whose end date has passed get a gentle "Close out?"
   prompt on their card. Never close automatically.
7. **Keep `Layout.event` in sync** (write-through from the event) so older share files and codes still carry the
   tournament details. Old layout codes, `.dodgy.json` files, and tournament files must still import: an imported
   layout lands in the Sandbox unless the file is an event file.
8. **Seeds:** the World Cup 2021 and 2026 seeds (src/track/seedWorldCup*.ts, src/lib/seed.ts) should create their
   events too when they run on a fresh install.

Expected result on Goldy's iPad today: two events, "World Cup 2021" (layout "World Cup", 48 bunkers, Pro X-Ball
tournament with 20 teams) and "World Cup 2026" (its layout plus the Pro X-Ball tournament with 24 teams; the WNXL Pro,
Semi-Pro, and Division 2 tournaments parked), and any other layouts in the Sandbox. Division strings in the data are
"Pro X-Ball", "WNXL Pro X-Ball", "Semi-Pro X-Ball", and "Division 2 X-Ball".

Phase 2 adds a second step (`'library-v1'`): merge every Pro `Tournament.teams` copy into `LibraryTeam`s by the same
normalized name key that team pages use, move `TeamFile` data (plan, photo, notes) onto them, and give each event
`entries` with the roster as played. Rename-safe team notes sync (key by event id plus layout id instead of layout
name) also lands in Phase 2, with a one-time re-key of existing synced notes.

---

## 8. Sharing between iPads

| Thing | Today | After |
| --- | --- | --- |
| One layout | Code to paste, or a layout file | Same, plus a read-only link from the Sandbox (Phase 5, uses the existing Firebase project) |
| A whole event | Not possible | One `.dodgy` event file: layouts, Pro teams, checklist, schedule, and the trip |
| Team notes | Sync online, matched by layout name | Matched by event and layout, so renaming is safe (Phase 2) |
| Tracked matches | A file per match, combined across staff | Unchanged, tagged with the event |
| The trip | Not in the app | Syncs to the whole team with the team code (Phase 4) |
| The Library | Not possible | One Library file, so a second coach's iPad matches |

---

## 9. Build phases

Each phase is its own pull request, goes live when merged, and must pass `npm run typecheck` and `npm run build`.
Every PR with UI changes includes screenshots in the Lodge and Linen themes (theme ids `woodsy` and `cozy` in code).
To take screenshots: run `npm run build`, serve with `npx vite preview`, set IndexedDB `keyval-store` key
`settings` to include `viewStyle` (and `bodyColor` and `capColor` from `src/lib/look.ts`), then reload.

### Phase 1: the Event record and the automatic move (start here)

Ships:
- `src/events/types.ts`, `src/events/store.ts` (list, load, save, delete, with `events:index`), and
  `src/events/migrate.ts` (section 7, steps 1 to 8).
- `src/lib/names.ts` with the section names (Events, Library, Sandbox, Archive) used by all new UI.
- `Layout.eventId` (optional).
- **Build list grouped by event**: a header per event (name, venue, dates, status chip), its layouts under it,
  and a **Sandbox** group for layouts with no event. **+ New layout** asks: which event, or Sandbox. The ⋯ menu
  gains **Move to an event** and **Move to the Sandbox**.
- An **event info sheet** (replaces Edit info for event layouts): name, venue, start, end, and status buttons
  **Go live**, **Back to setup**, and **Close out** (Close out only sets `closed` in this phase; packing comes in
  Phase 6). Editing writes through to `Layout.event`.
- Rosters and Track pickers show events (Pro) first, with parked divisions under "Other divisions (later)".

Acceptance:
- On a copy of today's data, the migration produces the events listed in section 7, and running it twice changes
  nothing.
- `backup:pre-events-v1` exists and the backup can be shared as a file.
- No layout, tournament, match, breakout, team page, or note is lost; counts before and after match.
- Renaming an event updates the header and `Layout.event.name` on its layouts.
- A layout moved to the Sandbox and back keeps its bunkers, layers, notes, and breakouts.
- Nothing changes state by date.
- Typecheck and build pass; screenshots in Lodge and Linen.

### Phase 2: Library

Ships: Library screen (Teams, Rosters, Bunker kits, Rules, History, Staff, Templates), `LibraryTeam` merge
migration (`library-v1`), event `entries` with roster snapshots, bunker kits (today's bunker library becomes
"2026 kit"; layouts get `kitId`), event templates ("NXL Pro event", "Practice or local", "Copy last year's"),
and rename-safe team notes sync.

Acceptance: fixing a player in the Library shows in every event in `setup` or `live`, but not in closed events;
team pages keep their notes; a layout keeps its look when a new kit is added; New event from a template fills the
checklist and packing list.

![Library](restructure/library-linen.png)
![New event](restructure/new-event-linen.png)

### Phase 3: Home and the event workspace

Ships: the Home in section 5, the event workspace tabs (Overview with ready check and status buttons, Layouts,
Teams, Schedule, Track, Stats, Notes), the shortcuts and settings in section 6, and Track and Stats opening inside
the current event (no tournament picker).

Acceptance: Go live switches Home to the next-game view; Back to setup switches it back; `openTo` works on a cold
start only while live; holding the logo reaches Home; keep-awake holds while live; pins appear in the top bar.

![Event overview](restructure/event-overview-lodge.png)

### Phase 4: Travel

Ships: the Travel tab (who is going, flights, rooms, rides, days, packing list, and costs), a shareable one-page
trip sheet (image or PDF), and trip sync with the team code (visible to the whole team).

![Travel](restructure/event-travel-linen.png)

### Phase 5: Sandbox

Ships: the Sandbox screen (cards with a field picture, filters for Shared, Lanes only, and Drafts), lanes-only
layouts on a blank field, a read-only share link (a small Firebase document plus a viewer page), and Move to an
event.

![Sandbox](restructure/sandbox-lodge.png)

### Phase 6: Archive

Ships: Close out (checks that tracked matches are combined, scores are in, and notes are synced; asks what to keep;
travel details and photos are optional), packing into `archive:<id>` with `CompressionStream('gzip')`, removing
the live copies only after the pack is verified, `library:history` rows so Stats and team pages still count the
event, the Archive screen, Reopen, Copy as new event, and Share file.

Acceptance: a closed event's results still appear in Stats and team pages; Reopen restores everything exactly;
the packed size is shown.

![Close out](restructure/close-out-lodge.png)
![Archive](restructure/archive-linen.png)

---

## 10. Not now

Other divisions, accounts and logins, permissions, and any date-driven automation. Keep the code shaped so they
can be added later (for example, `Entry` can gain a `division` field).
