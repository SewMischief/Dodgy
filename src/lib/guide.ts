/**
 * The ? guide: what everything on each page is, and a first-time setup walk-through per section.
 * Each spot names one thing you can see. `find` says where it is on screen:
 *   'btn:Text'  = a button (or tab, chip, select) whose words start with Text
 *   anything else = a CSS selector
 * A list tries each in turn. Spots that aren't on screen right now are left out, so the guide
 * only ever shows what is actually on the page.
 */

export type GuidePage =
  | 'home'
  | 'build-list'
  | 'build-editor'
  | 'plan-walk'
  | 'review-walk'
  | 'build-3d'
  | 'plan-3d'
  | 'review-3d'
  | 'library'
  | 'rosters'
  | 'team-pages'
  | 'team-page'
  | 'home-tile'
  | 'rules'
  | 'track-home'
  | 'track-tour'
  | 'match'
  | 'breakout'
  | 'stats'
  | 'stats-team'
  | 'event'
  | 'sandbox'
  | 'sandbox-shelf'
  | 'library-home'
  | 'archive'
  | 'profile';

export type GuideSection = 'home' | 'build' | 'plan' | 'review' | 'track' | 'stats' | 'rules' | 'sandbox' | 'library';

export interface GuideSpot {
  find: string | string[];
  name: string;
  text: string;
}

export interface PageGuide {
  section: GuideSection;
  title: string;
  about: string;
  spots: GuideSpot[];
}

export const SECTION_NAMES: Record<GuideSection, string> = {
  home: 'Getting started',
  build: 'Build',
  plan: 'Plan',
  review: 'Review',
  track: 'Scout',
  stats: 'Stats',
  rules: 'Rulebook',
  sandbox: 'Fields',
  library: 'Library',
};

// Things that show on almost every page.
const MODE_TABS: GuideSpot = { find: '.mode-tabs', name: 'Prep, Live, and Review', text: 'The pages inside the mode you are in. The side bar (along the bottom on a phone) switches between Prep, Live, and Review.' };
const HELP_BTN: GuideSpot = { find: '.guide-btn', name: '? Guide', text: 'This guide. It explains the page you are on, and keeps your notes.' };
const THEME_BTN: GuideSpot = { find: 'btn:Theme', name: 'Theme', text: 'Changes the colors and scenery. Your layouts and stats stay the same.' };
const MORE_BTN: GuideSpot = { find: ['[aria-label="More"]', 'btn:⋯'], name: '⋯ More', text: 'Extra options for this page.' };
const COMMON = [MODE_TABS, HELP_BTN];

// Pieces shared by the 2D field pages (Build, Plan, Review).
const FIELD_2D: GuideSpot = { find: '.konvajs-content canvas', name: 'The field', text: 'Your layout from above. Pinch to zoom, drag with two fingers to move around.' };
const DIM_2D: GuideSpot = { find: '.dim-btn:first-of-type', name: '2D button', text: 'Shows the flat field from above.' };
const DIM_3D: GuideSpot = { find: '.dim-btn:last-of-type', name: '3D button', text: 'Walk the field in 3D, life size.' };
const LAYOUT_NAME: GuideSpot = { find: '.title-btn', name: 'Layout name', text: 'The layout you have open.' };
const BACK_LAYOUTS: GuideSpot = { find: 'btn:‹ Layouts', name: '‹ Layouts', text: 'Back to the list of layouts.' };
const SIGHT: GuideSpot = { find: 'btn:Sightlines', name: 'Sightlines', text: 'Drag the crosshair to a spot. Places a player there can’t see go dark.' };
const SUN: GuideSpot = { find: 'btn:☀️ Sun', name: '☀️ Sun', text: 'Place the sun to see shadows. Middle of the circle = high sun, edge = low sun.' };
const PICTURE: GuideSpot = { find: 'btn:Slide', name: 'Slide', text: 'Adds what you see to the slide tray as a 16:9 slide for meeting decks. Share sends them all at once.' };
const CARDS: GuideSpot = { find: ['.fc-head', '.fc-chip'], name: 'Menu cards', text: 'Hold ⠿ and drag to move a card anywhere; let go near an edge and it snaps there. – folds it into a small chip; tap the chip to open it again. Each one remembers where you left it. Fold on the side bar turns it into a Menu chip too.' };
const UNDO: GuideSpot = { find: ['[aria-label="Undo"]'], name: 'Undo', text: 'Takes back your last change. Redo next to it puts it back.' };

// 3D pieces.
const SHOT: GuideSpot = { find: 'btn:Shot Dynamics', name: 'Shot Dynamics', text: 'In the logo menu. Shooter height and paint, for lanes, opps, and Shot sim.' };
const HEIGHTS: GuideSpot = { find: '.mark-heights', name: 'Heights', text: 'Slide each end of a lane or bounce, and the spot it bounces off, up or down. A bounce goes only as high as its bunker. Lanes start at Shot Dynamics’ height until you slide Barrel.' };
const SIM: GuideSpot = { find: 'btn:Shot sim', name: 'Shot sim', text: 'In the logo menu’s Options. Puts a shot on the field, from our blue player to their red one: drag Start and Target, then set the barrel height, target height, speed, and spread. The count is how many of 60 balls hit a standing player at the target. Red lines hold 95 of 100 balls. ✕ closes the card and keeps the shot.' };
const V3: GuideSpot[] = [
  { find: '.view3d-canvas canvas', name: 'The 3D view', text: 'Drag to look around. Pinch to zoom in.' },
  { find: '.minimap', name: 'Little map', text: 'Tap a spot to jump there. The blue drop points where you’re looking.' },
  { find: '.stick', name: 'Move stick', text: 'Push to walk. A small push creeps, a full push runs.' },
  { find: '.hstick', name: 'Height stick', text: 'Tap ▲ or ▼ for the next height: prone, kneel, crouch, stand, 20 ft, 50 ft, sky. Or hold the label and push it up or down to rise or sink; it springs back when you let go.' },
  { find: 'btn:Overhead', name: 'Overhead View', text: 'Looks straight down at the whole field.' },
  { find: 'btn:Shadows', name: 'Shadows', text: 'Turns bunker shadows on or off.' },
  { find: '.dim-btn.on', name: '3D button', text: 'Lit up because you’re in 3D now.' },
];

export const GUIDES: Record<GuidePage, PageGuide> = {
  home: {
    section: 'home',
    title: 'Home',
    about: 'The layout is the home page. Tap it to plan on it; everything else is at the bottom, in reach of your thumb.',
    spots: [
      { find: '.start-event', name: 'Event', text: 'The event that is Live, or the one being set up next. Tap it to change events.' },
      HELP_BTN,
      { find: '.start-field', name: 'Layout', text: 'The default layout, or the active tournament’s if none is picked. Tap it to open Plan on it. Pick the default in the logo menu, or on a field in Fields.' },
      { find: 'btn:Walk in 3D', name: 'Walk in 3D', text: 'Walk the layout in 3D, look only.' },
      { find: 'btn:Change field', name: 'Change field', text: 'Opens Fields: every layout, and New.' },
      { find: 'btn:Plan', name: 'Plan', text: 'Breakouts, lanes, zones, and names on the layout.' },
      { find: 'btn:Scout', name: 'Scout', text: 'Track points live, for us and other teams.' },
      { find: 'btn:Review', name: 'Review', text: 'Games and stats.' },
    ],
  },

  sandbox: {
    section: 'sandbox',
    title: 'Fields › A field',
    about: 'Make a field, walk it, and plan on it. Everything saves on this device by itself; Save or send › Save to Files keeps a copy for good.',
    spots: [
      ...COMMON,
      { find: '.dm-btn', name: 'Logo menu', text: 'Tap the logo for Build (place bunkers), Walk (look around), Plan (draw lanes, bounces, and breakouts), and Play (move and shoot as a player). Switch has your other fields, New field, and Rename. Below are Show Layers, Options, Save or send, and settings. In Build, Delete this field is in Field settings. Hold and drag the logo to move it.' },
      { find: '.fm-plan:has(.fm-plan-tools)', name: 'Plan tools', text: 'Draw a lane, a bounce, or a breakout right here, then tap Done. The logo menu shows or hides each layer.' },
      HEIGHTS,
      { find: '.fc-bunkers', name: 'Bunkers', text: 'Tap a bunker to add it in the middle of the view, or drag it onto the field. Grid, 45°, and Mirror are the checks at the bottom. Pick a bunker and Color shows there too, for that bunker alone.' },
      { find: '.bb-turn', name: 'Turn', text: 'Drag the blue bubble around the bunker to turn it. With 45° checked it clicks onto each 45° mark; unchecked, it turns freely.' },
      { find: '.bb-stake', name: 'Stake it down', text: 'The hammer locks the bunker in place. Picked again, a staked bunker shows only the yellow hammer, to pull up the stakes.' },
      { find: '.bb-del', name: 'Delete', text: 'The red ✕ deletes the bunker.' },
      { find: '.fm-dim', name: '2D / 3D', text: 'Bottom right. In Build it switches to Overhead View, straight down over the field; one more ▲ on the height stick past Sky does the same.' },
      SHOT,
      SIM,
    ],
  },
  'library-home': {
    section: 'library',
    title: 'Library',
    about: 'The things every event uses: teams and rosters, bunker kits, history, staff, and templates. Keep them current once.',
    spots: [
      ...COMMON,
      { find: 'btn:👥 Teams', name: 'Teams and rosters', text: 'Every team, with its players. Tap a team to change its roster. Open events get the change too.' },
      { find: 'btn:🧱 Bunker kits', name: 'Bunker kits', text: 'The real size of every bunker. Every layout uses the kit.' },
      { find: 'btn:🏆 History', name: 'History', text: 'Every event, with our record.' },
      { find: 'btn:🧑‍🏫 Staff', name: 'Staff', text: 'Everyone who tracks or coaches. Scout uses the same list.' },
      { find: 'btn:🗂 Templates', name: 'Templates', text: 'Ready-made to-do and packing lists for a new event.' },
    ],
  },
  profile: {
    section: 'home',
    title: 'Your profile',
    about: 'Your name and how the app looks and works for you. It stays on this iPad or iPhone only.',
    spots: [
      ...COMMON,
      { find: '.pf-me', name: 'You', text: 'Your name, and the initials and number that tag your team notes.' },
      { find: 'btn:💾 Back up everything', name: 'Back up everything', text: 'One file with everything on this iPad. Save it to Files or iCloud Drive.' },
      { find: 'btn:Restore from a backup', name: 'Restore', text: 'Puts this iPad back exactly as a backup file was. You can undo it.' },
      { find: '.offline-panel', name: 'No internet', text: 'Dodgy opens with no internet once it has been opened with it. Save everything also keeps voice scouting and the physics deck on this device.' },
      { find: 'btn:📥 Import a file', name: 'Import', text: 'Any Dodgy file from AirDrop, Messages, or Files: a match, tournament, layout, archive, or backup. It goes where it belongs.' },
      { find: 'btn:✓ Ready check', name: 'Ready check', text: 'Tap before a weekend: data kept safe, works with no signal, mic allowed. Compare the big version number across staff devices.' },
      { find: '.storage-meter', name: 'Storage', text: 'How much room Dodgy takes on this device.' },
      { find: '.arc-version', name: 'Version', text: 'Which Dodgy this device runs. Update now appears when a new one is waiting.' },
      { find: '.arc-moves', name: 'Undo a data move', text: 'Takes a big data move back out, or lets it run again. Each kept a safety copy.' },
      { find: '.pf-themes', name: 'Theme', text: 'Changes the colors and scenery. Your layouts and stats stay the same.' },
      { find: '.pf-play', name: '3D and Play', text: 'Minimap, shot sound, and where the Play controls sit.' },
    ],
  },
  archive: {
    section: 'library',
    title: 'Archive',
    about: 'Closed events, each packed into one small text file. Their results still count in Stats and on team pages.',
    spots: [
      ...COMMON,
      { find: '.lib-table', name: 'Closed events', text: 'Tap one to open it. Size is how much room it takes.' },
      { find: 'btn:↩ Reopen', name: 'Reopen', text: 'Puts the event back in Build, setting up, with its layouts.' },
      { find: 'btn:⧉ Copy', name: 'Copy as new event', text: 'A new event with the same fields and a fresh to-do list. Good for next year.' },
      { find: 'btn:⬆ Share', name: 'Share file', text: 'Sends the event as one small text file. Import archive file reads it on another iPad.' },
    ],
  },
  'sandbox-shelf': {
    section: 'sandbox',
    title: 'Fields › All fields',
    about: 'Every layout in one place: your free fields first, then each event’s fields. Tap one to drop back into it.',
    spots: [
      ...COMMON,
      { find: '.fh-hero', name: 'Your last field', text: 'The default layout, or the field you used last if none is picked. Build, Walk, or Plan opens it; ⋯ has Make it the default, share, and more.' },
      { find: '.fh-first', name: 'Start a field', text: 'A blank field, lanes only, a copy of an event field, or one someone sent you.' },
      { find: '.fh-card', name: 'Your fields', text: 'Your other fields. Tap one to walk it; + starts a new one.' },
      { find: '.fh-events', name: 'Event fields', text: 'Each event’s fields, with its status. Build, Walk, or Plan opens the event’s own field. Its bunkers stay locked; Build asks before it unlocks them.' },
      { find: 'btn:⎘ Try on a copy', name: 'Try on a copy', text: 'A free copy with the same bunkers and plans. Change it any way you like; the event’s field stays as it is.' },
    ],
  },
  event: {
    section: 'build',
    title: 'An event',
    about: 'Everything for one event in one place. Nothing here moves by date.',
    spots: [
      ...COMMON,
      { find: '.ev-tabs', name: 'Tabs', text: 'Overview, Layouts, and Notes are here. Teams, Schedule, Scout, and Stats open those screens for this event.' },
      { find: 'btn:⚡ Shortcuts', name: '⚡ Shortcuts', text: 'Where the app opens while live, keep the screen awake, a field-side theme, and pins on Home.' },
    ],
  },
  'build-list': {
    section: 'build',
    title: 'Prep › Event setup',
    about: 'Your events and the layouts in each. A layout opens in Fields.',
    spots: [
      ...COMMON,
      THEME_BTN,
      { find: 'btn:📅 Home tile', name: '📅 Home tile', text: 'Pick what the schedule tile on the home page shows.' },
      { find: 'btn:Bunker library', name: 'Bunker library', text: 'The size of every bunker shape, in feet.' },
      { find: 'btn:Import', name: 'Import', text: 'Open a layout someone sent you, from a file or a code.' },
      { find: 'btn:+ New event', name: '+ New event', text: 'Start a new event: its name, place, and dates. The year is added for you.' },
      { find: 'btn:+ New layout', name: '+ New layout', text: 'Start a new field, in an event or in Fields.' },
      { find: '.event-head', name: 'An event', text: 'Each event with its layouts under it. The chip shows Setting up, Live, or Closed.' },
      { find: 'btn:✏️ Event', name: '✏️ Event', text: 'The event’s name, place, dates, and notes, plus Go live, Back to setup, and Close out. Nothing changes by date.' },
      { find: '.layout-open', name: 'A layout', text: 'Tap to open it in Fields. It shows the dates, place and how many bunkers.' },
      { find: '.layout-more', name: '⋯ on a layout', text: 'Event info, rename, copy, share, move to another event or Fields, or delete.' },
      { find: '.event-group.sandbox', name: 'Fields', text: 'Layouts that belong to no event: drills, ideas, and lanes.' },
    ],
  },
  'build-editor': {
    section: 'build',
    title: 'Build › Layout',
    about: 'Put the bunkers where they go on the real field, in 3D or from bird’s-eye. Only bunkers here; layers go in Plan.',
    spots: [
      ...COMMON,
      BACK_LAYOUTS,
      { find: '.section-tag', name: 'BUILD tag', text: 'Shows which section you’re in.' },
      { ...LAYOUT_NAME, text: 'The layout’s name. Tap to rename it.' },
      { find: '.topbar .set-chip', name: 'Staked count', text: 'How many bunkers are staked down (locked in place), like 12 of 48.' },
      UNDO,
      { find: 'btn:🖼 Photo', name: '🖼 Photo', text: 'Put a photo of the real field underneath, to trace bunkers from.' },
      { find: 'btn:Save & plan', name: 'Save & plan ›', text: 'Saves the layout and opens it in Plan.' },
      { ...MORE_BTN, text: 'Save now, tournament details, save or send, fit the field to the screen.' },
      THEME_BTN,
      { find: '.tray', name: 'Bunkers card', text: 'Tap a bunker to add it, or drag it onto the field.' },
      CARDS,
      { find: 'btn:Grid', name: 'Grid', text: 'On: bunker corners pull onto the lines while you drag, and snake beams slide over to touch a neighbor. Off: place them exactly.' },
      { find: 'btn:45°', name: '45°', text: 'On: the turn bubble clicks onto each 45° mark. Off: it turns freely.' },
      { find: 'btn:Mirror', name: 'Mirror', text: 'When on, the matching bunker on the other side moves with it. Unchecking it with a mirrored bunker picked deletes its twin and keeps the picked one.' },
      { find: '.hstick', name: "Height stick and bird's-eye", text: "▲ past Sky looks straight down over the field: the way to line up bunkers and the field photo. ▼ comes back to walking." },
    ],
  },
  'plan-walk': {
    section: 'plan',
    title: 'Plan › Layout',
    about: 'Bunkers are locked. Add the layers your team will review.',
    spots: [
      ...COMMON,
      CARDS,
      BACK_LAYOUTS,
      { find: '.section-tag', name: 'PLAN tag', text: 'Shows which section you’re in.' },
      LAYOUT_NAME,
      { find: '.notes-chip', name: '📝 Notes', text: 'Notes about this layout, for you or the team.' },
      UNDO,
      { find: 'btn:✎ Edit layout', name: '✎ Edit layout', text: 'Back to Build to move bunkers. Then “Save & plan ›” to return.' },
      { find: 'btn:🔒 Unlock to fix', name: '🔒 Unlock to fix', text: 'An event uses this field, so its bunkers are locked. Unlock to move a bunker or two; every lane, breakout, and name stays put. Save & plan locks it again.' },
      { find: 'btn:👁 Review', name: '👁 Review', text: 'See it the way players will, view only.' },
      SIGHT,
      SUN,
      SHOT,
      SIM,
      { find: 'btn:Layers', name: 'Layers', text: 'Opens the list of layers on the left.' },
      PICTURE,
      { ...MORE_BTN, text: 'Tournament details, save or send, fit the field to the screen.' },
      THEME_BTN,
      { find: 'btn:+ Bounce', name: '+ Bounce', text: 'Tap, then drag from the shooter through the bounce spot.' },
      { find: 'btn:+ Lane', name: '+ Lane', text: 'Tap, then drag from the shooter to the target.' },
      HEIGHTS,
      { find: 'btn:+ Breakout', name: '+ Breakout', text: 'Tap, then drag the path a runner takes off the break.' },
      { find: 'btn:+ Zone', name: '+ Zone', text: 'Tap, then draw around an area, like the snake corner. Name it.' },
      { find: 'btn:+ Names', name: '+ Names', text: 'Tap, then tap a bunker to give it a call name.' },
      { ...FIELD_2D, text: 'Bunkers are locked here. Tap a line or zone to change or delete it.' },
      DIM_2D,
      DIM_3D,
    ],
  },
  'review-walk': {
    section: 'review',
    title: 'Review › Layout',
    about: 'View only. Turn layers on and off and learn the field.',
    spots: [
      ...COMMON,
      CARDS,
      BACK_LAYOUTS,
      { find: '.section-tag', name: 'REVIEW tag', text: 'Shows which section you’re in.' },
      LAYOUT_NAME,
      SIGHT,
      SUN,
      SHOT,
      SIM,
      PICTURE,
      { find: '.note-btn', name: '📝 Notes', text: 'Read and add notes about this layout.' },
      { find: 'btn:✎ Plan (edit)', name: '✎ Plan (edit)', text: 'Jump to Plan to change the layers.' },
      { ...MORE_BTN, text: 'Save or send, fit the field to the screen.' },
      THEME_BTN,
      { find: 'btn:Bounce shots', name: 'Bounce shots', text: 'Show or hide bounce shots.' },
      { find: 'btn:Shooting lanes', name: 'Shooting lanes', text: 'Show or hide shooting lanes.' },
      { find: 'btn:Breakouts', name: 'Breakouts', text: 'Show or hide breakout routes.' },
      { find: 'btn:Zones', name: 'Zones', text: 'Show or hide named zones.' },
      { find: 'btn:Bunker names', name: 'Bunker names', text: 'Show or hide the call names on bunkers.' },
      { ...FIELD_2D, text: 'The layout with the layers you turned on. Nothing moves here.' },
      DIM_2D,
      DIM_3D,
    ],
  },

  'build-3d': {
    section: 'build',
    title: 'Build › 3D check',
    about: 'Walk the layout in 3D to check it. Bunkers can’t move here.',
    spots: [...COMMON, ...V3, PICTURE, SUN, THEME_BTN, { ...DIM_2D, text: 'Back to the flat field to keep building.' }],
  },
  'plan-3d': {
    section: 'plan',
    title: 'Plan › 3D',
    about: 'Walk the field and mark lanes from where a player really stands.',
    spots: [
      ...COMMON,
      CARDS,
      ...V3,
      SHOT,
      SIM,
      { find: 'btn:Layers', name: 'Layers', text: 'Opens the layers. Tap “+ Mark” to mark a lane from where you stand.' },
      { find: 'btn:+ Mark', name: '+ Mark', text: 'Starts a lane, bounce or breakout right where your camera is.' },
      { find: 'btn:👁 Review', name: '👁 Review', text: 'See it the way players will, view only.' },
      SUN,
      PICTURE,
      THEME_BTN,
      { ...DIM_2D, text: 'Back to the flat field.' },
    ],
  },
  'review-3d': {
    section: 'review',
    title: 'Review › 3D',
    about: 'Walk the field at player height and see what each spot can see.',
    spots: [
      ...COMMON,
      CARDS,
      ...V3,
      SHOT,
      SIM,
      { find: 'btn:Player', name: 'Player', text: 'In the Dodgy menu’s Options: place a life-size player, pick a pose, and set their height.' },
      { find: '.play-btn', name: 'Play (Fields)', text: 'Become a player you steer. A small push on the stick walks, more runs, all the way out sprints. Speed builds as you go, and shooting on your feet holds you to a jog. Tap the stick to crouch or stand. While moving, flick it any way to slide that way and stay low. At a run, flick it down to dive. Standing still, flick down to go prone, and up to stand. Drag the view to aim. You slide along bunkers instead of sticking.' },
      { find: '.stick.sprinting', name: 'Sprinting', text: 'The stick glows yellow when it is pushed all the way out: that is a sprint.' },
      { find: '.hopper', name: 'Paint', text: 'Against opponents you carry 200 in the hopper and 4 pods of 140. Tap the pods to pour one in: it takes 1.7 seconds, and you can’t shoot meanwhile. Holding Shoot on an empty hopper loads by itself. On an iPhone, pods pour in by themselves when you’re empty, or tucked in behind a bunker with room for one.' },
      { find: '.motion-pick', name: 'Move phone', text: 'Turn the iPhone to aim, and tip it like a steering wheel to lean. iPhone asks to allow motion first. Your thumb still aims too, and Thumb only turns this off.' },
      { find: '.shoot-ring .lean-arc', name: 'Crouch', text: 'Duck behind a bunker, and tap again to stand. Tapping the stick does the same.' },
      { find: '.lean-arcs:not(.shoot-ring)', name: 'Lean', text: 'Tap ↖ Lean or Lean ↗ to peek out the side of a bunker. You shoot left-handed leaning left, and right-handed leaning right. Tap it again to stand straight.' },
      { find: '.lanes-btn', name: 'Lanes from here', text: 'Yellow on the ground is everywhere you can see and shoot from where you stand. Gaps are blocked by bunkers.' },
      { find: '.opp-btn', name: 'Play opponents', text: 'Computer players who shoot back, and bump up to closer bunkers. A purple arrow around the crosshair points toward a shooter you can’t see.' },
      { find: '.drill-pick', name: 'Pick a drill', text: 'Shooting: knock down up to 3 targets. Breakout: run from the start box to a bunker.' },
      { find: '.drill-btn', name: '⏱ Start the drill', text: 'Shooting: tap the field to place up to 3 targets, then your first shot starts the clock and it stops when every target is hit. Breakout: the clock starts when you move and stops when you crouch at a bunker.' },
      { find: '.shoot-btn', name: '🟡 Shoot', text: 'Fires a paintball from your marker. Tap for one, hold to keep firing. Behind a bunker, you lean out just far enough to shoot (or stand up over it), and tuck back in when you let go. Shots arc to land where the crosshair points, and carry your running speed. Aim at the sky and they fly straight out. Bunkers stop them where they really hit.' },
      { find: '.sound-btn', name: 'Sound', text: 'A quiet click per shot. Tap the speaker to mute or unmute; it remembers.' },
      { find: '.play-reps', name: 'Reps', text: 'Your times on this field for the drill you picked. Shooting reps show hits and shots. Tap a breakout rep to see its route in blue. The best time is in yellow.' },
      { find: '.walk-col', name: 'Options', text: 'Show or hide lanes, bounces, breakouts, zones and names.' },
      { find: '.note-btn', name: '📝 Notes', text: 'Read and add notes about this layout.' },
      { find: 'btn:✎ Plan (edit)', name: '✎ Plan (edit)', text: 'Jump to Plan to change the layers.' },
      SUN,
      PICTURE,
      THEME_BTN,
      { ...DIM_2D, text: 'Back to the flat field.' },
    ],
  },

  library: {
    section: 'build',
    title: 'Build › Bunker library',
    about: 'The real size of every bunker. Every layout uses these sizes.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Back', name: '‹ Back', text: 'Back to Build.' },
      { find: 'btn:Reset sizes', name: 'Reset sizes', text: 'Puts every size back to the starting numbers.' },
      THEME_BTN,
      { find: '.lib-card', name: 'A bunker', text: 'Its picture, name and short codes.' },
      { find: 'label.num', name: 'Size boxes', text: 'Length, width and height in feet. Type a new number to change it.' },
      { find: '.guess', name: 'est. tag', text: 'Means the number was estimated from photos. It goes away when you type your own.' },
    ],
  },
  rosters: {
    section: 'build',
    title: 'Build › Rosters',
    about: 'Set up each tournament’s teams, players, brackets and schedule before the event.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Build', name: '‹ Build', text: 'Back to Build.' },
      { find: '.ro-tour-pick', name: 'Tournament picker', text: 'Pick which tournament and division you are setting up.' },
      { find: 'btn:+ Tournament', name: '+ Tournament', text: 'Make a new tournament.' },
      THEME_BTN,
      { find: 'btn:☰ List', name: '☰ List', text: 'Teams on the left, the picked team on the right.' },
      { find: 'btn:▦ Tiles', name: '▦ Tiles', text: 'Every team as a tile. Tap one to open it.' },
      { find: 'btn:📅 Schedule', name: '📅 Schedule', text: 'The game times and fields for this tournament.' },
      { find: '.ro-filters .ro-chip', name: 'Bracket chips', text: 'Show only one bracket or Sunday round.' },
      { find: 'btn:📚', name: '📚 From Library', text: 'Add teams with their Library rosters: all of them, the same teams as last tournament, or the ones you pick.' },
      { find: 'btn:📋 Paste from PBLeagues', name: '📋 Paste from PBLeagues', text: 'Copy a team’s roster page on pbleagues.com and paste it here.' },
      { find: 'btn:📋 Paste schedule', name: '📋 Paste schedule', text: 'Copy the schedule or scores page on pbleagues.com and paste it here.' },
      { find: 'btn:Brackets', name: 'Brackets', text: 'Make brackets and put teams into them.' },
      { find: 'btn:+ Team', name: '+ Team', text: 'Add a team by hand (up to 24).' },
      { find: 'btn:+ Game', name: '+ Game', text: 'Add a game by hand.' },
      { find: '.ro-team', name: 'Team list', text: 'Tap a team to see and change its players.' },
      { find: '.ro-name-in', name: 'Team name', text: 'Type to rename the team. The box under it is the home town.' },
      { find: 'btn:★ Our team', name: '★ Our team', text: 'Marks this team as us (Seattle Uprising).' },
      { find: 'btn:🛡️ Team page', name: '🛡️ Team page', text: 'Opens this team’s page for notes and photos.' },
      { find: 'btn:+ Player', name: '+ Player', text: 'Add a player to this team.' },
      { find: '.ro-photo', name: 'Player photo', text: 'Tap to add a photo from the iPad.' },
      { find: '.ro-num', name: 'Number', text: 'The player’s jersey number.' },
      { find: '.ro-pname', name: 'Player name', text: 'Type to change the name. The buttons after it set the position.' },
      { find: '.ro-more', name: '⋯', text: 'Notes, move or delete this player.' },
      { find: 'btn:Our games', name: 'Our games', text: 'Show only our games in the schedule.' },
    ],
  },
  'team-pages': {
    section: 'build',
    title: 'Build › Team pages',
    about: 'Every team you’ve set up. Tap one to edit its page.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Back', name: '‹ Back', text: 'Back to Build.' },
      { find: '.tp-mode', name: 'Editing in Build', text: 'Here you can change everything. Stats shows the same pages locked.' },
      THEME_BTN,
      { find: '.filters select', name: 'Tournament picker', text: 'Show teams from one tournament, or every one.' },
      { find: '.tp-search', name: 'Find a team', text: 'Type part of a name to find a team.' },
      { find: '.tp-card.ours', name: 'Our team', text: 'Seattle Uprising, with the ★. Our win-loss record is under the name.' },
      { find: '.tp-card:not(.ours)', name: 'A team', text: 'Tap to open its page. “vs us” counts games against us.' },
    ],
  },
  'team-page': {
    section: 'build',
    title: 'Build › Team page',
    about: 'One team’s page. Everything can be changed here.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Back', name: '‹ Back', text: 'Back to the list of teams (or the team, from a player).' },
      { find: '.tp-mode', name: 'Editing in Build', text: 'Changes made here show in Stats too.' },
      THEME_BTN,
      { find: '.ro-photo', name: 'Photo or logo', text: 'Tap to add the team’s logo or a photo.' },
      { find: 'btn:Rename', name: 'Rename', text: 'Change the team’s name.' },
      { find: '.ro-home-in', name: 'Home town', text: 'Where the team is from.' },
      { find: '.tp-plan', name: 'Game plan', text: 'The short version: who to watch and where they go off the break.' },
      { find: 'textarea:not(.tp-plan)', name: 'Add a note', text: 'Type a note. Tap the mic on the keyboard to talk instead.' },
      { find: 'btn:Save note', name: 'Save note', text: 'Saves the note to this team, for every tournament.' },
      { find: '.ro-add-name', name: 'Coaches and staff', text: 'Type a name to add a coach or staff member.' },
      { find: '.tp-opp', name: 'Scores', text: 'Each game’s result. Tap a team name to open its page; ✏️ fixes a score.' },
      { find: 'btn:+ Player', name: '+ Player', text: 'Add a player to the team.' },
      { find: '.tp-player', name: 'A player', text: 'Tap to open the player’s page with their stats and notes.' },
      { find: '.tp-hero-text .btn', name: 'Team button', text: 'Goes back to this player’s team page.' },
    ],
  },

  'home-tile': {
    section: 'build',
    title: 'Build › Home tile',
    about: 'Pick what the sixth tile on the home page shows. The preview on the right updates as you go.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Build', name: '‹ Build', text: 'Back to Build.' },
      THEME_BTN,
      { find: '.ht-widget', name: 'Widget', text: 'Ready-made tiles, like iPhone widgets: Schedule, Next game, Our record or Note.' },
      { find: '.ht-field input', name: 'Title', text: 'The words at the top of the tile.' },
      { find: '.ht-field select', name: 'Tournament', text: '“Newest one” follows the latest tournament by itself. Or pick one.' },
      { find: '.ht-part', name: 'What it shows', text: 'Turn parts on or off. ▲ ▼ change the order.' },
      { find: 'btn:1', name: 'Games listed', text: 'How many games each list shows.' },
      { find: 'btn:Day, time, field', name: 'Each game shows', text: 'Day, time and field, or the bracket or round.' },
      { find: '.ht-field textarea', name: 'My note', text: 'Your own words on the tile, like a meeting time.' },
      { find: 'btn:Full schedule', name: 'Tapping the tile opens', text: 'Where the tile takes you when tapped.' },
      { find: '.ht-tile', name: 'Preview', text: 'Exactly how the tile will look on the home page.' },
    ],
  },
  rules: {
    section: 'rules',
    title: 'Rulebook',
    about: 'The NXL rules, searchable, with no signal needed.',
    spots: [
      ...COMMON,
      { find: '.book-seg', name: 'Rulebook picker', text: 'Pro, Divisional or WNXL rules.' },
      THEME_BTN,
      { find: '.search-box', name: 'Search', text: 'Type a few words, like “wiping”, or a rule number like 10.3.1.' },
      { find: 'btn:Topics', name: 'Topics', text: 'The chapters. Tap one to jump to it.' },
      { find: 'btn:Saved', name: 'Saved', text: 'Rules you starred, highlighted or wrote a note on.' },
      { find: '.topic', name: 'A chapter', text: 'Tap to jump there. Drag the ⋮⋮ to reorder.' },
      { find: '.reader', name: 'The rules', text: 'Scroll to read. Each rule has its number in blue.' },
      { find: ['[aria-label="Bookmark"]', '[aria-label="Remove bookmark"]'], name: '☆ Star', text: 'Saves a rule to your Saved list.' },
      { find: '.hl-wrap', name: 'Highlighter', text: 'Tap to highlight a rule. Hold to pick a color.' },
      { find: '[aria-label="Note"]', name: '✎ Note', text: 'Write your own note on a rule.' },
    ],
  },

  'track-home': {
    section: 'track',
    title: 'Scout',
    about: 'Every tournament you track. Open one to start matches.',
    spots: [
      ...COMMON,
      THEME_BTN,
      { find: ['btn:Logging as', 'btn:Who is logging'], name: 'Who is logging', text: 'Your name on this iPad, so logs from several staff can be combined.' },
      { find: 'btn:Import', name: 'Import', text: 'Bring in a tournament or match file another staff member shared.' },
      { find: 'btn:Stats', name: 'Stats', text: 'Opens Stats for everything tracked.' },
      { find: 'btn:+ Tournament', name: '+ Tournament', text: 'Make a new tournament to track.' },
      { find: '.layout-open', name: 'A tournament', text: 'Tap to open its matches, teams and breakouts.' },
      { find: 'btn:Delete', name: 'Delete', text: 'Removes the tournament from this iPad.' },
      { find: '.hc-toggle', name: 'High contrast', text: 'Brighter colors for bright sun.' },
    ],
  },
  'track-tour': {
    section: 'track',
    title: 'Scout › Tournament',
    about: 'One tournament: its matches, teams and our breakout plans.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Back', name: '‹ Back', text: 'Back to all tournaments.' },
      { find: '.inline-select', name: 'Layout picker', text: 'Pick the field layout, so tracking shows the right bunkers.' },
      { find: 'btn:Share rosters', name: 'Share rosters', text: 'Sends this tournament’s teams to other staff iPads.' },
      THEME_BTN,
      { find: '.ready', name: 'Ready check', text: 'Green ticks mean it’s ready. Fix anything that isn’t ticked.' },
      { find: 'btn:Matches', name: 'Matches', text: 'Every match tracked here.' },
      { find: 'btn:Teams', name: 'Teams', text: 'Fix a single player during the tournament.' },
      { find: 'btn:Breakouts', name: 'Breakouts', text: 'Every team’s breakouts on this layout. Ours include the ones drawn in Plan.' },
      { find: 'btn:+ New match', name: '+ New match', text: 'Pick the two teams and their sides, then start.' },
    ],
  },
  match: {
    section: 'track',
    title: 'Scout › Match',
    about: 'Track one match, point by point.',
    spots: [
      ...COMMON,
      { find: 'btn:‹', name: '‹ Back', text: 'Back to the tournament. The match is saved as you go.' },
      { find: '.match-menu-btn', name: '☰ Menu', text: 'Help and how-to, game over, timeouts, whole game watched, notes, broadcast time, stats and replay.' },
      { find: '.clock-strip', name: 'Game clock', text: 'Runs on its own from the first point. Flick the strip to fix the time or rewind it; tap ❚❚ when you pause the video. Rewinding takes the field back to that moment, and holding Next there slots a new moment in at that time.' },
      THEME_BTN,
      { find: '.pick-btn', name: 'Pick players', text: 'Tap a team’s name to pick who is on: up to 5, and the ? I don’t know count for players you can’t recognize. Starting short and the breakout are in there too. Done folds it back. After the point starts, it lets you name a ? (everything it did moves to that player).' },
      { find: '.point-select', name: 'Point picker', text: 'Jump to any point of this match.' },
      UNDO,
      { find: '.thumb.start', name: 'Start point', text: 'Big button under your right thumb before a point. Starts it once both teams have players.' },
      { find: '.track canvas', name: 'The field', text: 'Tap a player to select them: a bar shows Out, Penalty, Covers, Talk and More. Drag a player: move. Hold Shoot (under Undo) and draw from a player: their shot, at an opponent or a lane. With someone selected, draw anywhere: a line is their shot, X is out, star is penalty, and a tap on a bunker sends them there. Two fingers on a player: move and shoot · Pinch open field: zoom.' },
      { find: '.match-top .btn.talk', name: 'Hold to talk', text: 'Hold and say calls like “Ben Challenger to snake 1”, “42 out, shot by Cole Scott”, or “penalty on 7”. After a point, hold and just tell what happened. The phone listens offline (one download the first time), then shows what it heard to check: anything it didn’t understand stays plain text to fix, and the recording is kept.' },
      { find: '.where-pill', name: 'Point, part, and moment', text: 'Where you are. Tap it to jump to another point, switch Breakout / Mid game / Close-out, go back a moment, insert a missed moment, hold to tell what happened, redo, see every action, or pick who won the point.' },
      { find: '.thumb.undo', name: 'Undo', text: 'Big button above Shoot, on the left. Takes back your last change; the small line says what that was. Redo is in the point menu.' },
      { find: '.thumb.shoot', name: '◎ Shoot', text: 'Big button under your left thumb. Hold it a quarter second and keep holding: a line you draw from a player is their shot, at an opponent if it ends on one, otherwise a lane that way. Let go and drags move players again.' },
      { find: '.sel-bar', name: 'Selected player', text: 'The player you tapped. Out, Penalty, Covers, Talk and More act on them; ✕ or a tap on open field unselects.' },
      { find: '.thumb.next', name: 'Next moment', text: 'Big button under your right thumb. Hold it for a quarter second to move to the next moment, so a resting thumb can’t tap it by mistake.' },
      { find: '.team-col', name: 'Players', text: 'Each team’s name and score over its players, on the side they started. A dashed ? is a player you didn’t know: it never counts for a named player. Crossed out = out. Tap one to select them; hold one to watch them (yellow ring), so their time counts in percents.' },
    ],
  },
  breakout: {
    section: 'track',
    title: 'Scout › Breakout plan',
    about: 'Draw where each player runs and shoots off the break, then play it back.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Done', name: '‹ Done', text: 'Saves and goes back.' },
      { find: '.title-btn', name: 'Plan name', text: 'Tap to rename this breakout.' },
      UNDO,
      THEME_BTN,
      { find: '.track canvas, .match canvas', name: 'The field', text: 'Drag a player to where they run this moment. Hold one, then drag, to aim a shot. Arrows are shots.' },
      { find: '.bk-play', name: '▶ Play', text: 'Plays every moment in order. The order is yours; everyone runs at the same guessed speed.' },
      { find: '.bk-time', name: 'Moments', text: 'Tap a number to work on that moment. Moves in the same moment happen together. + adds the next one.' },
      { find: '.bk-men', name: 'Players', text: 'Tap one to pick them. Tap again to rename them.' },
      { find: '.bk-acts', name: 'Shoot and routes', text: 'Hold Shoot with another finger while you drag a player: they shoot on that part of the run. Drag the yellow dots to change the start, the end, or the target. Or tap Shoot, then tap a target. On the run shoots the whole way. Clear takes off the shot, then the move. All routes shows the whole breakout as one picture.' },
    ],
  },
  stats: {
    section: 'stats',
    title: 'Stats',
    about: 'Everything tracked, in one place. Use the boxes at the top to narrow it down.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Back', name: '‹ Back', text: 'Back to where you came from.' },
      THEME_BTN,
      { find: '.filters select:first-child', name: 'Filters', text: 'Pick the tournament, match, team, opponent, player, phase and side.' },
      { find: 'btn:Teams', name: 'Teams', text: 'Every team. Tap one for its page and notes.' },
      { find: 'btn:Results', name: 'Results', text: 'Scores from every game.' },
      { find: 'btn:Schedule', name: 'Schedule', text: 'Game times and fields (set up in Build › Rosters).' },
      { find: 'btn:Players', name: 'Players', text: 'K/D and % points played for each player.' },
      { find: 'btn:Team', name: 'Team', text: 'Totals for the team you picked.' },
      { find: 'btn:Heat maps', name: 'Heat maps', text: 'Where players go off the break.' },
      { find: 'btn:Replay', name: 'Replay', text: 'Watch a tracked point again.' },
      { find: 'btn:Combine staff logs', name: 'Combine staff logs', text: 'Merges logs from several staff iPads into one.' },
      { find: 'btn:Export', name: 'Export', text: 'Save the stats as a file to share.' },
      { find: '.tp-search', name: 'Find a team', text: 'Type part of a name to find a team.' },
      { find: '.tp-card', name: 'A team', text: 'Tap to open its page. ★ is us.' },
    ],
  },
  'stats-team': {
    section: 'stats',
    title: 'Stats › Team page',
    about: 'A team’s page. Names and scores are locked here; you can still add notes.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Back', name: '‹ Back', text: 'Back to Stats (or the team, from a player).' },
      { find: '.tp-mode', name: '🔒 Locked', text: 'Change names, players and scores in Build › Team pages.' },
      THEME_BTN,
      { find: '.tp-plan', name: 'Game plan', text: 'Who to watch and where they go off the break.' },
      { find: 'textarea:not(.tp-plan)', name: 'Add a note', text: 'Type a note. Tap the mic on the keyboard to talk instead.' },
      { find: 'btn:Save note', name: 'Save note', text: 'Saves the note to this team.' },
      { find: '.tp-opp', name: 'Scores', text: 'Each game’s result. Tap a team name to open its page.' },
      { find: '.tp-player', name: 'A player', text: 'Tap for the player’s stats and notes.' },
      { find: '.tp-hero-text .btn', name: 'Team button', text: 'Goes back to this player’s team page.' },
    ],
  },
};

/** First-time setup, one walk-through per section. Short steps, in order. */
export const SETUP: Record<GuideSection, string[]> = {
  home: [
    'Pick a look under Theme in the menu (Lodge day is the default).',
    'Build: make the layout and stake down every bunker.',
    'Build › Rosters: add the tournament, the teams and the schedule.',
    'Plan: add zones, names, lanes, bounces and breakouts.',
    'Track on game day, then check Stats.',
  ],
  build: [
    'Tap “+ New layout” and name it after the tournament.',
    'Drag bunkers onto the field. Turn on Snap and Mirror to make it quicker.',
    'Tap each bunker and tap Stake it down when it’s right, until every bunker is staked down.',
    'Go to 👥 Rosters: tap + Tournament, then paste each team from PBLeagues and mark ★ Our team.',
    'In Rosters, tap 📅 Schedule and paste the schedule from PBLeagues.',
  ],
  plan: [
    'Open the layout you built.',
    'Add zones, then tap “+ Names” to name the bunkers.',
    'Draw lanes, bounces and breakouts.',
    'Tap 3D to check them from a player’s height.',
    'Tap 👁 Review to see it the way players will.',
  ],
  review: [
    'Open a layout.',
    'Turn the layers on and off on the left.',
    'Tap 3D, then 🧍 Player, to stand where a player stands.',
    'Use Sightlines to see what a spot can and can’t see.',
    'Add notes with 📝 Notes.',
  ],
  track: [
    'Tap “Who is logging?” and add your name.',
    'Open the tournament and pick its layout under the name.',
    'Tap + New match, pick the two teams and their sides.',
    'Tap each team’s name and pick its 5 players (or ? I don’t know), then Start point.',
    'After each match, tap ☰ and Share, so other staff can combine logs.',
  ],
  stats: [
    'Pick the tournament with the first box at the top.',
    'Open Teams and tap a team to add notes and a game plan.',
    'Check Players and Heat maps.',
    'If several staff tracked, use Combine staff logs.',
  ],
  sandbox: [
    'Open Fields from the Dodgy menu (under Other), then + New field.',
    'Build: tap or drag bunkers onto the field, then stake each one down.',
    'Walk: look around, and walk the field at player height.',
    'Plan: draw a lane, a bounce, or a breakout.',
    'Tap the Dodgy logo, then Switch to see every field.',
  ],
  library: [
    'Tap Library in the row at the bottom of Home.',
    'Open Teams and rosters and check our roster.',
    'Add Staff: everyone who tracks or coaches.',
    'Open Templates and fix the to-do list for a new event.',
  ],
  rules: [
    'Pick Pro, Divisional or WNXL at the top.',
    'Type a word or rule number in Search.',
    'Tap ☆ on a rule to save it, or highlight it.',
    'Find everything you saved under Saved.',
  ],
};

/**
 * Field Day (the public field program, SOLO build) has no events, side bar, or notes list, and strangers use
 * it (Field Day review FD-R2, Dec 19): its own words for its pages and their first-time steps.
 */
const FIELD_DAY_HELP: GuideSpot = { ...HELP_BTN, text: 'This guide. It explains the page you are on.' };
/** Dodgy's guide for a page without its side bar tabs and without the spots named in `leave`; `own` replaces a spot's words. */
const forFieldDay = (g: PageGuide, title: string, leave: string[] = [], own: Record<string, string> = {}): PageGuide => ({
  ...g,
  section: 'sandbox',
  title,
  spots: g.spots
    .filter((s) => s !== MODE_TABS && s !== THEME_BTN && !leave.includes(s.name))
    .map((s) => (s === HELP_BTN ? FIELD_DAY_HELP : own[s.name] ? { ...s, text: own[s.name] } : s)),
});

export const FIELD_DAY_GUIDES: Partial<Record<GuidePage, PageGuide>> = {
  sandbox: forFieldDay(GUIDES.sandbox, 'A field'),
  library: forFieldDay(GUIDES.library, 'Bunker library', [], { '‹ Back': 'Back to your fields.' }),
  rules: forFieldDay(GUIDES.rules, 'Rulebook'),
  profile: forFieldDay({ ...GUIDES.profile, about: 'Your name and how the app looks and works for you. It stays on this device only.' }, 'Your profile', ['No internet', 'Import', 'Ready check', 'Storage', 'Undo a data move'], {
    You: 'Your name. It goes on the lines you send.',
    'Back up everything': 'One file with everything on this device. Save it to Files or iCloud Drive.',
    Restore: 'Puts this device back exactly as a backup file was. You can undo it.',
    Theme: 'Changes the colors and scenery. Your fields stay the same.',
    Version: 'Which Field Day this device runs. Update now appears when a new one is waiting.',
  }),
  'sandbox-shelf': {
    section: 'sandbox',
    title: 'Your fields',
    about: 'Every field you made or opened, newest first. Tap one to drop back into it. Everything stays on this device.',
    spots: [
      FIELD_DAY_HELP,
      { find: '.fh-hero', name: 'Your main field', text: 'Your default layout, or the field you used last if none is picked. Build, Walk, or Plan opens it; ⋯ has Make it the default, rename, share, duplicate, and delete.' },
      { find: '.fh-first', name: 'Start a field', text: 'A blank field, lanes only with no bunkers, or one someone sent you.' },
      { find: '.fh-card', name: 'Your fields', text: 'Your other fields. Tap one to walk it; + starts a new one.' },
    ],
  },
};

export const FIELD_DAY_SETUP: string[] = [
  'Tap Start your first field, then Blank field.',
  'Build: tap or drag bunkers onto the field, then stake each one down.',
  'Walk: look around, and walk the field at player height.',
  'Plan: draw a lane, a bounce, or a breakout.',
  'Tap the logo, top left, for your other fields, Save or send, and Make slide.',
];

/** The guide for a page: Field Day's own words where it has them. */
export function guideFor(page: GuidePage, solo: boolean): PageGuide {
  return (solo && FIELD_DAY_GUIDES[page]) || GUIDES[page];
}

export function setupFor(section: GuideSection, solo: boolean): string[] {
  return solo && section === 'sandbox' ? FIELD_DAY_SETUP : SETUP[section];
}

export function sectionName(section: GuideSection, solo: boolean): string {
  return solo && section === 'sandbox' ? 'Field Day' : SECTION_NAMES[section];
}
