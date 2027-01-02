/**
 * The ? guide: what everything on each page is, and a first-time setup walk-through per section.
 * Each spot names one thing you can see. `find` says where it is on screen:
 *   'btn:Text'  = a button (or tab, chip, select) whose words start with Text
 *   anything else = a CSS selector
 * A list tries each in turn. Spots that aren't on screen right now are left out, so the guide
 * only ever shows what is actually on the page.
 */
import { LANES_ONLY, LANE_HEIGHTS, SEND_LAYERS, SHADOW_SWITCHES, SHOOT, SHOT_DYNAMICS, SHOT_SIM, SOLO } from './solo.ts';

export type GuidePage =
  | 'home'
  | 'build-list'
  | 'library'
  | 'rosters'
  | 'team-pages'
  | 'team-page'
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
const LOGO: GuideSpot = { find: '.dm-btn', name: 'Dodgy menu', text: 'Tap the logo for the menu. Home, and the other pages of the section you are in, come out beside it. What else this page can do is in the menu too. When the logo turns red, a new version or a newer team plan is ready, and it’s first in the menu.' };
const THEME_BTN: GuideSpot = { find: 'btn:Theme', name: 'Theme', text: 'Changes the colors and scenery. Your layouts and stats stay the same.' };
const COMMON = [LOGO];
const UNDO: GuideSpot = { find: ['[aria-label="Undo"]'], name: 'Undo', text: 'Takes back your last change. Redo next to it puts it back.' };

// Fields' own.
const DYNAMICS: GuideSpot = { find: 'btn:Shot Dynamics', name: 'Shot Dynamics', text: 'In the logo menu. Shooter height and paint, for lanes, opps, and Shot sim.' };
const SHOOT_IT: GuideSpot = { find: '.mark-shoot', name: 'Shoot', text: 'Stand there as the player and shoot it: the drop, the speed, and how far. Save the shot as a lane, or make a slide. A plan someone sent never changes.' };
const HEIGHTS: GuideSpot = { find: '.mark-heights', name: 'Heights', text: 'Slide each end of a lane or bounce, and the spot it bounces off, up or down. A bounce goes only as high as its bunker. Lanes start at Shot Dynamics’ height until you slide Barrel.' };
const SIM: GuideSpot = { find: 'btn:Shot sim', name: 'Shot sim', text: 'In the logo menu’s Options. Puts a shot on the field, from our blue player to their red one: drag Start and Target, then set the barrel height, target height, speed, and spread. The count is how many of 60 balls hit a standing player at the target. Red lines hold 95 of 100 balls. The X closes the card and keeps the shot.' };
const STICKS: GuideSpot[] = [
  { find: '.stick', name: 'Move stick', text: 'Push to walk. A small push creeps, a full push runs.' },
  { find: '.hstick', name: 'Height stick', text: 'Tap the up or down arrow for the next height: prone, kneel, crouch, stand, 20 ft, 50 ft, sky. Or hold the label and push it up or down to rise or sink; it springs back when you let go. To set your own heights, move the sticks to the right, or invert looking around: logo menu, App settings, Controls.' },
];

/** The pages both apps have. */
const BOTH = {
  sandbox: {
    section: 'sandbox',
    title: 'Fields › A field',
    about: 'Make a field, walk it, and plan on it. Everything saves on this device by itself; Save or send › Save to Files keeps a copy for good.',
    spots: [
      { find: '.dm-btn', name: 'Logo menu', text: 'Tap the logo for Build (place bunkers), Walk (look around), Plan (draw lanes, bounces, and breakouts), and Play (the first-person game, on this field; How to play is in its menu). Switch layout has your other fields, New field, and Rename. Below are Show Layers, Options, Save or send, and settings. In Build, Delete this field is in Field settings. Hold and drag the logo to move it.' },
      { find: 'btn:Team plans', name: 'Team plans', text: 'In the logo menu, in Plan. Everyone’s plans, the Game plan first, and where you send yours.' },
      { find: '.tp-bar', name: 'Whose plan', text: 'This is a teammate’s plan: who saved it, when, and whether there’s a newer one. Tap it for Team plans.' },
      { find: '.fm-plan:has(.fm-plan-tools)', name: 'Plan tools', text: 'Draw a lane, a bounce, or a breakout right here, then tap Done. The logo menu shows or hides each layer.' },
      ...(LANE_HEIGHTS ? [HEIGHTS] : []),
      ...(SHOOT ? [SHOOT_IT] : []),
      { find: '.fc-bunkers', name: 'Bunkers', text: 'Tap a bunker to add it in the middle of the view, or drag it onto the field. Grid, 45°, and Mirror are the checks at the bottom. Pick a bunker and Color shows there too, for that bunker alone.' },
      { find: '.bb-turn', name: 'Turn', text: 'Drag the blue bubble around the bunker to turn it. With 45° checked it clicks onto each 45° mark; unchecked, it turns freely.' },
      { find: '.bb-stake', name: 'Stake it down', text: 'The hammer locks the bunker in place. Picked again, a staked bunker shows only the yellow hammer, to pull up the stakes.' },
      { find: '.bb-del', name: 'Delete', text: 'The red X deletes the bunker.' },
      UNDO,
      ...STICKS,
      { find: '.fm-dim', name: '2D / 3D', text: 'Bottom right. In Build it switches to Overhead View, straight down over the field; one more tap up on the height stick past Sky does the same.' },
      ...(SHOT_DYNAMICS ? [DYNAMICS] : []),
      ...(SHOT_SIM ? [SIM] : []),
    ],
  },
  profile: {
    section: 'home',
    title: 'Your profile',
    about: 'Your name and how the app looks and works for you. Settings stay on this iPad or iPhone only.',
    spots: [
      ...COMMON,
      { find: '.pf-me', name: 'You', text: 'Your name, and the initials and number that tag your team notes. Signed in to Team, Edit my info opens the one form for all of it.' },
      { find: 'btn:Back up everything', name: 'Back up everything', text: 'One file with everything on this device. Save it to Files or iCloud Drive.' },
      { find: 'btn:Restore from a backup', name: 'Restore', text: 'Puts this device back exactly as a backup file was. You can undo it.' },
      { find: '.offline-panel', name: 'No internet', text: 'Dodgy opens with no internet once it has been opened with it. Save everything also keeps voice scouting and the physics deck on this device.' },
      { find: 'btn:Import a file', name: 'Import', text: 'Any Dodgy file from AirDrop, Messages, or Files: a match, tournament, layout, archive, or backup. It goes where it belongs.' },
      { find: 'btn:Ready check', name: 'Ready check', text: 'Tap before a weekend: data kept safe, works with no signal, mic allowed. Compare the big version number across staff devices.' },
      { find: '.storage-meter', name: 'Storage', text: 'How much room Dodgy takes on this device.' },
      { find: '.arc-version', name: 'Version', text: 'Which Dodgy this device runs. Update now appears when a new one is waiting.' },
      { find: '.arc-moves', name: 'Undo a data move', text: 'Takes a big data move back out, or lets it run again. Each kept a safety copy.' },
      { find: '.pf-themes', name: 'Theme', text: 'Changes the colors and scenery. Your layouts and stats stay the same.' },
      { find: '.pf-play', name: '3D', text: 'Your height, bunker shadows, the minimap, and the click when a turn lands on 45°.' },
    ],
  },
  library: {
    section: 'build',
    title: 'Build › Bunker library',
    about: 'The real size of every bunker. Every layout uses these sizes.',
    spots: [
      ...COMMON,
      { find: '.pg-title .pg-link', name: '‹ Back', text: 'Back to Events, or to the Library.' },
      { find: 'btn:Reset sizes', name: 'Reset sizes', text: 'Puts every size back to the starting numbers.' },
      { find: '.lib-card', name: 'A bunker', text: 'Its picture, name and short codes.' },
      { find: 'label.num', name: 'Size boxes', text: 'Length, width and height in feet. Type a new number to change it.' },
      { find: '.guess', name: 'est. tag', text: 'Means the number was estimated from photos. It goes away when you type your own.' },
    ],
  },
  rules: {
    section: 'rules',
    title: 'Rulebook',
    about: 'The NXL rules, searchable, with no signal needed.',
    spots: [
      ...COMMON,
      { find: '.pg-pick', name: 'Rulebook picker', text: 'Pro, Divisional, or WNXL rules, and any you added in Library.' },
      { find: '.search-box', name: 'Search', text: 'Type a few words, like “wiping”, or a rule number like 10.3.1.' },
      { find: 'btn:Topics', name: 'Topics', text: 'The chapters. Tap one to jump to it.' },
      { find: 'btn:Saved', name: 'Saved', text: 'Rules you starred, highlighted or wrote a note on.' },
      { find: '.topic', name: 'A chapter', text: 'Tap to jump there. Drag the ⋮⋮ to reorder.' },
      { find: '.reader', name: 'The rules', text: 'Scroll to read. Each rule has its number in blue.' },
      { find: ['[aria-label="Bookmark"]', '[aria-label="Remove bookmark"]'], name: 'Star', text: 'Saves a rule to your Saved list.' },
      { find: '.hl-wrap', name: 'Highlighter', text: 'Tap to highlight a rule. Hold to pick a color.' },
      { find: '[aria-label="Note"]', name: 'Note', text: 'Write your own note on a rule.' },
    ],
  },
} satisfies Partial<Record<GuidePage, PageGuide>>;

/** Dodgy's guides. Field Day's build leaves them out: its files are for anyone (src/field/private.ts). */
export const GUIDES = (SOLO ? {} : {
  ...BOTH,
  home: {
    section: 'home',
    title: 'Home',
    about: 'The layout is the home page. Tap it to plan on it; everything else is at the bottom, in reach of your thumb.',
    spots: [
      { find: '.start-event', name: 'Event', text: 'The event that is Live, or the one being set up next. Tap it to change events.' },
      { find: '.start-field', name: 'Layout', text: 'The event’s layout. Tap it to open Plan on it. Switch in the logo menu picks the event. Until the event’s layout is out, “Waiting for layout” stands in for it, and a tap opens that in Build.' },
      { find: 'btn:Field', name: 'Field', text: 'Opens the layout in Plan: breakouts, lanes, zones, and names. Tap the logo there for Build, Walk, Play, and your other fields.' },
      { find: 'btn:Scout', name: 'Scout', text: 'Track points live, for us and other teams.' },
      { find: 'btn:Review', name: 'Review', text: 'Games and stats.' },
      { find: 'btn:Team', name: 'Team', text: 'Messages, logistics, expenses, and our roster.' },
    ],
  },

  'library-home': {
    section: 'library',
    title: 'Library',
    about: 'The things every event uses: teams and rosters, bunker kits, rulebooks, history, staff, and templates. Keep them current once.',
    spots: [
      ...COMMON,
      { find: 'btn:Teams', name: 'Teams and rosters', text: 'Every team, with its players. Tap a team to change its roster. Open events get the change too.' },
      { find: 'btn:Bunker kits', name: 'Bunker kits', text: 'The real size of every bunker. Every layout uses the kit.' },
      { find: 'btn:Rulebooks', name: 'Rulebooks', text: 'The NXL rules, and any rulebook added from a PDF, for you or for the whole team.' },
      { find: 'btn:History', name: 'History', text: 'Every event, with our record.' },
      { find: 'btn:Staff', name: 'Staff', text: 'Everyone who tracks or coaches. Scout uses the same list.' },
      { find: 'btn:Templates', name: 'Templates', text: 'Ready-made to-do and packing lists for a new event.' },
    ],
  },
  archive: {
    section: 'library',
    title: 'Archive',
    about: 'Closed events, each kept as one small text file. Their layouts stay in Fields, and their results still count in Stats and on team pages.',
    spots: [
      ...COMMON,
      { find: '.lib-table', name: 'Closed events', text: 'Tap one to open it. Size is how much room it takes.' },
      { find: 'btn:Reopen', name: 'Reopen', text: 'Puts the event back to Setting up, with everything in it.' },
      { find: 'btn:Copy', name: 'Copy as new event', text: 'A new event with the same fields and a fresh to-do list. Good for next year.' },
      { find: 'btn:Share', name: 'Share file', text: 'Sends the event as one small text file. Import file, in the logo menu, reads it on another iPad.' },
    ],
  },
  'sandbox-shelf': {
    section: 'sandbox',
    title: 'Fields › All fields',
    about: 'Every layout in one place: your free fields first, then each event’s fields. Tap one to drop back into it.',
    spots: [
      ...COMMON,
      { find: '.pg-add', name: '+ New field', text: 'Starts a new field.' },
      { find: '.fh-hero', name: 'Your last field', text: 'The default layout, or the field you used last if none is picked. Build, Walk, or Plan opens it; the three dots have Make it the default, share, and more.' },
      { find: '.fh-first', name: 'Start a field', text: 'A blank field, lanes only, a copy of an event field, or one someone sent you.' },
      { find: '.fh-card', name: 'Your fields', text: 'Your other fields. Tap one to walk it..' },
      { find: '.fh-past', name: 'Closed tournaments', text: 'Their layouts, to walk and play any time. The three dots have Try on a copy, to change one freely.' },
      { find: '.fh-events', name: 'Event fields', text: 'Each event’s fields, with its status. Build, Walk, or Plan opens the event’s own field. Its bunkers stay locked; Build asks before it unlocks them.' },
      { find: 'btn:Try on a copy', name: 'Try on a copy', text: 'A free copy with the same bunkers and plans. Change it any way you like; the event’s field stays as it is.' },
    ],
  },
  event: {
    section: 'build',
    title: 'An event',
    about: 'Everything for one event in one place. Nothing here moves by date.',
    spots: [
      ...COMMON,
      { find: '.pg-filter', name: 'Page', text: 'Overview, Layouts, Notes, and Shortcuts. Teams, Schedule, Scout, and Stats for this event are in the logo menu.' },
    ],
  },
  'build-list': {
    section: 'build',
    title: 'Prep › Event setup',
    about: 'Your events and the layouts in each. A layout opens in Fields.',
    spots: [
      ...COMMON,
      { find: 'btn:Bunkers', name: 'Bunkers', text: 'The size of every bunker shape, in feet.' },
      { find: 'btn:Import', name: 'Import', text: 'Open a layout someone sent you, from a file or a code.' },
      { find: '[aria-label="New event"]', name: '+ New event', text: 'Start a new event: its name, place, and dates. The year is added for you. If the team has a trip for it, tap that instead, and its teams are filled in too. With none to tap, it says why, or offers to open Team to sign in.' },
      { find: 'btn:New layout', name: 'New layout', text: 'Start a new field, in an event or in Fields.' },
      { find: '.event-head', name: 'An event', text: 'Each event with its layouts under it. The chip shows Setting up, Live, or Closed.' },
      { find: '.event-more', name: 'Three dots on an event', text: 'The event’s name, place, dates, and notes, plus Go live, Back to setup, and Close out. It adds a layout too. Nothing changes by date.' },
      { find: '.layout-open', name: 'A layout', text: 'Tap to open it in Fields. It shows the dates, place and how many bunkers.' },
      { find: '.layout-more', name: 'Three dots on a layout', text: 'Event info, rename, copy, share, move to another event or Fields, or delete.' },
      { find: '.event-group.sandbox', name: 'Fields', text: 'Layouts that belong to no event: drills, ideas, and lanes.' },
    ],
  },
  rosters: {
    section: 'build',
    title: 'Build › Rosters',
    about: 'Set up each tournament’s teams, players, brackets and schedule before the event.',
    spots: [
      ...COMMON,
      { find: '.pg-pick', name: 'Tournament picker', text: 'Pick which tournament and division you are setting up.' },
      { find: 'btn:List', name: 'List', text: 'Teams on the left, the picked team on the right.' },
      { find: 'btn:Tiles', name: 'Tiles', text: 'Every team as a tile. Tap one to open it.' },
      { find: 'btn:Schedule', name: 'Schedule', text: 'The game times and fields for this tournament.' },
      { find: '.pg-filter', name: 'Which teams', text: 'Show only one bracket or Sunday round.' },
      { find: 'btn:From Library', name: 'From Library', text: 'Add teams with their Library rosters: all of them, the same teams as last tournament, or the ones you pick.' },
      { find: 'btn:Paste list', name: 'Paste list', text: 'Copy a team’s roster page on pbleagues.com and paste it here.' },
      { find: 'btn:Paste games', name: 'Paste games', text: 'Copy the schedule or scores page on pbleagues.com and paste it here.' },
      { find: 'btn:Brackets', name: 'Brackets', text: 'Make brackets and put teams into them.' },
      { find: '.pg-add', name: '+', text: 'Add a team by hand (up to 24). On the schedule, it adds a game.' },
      { find: '.ro-team', name: 'Team list', text: 'Tap a team to see and change its players.' },
      { find: '.ro-name-in', name: 'Team name', text: 'Type to rename the team. The box under it is the home town.' },
      { find: 'btn:Ours', name: 'Ours', text: 'Marks this team as us (Seattle Uprising).' },
      { find: 'btn:Team page', name: 'Team page', text: 'Opens this team’s page for notes and photos.' },
      { find: 'btn:+ Player', name: '+ Player', text: 'Add a player to this team.' },
      { find: '.ro-photo', name: 'Player photo', text: 'Tap to add a photo from the iPad.' },
      { find: '.ro-num', name: 'Number', text: 'The player’s jersey number.' },
      { find: '.ro-pname', name: 'Player name', text: 'Type to change the name. The buttons after it set the position.' },
      { find: '.ro-more', name: 'Three dots', text: 'Notes, move or delete this player.' },
      { find: 'btn:Our games', name: 'Our games', text: 'Show only our games in the schedule.' },
    ],
  },
  'team-pages': {
    section: 'build',
    title: 'Build › Team pages',
    about: 'Every team you’ve set up. Tap one to edit its page.',
    spots: [
      ...COMMON,
      { find: '.pg-pick', name: 'Tournament picker', text: 'Show teams from one tournament, or every one.' },
      { find: '.tp-search', name: 'Find a team', text: 'Type part of a name to find a team.' },
      { find: '.tp-card.ours', name: 'Our team', text: 'Seattle Uprising, with the star. Our win-loss record is under the name.' },
      { find: '.tp-card:not(.ours)', name: 'A team', text: 'Tap to open its page. “vs us” counts games against us.' },
    ],
  },
  'team-page': {
    section: 'build',
    title: 'Build › Team page',
    about: 'One team’s page. Everything can be changed here.',
    spots: [
      ...COMMON,
      { find: '.pg-title .pg-link', name: '‹ Back', text: 'Back to the list of teams (or the team, from a player).' },
      { find: '.ro-photo', name: 'Photo or logo', text: 'Tap to add the team’s logo or a photo.' },
      { find: 'btn:Rename', name: 'Rename', text: 'Change the team’s name.' },
      { find: '.ro-home-in', name: 'Home town', text: 'Where the team is from.' },
      { find: '.tp-plan', name: 'Game plan', text: 'The short version: who to watch and where they go off the break.' },
      { find: 'textarea:not(.tp-plan)', name: 'Add a note', text: 'Type a note. Tap the mic on the keyboard to talk instead.' },
      { find: 'btn:Save note', name: 'Save note', text: 'Saves the note to this team, for every tournament.' },
      { find: '.ro-add-name', name: 'Coaches and staff', text: 'Type a name to add a coach or staff member.' },
      { find: '.tp-opp', name: 'Scores', text: 'Each game’s result. Tap a team name to open its page; the pencil fixes a score.' },
      { find: 'btn:+ Player', name: '+ Player', text: 'Add a player to the team.' },
      { find: '.tp-player', name: 'A player', text: 'Tap to open the player’s page with their stats and notes.' },
      { find: '.tp-hero-text .btn', name: 'Team button', text: 'Goes back to this player’s team page.' },
    ],
  },
  'track-home': {
    section: 'track',
    title: 'Scout',
    about: 'Every tournament you track. Open one to start matches.',
    spots: [
      ...COMMON,
      { find: ['btn:Logging as', 'btn:Who is logging'], name: 'Who is logging', text: 'Your name on this device, so logs from several staff can be combined.' },
      { find: 'btn:Import', name: 'Import', text: 'Bring in a tournament or match file another staff member shared.' },
      { find: 'btn:Stats', name: 'Stats', text: 'Opens Stats for everything tracked.' },
      { find: 'btn:Practice game', name: 'Practice game', text: 'A pretend match to learn on. Nothing in it counts.' },
      { find: 'btn:Outdoor look', name: 'Outdoor look', text: 'Brighter colors for bright sun.' },
      { find: '.pg-add', name: '+ New tournament', text: 'Make a new tournament to track.' },
      { find: '.layout-open', name: 'A tournament', text: 'Tap to open its matches, teams and breakouts.' },
      { find: 'btn:Delete', name: 'Delete', text: 'Removes the tournament from this device.' },
    ],
  },
  'track-tour': {
    section: 'track',
    title: 'Scout › Tournament',
    about: 'One tournament: its matches, teams and our breakout plans.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Scout', name: '‹ Scout', text: 'Back to all tournaments.' },
      { find: '.pg-pick', name: 'Layout picker', text: 'Pick the field layout, so tracking shows the right bunkers.' },
      { find: 'btn:Share event', name: 'Share event', text: 'Makes a file with this event’s teams, schedule, layout, breakouts, place, and dates for other staff. Your notes, to-dos, and packing stay here. After Import file on their device, their Scout is on it too. If you change something, share it again. If they changed the same thing, theirs stays, and it says so.' },
      { find: '.ready', name: 'Ready check', text: 'Green ticks mean it’s ready. Fix anything that isn’t ticked.' },
      { find: '.pg-filter', name: 'Matches, Teams, and Breakouts', text: 'Every match tracked here, the players, or every team’s breakouts on this layout. Ours include the ones drawn in Plan.' },
      { find: '.pg-add', name: '+', text: 'A new match: pick the two teams and their sides, then start. Under Teams or Breakouts it adds one of those.' },
    ],
  },
  match: {
    section: 'track',
    title: 'Scout › Match',
    about: 'Track one match, point by point.',
    spots: [
      { find: '.match-menu-btn', name: 'Match menu', text: 'Tap the logo. Home, Scout, and the way back to the tournament are here (the match is saved as you go). Also: help, game over, timeouts, notes, stats and replay. This point has saving both breakouts, and going back to picking players. Game settings has live or video, who’s logging, names, the outdoor look, and broadcast time.' },
      { find: '.clock-strip', name: 'Game clock', text: 'Runs on its own during live points. Flick the strip to fix the time. Each step after the breakout saves the time you tapped Set, and Stats uses it for seconds alive. If you stop or move the clock during a point, that point shows no seconds.' },
      { find: '.pick-btn', name: 'Pick players', text: 'Tap Pick players, or a team’s name, to pick who is on: up to 5, and the ? I don’t know count for players you can’t recognize. Starting short and the breakout are in there too. Done folds it back. After the point starts, it fixes a wrong player or names a ?: everything they did moves to the right player, with its times.' },
      { find: '.point-select', name: 'Point picker', text: 'Jump to any point of this match.' },
      UNDO,
      { find: '.thumb.start', name: 'Start point', text: 'Big button under your right thumb before a point. Starts it once both teams have players, and you’ve said live or video.' },
      { find: '.film-ask', name: 'Live, or from video', text: 'One answer for the whole game. From video, no times are saved, because pausing and rewinding would make them wrong. Change it later in the match menu.' },
      { find: '.track canvas', name: 'The field', text: 'Works like Breakouts. Tap a player to pick them. Drag them: they run where you draw, and dragging again runs on. Drag back along the line to shorten it, or start on the line to redraw it. With someone picked, tap a bunker to send them there. Tap a shot, then its X, to remove it. Hold a player still, then let go, to change a step you already set. Pinch to zoom.' },
      { find: '.match-top .btn.talk', name: 'Hold to talk', text: 'Hold and say calls like “Smith to snake 1”, “42 out, shot by Jones”, or “penalty on 7”. After a point, hold and just tell what happened. The phone listens offline (one download the first time), then shows what it heard to check: anything it didn’t understand stays plain text to fix, and the recording is kept.' },
      { find: '.where-pill', name: 'Point', text: 'Which point this is, and whether you’re live or on video. Tap it to jump to another point, switch ends, mark the close-out, hold to tell what happened, redo, see what each player did, or pick who won the point.' },
      { find: '.own-steps', name: 'Steps', text: 'The picked player’s own steps, from their second one on. The first is the breakout. A tick means it’s set. Tap a number to look at it, or hold it to change it.' },
      { find: '.thumb.undo', name: 'Undo', text: 'Takes back your last change and picks that player. Redo is in the point menu.' },
      { find: '.thumb.shoot', name: 'Shoot', text: 'Tap the middle: the picked player shoots straight. Tap an arrow, or swipe up or down: they shoot around that side of their bunker, as it looks on the field. Hold it while you drag a player: they shoot on the run. Tap an arrow or swipe again to change the side. To change an earlier shot, tap its arrow first.' },
      { find: '.slim-row:not(.film-ask)', name: 'Selected player, or who won', text: 'The player you tapped. Out marks them hit, any time, even before their first Set. Penalty and the dots act on them too. Tap open field to unselect: then this is where you say who won the point.' },
      { find: '.thumb.next', name: 'Set', text: 'Saves the picked player’s step and readies only them for the next one. Everyone’s first Set is the breakout, which happens at once. Later ones save the time you tapped. Two players set less than 5 seconds apart: Dodgy won’t say who moved first.' },
      { find: '.team-col', name: 'Players', text: 'Each team’s name and score over its players, on the side they started. A dashed ? is a player you didn’t know: it never counts for a named player. Crossed out = out. Tap one to select them.' },
    ],
  },
  breakout: {
    section: 'track',
    title: 'Scout › Breakout plan',
    about: 'Draw where each player runs and shoots off the break, then play it back.',
    spots: [
      ...COMMON,
      { find: 'btn:‹ Done', name: '‹ Done', text: 'Saves and goes back.' },
      { find: 'btn:Rename', name: 'Rename', text: 'Change this breakout’s name.' },
      UNDO,
      { find: '.track canvas, .match canvas', name: 'The field', text: 'Drag a player and they run where you draw. Drag them again to run on, or back along the line to shorten it. Start on the highlighted player’s line to redraw that part, or at the small ring to redo the whole run. Tap a bunker to send them there. To change a step after Set, hold the player still, then let go. Drag the yellow dots to move a shot; tap a shot, then its X, to remove it. Pinch to zoom.' },
      { find: '.bk-play', name: 'Play', text: 'Plays the breakout. Everyone starts together and goes on to their next step without waiting, all at the same guessed speed. Breakouts made before this version wait for each moment; the logo menu switches that.' },
      { find: '.bk-time', name: 'Steps', text: 'The highlighted player’s steps. Tap a number to look at one, or hold it to edit it. A new end for step 1 is where step 2 starts.' },
      { find: '.bk-men', name: 'Players', text: 'Tap one to pick them. Tap again to rename them. Hold one to edit their last set step.' },
      { find: '.bk-set', name: 'Set', text: 'Saves the highlighted player’s step, locks it, and readies only them for the next one. After an edit, it goes back to the step they were on.' },
      { find: '.bk-shoot', name: 'Shoot', text: 'The highlighted player shoots from where they are. A tap makes one point. Hold it with another finger during a drag for a long yellow stretch. Tap it before a drag for a delay: they shoot, then run.' },
      { find: '.bk-acts', name: 'Clear and routes', text: 'Clear empties the highlighted player’s step. On the run shoots the whole way. All routes shows the whole breakout as one picture.' },
    ],
  },
  stats: {
    section: 'stats',
    title: 'Stats',
    about: 'Everything tracked, in one place. Use the boxes at the top to narrow it down.',
    spots: [
      ...COMMON,
      { find: '.pg-pick', name: 'Tournament', text: 'Pick one tournament, or all of them.' },
      { find: '.st-bar .pg-filter:first-child', name: 'What to see', text: 'Teams, Results, Schedule, Players, Team totals, Heat maps, Replay, Combine staff logs, and Export.' },
      { find: '.st-bar .pg-filter:last-child', name: 'Filters', text: 'Narrow it to a match, team, opponent, player, phase, or side.' },
      { find: '.tp-search', name: 'Find a team', text: 'Type part of a name to find a team.' },
      { find: '.tp-card', name: 'A team', text: 'Tap to open its page. The star is us.' },
    ],
  },
  'stats-team': {
    section: 'stats',
    title: 'Stats › Team page',
    about: 'A team’s page. Names and scores are locked here; you can still add notes.',
    spots: [
      ...COMMON,
      { find: '.pg-title .pg-link', name: '‹ Back', text: 'Back to Stats (or the team, from a player).' },
      { find: '.tp-plan', name: 'Game plan', text: 'Who to watch and where they go off the break.' },
      { find: 'textarea:not(.tp-plan)', name: 'Add a note', text: 'Type a note. Tap the mic on the keyboard to talk instead.' },
      { find: 'btn:Save note', name: 'Save note', text: 'Saves the note to this team.' },
      { find: '.tp-opp', name: 'Scores', text: 'Each game’s result. Tap a team name to open its page.' },
      { find: '.tp-player', name: 'A player', text: 'Tap for the player’s stats and notes.' },
      { find: '.tp-hero-text .btn', name: 'Team button', text: 'Goes back to this player’s team page.' },
    ],
  },
}) as Record<GuidePage, PageGuide>;

/** First-time setup, one walk-through per section. Short steps, in order. */
export const SETUP = (SOLO ? {} : {
  home: [
    'Pick a look under Theme in the menu (Lodge day is the default).',
    'Build: make the layout and stake down every bunker.',
    'Build › Rosters: add the tournament, the teams and the schedule.',
    'Plan: add zones, names, lanes, bounces and breakouts.',
    'Track on game day, then check Stats.',
  ],
  build: [
    'In Events, tap the logo, then New layout, and name it after the tournament.',
    'Drag bunkers onto the field. Turn on Snap and Mirror to make it quicker.',
    'Tap each bunker and tap Stake it down when it’s right, until every bunker is staked down.',
    'Go to Rosters: tap the logo, then New tournament. Paste each team from PBLeagues and mark ours with the star.',
    'In Rosters, tap the logo, then Schedule. Then tap Paste games.',
  ],
  plan: [
    'Open the layout you built.',
    'Add zones, then tap “+ Names” to name the bunkers.',
    'Draw lanes, bounces and breakouts.',
    'Tap 3D to check them from a player’s height.',
    'Tap the logo, then Walk, to see it the way players will.',
  ],
  review: [
    'Open a layout.',
    'Turn the layers on and off on the left.',
    'Tap 3D, then Player in the logo menu’s Options, to stand where a player stands.',
    'Use Sightlines to see what a spot can and can’t see.',
    'Tap Note beside the logo to add a note, then tap the bunker or line it’s about.',
  ],
  track: [
    'Tap the logo, then Who is logging, and add your name.',
    'Open the tournament and pick its layout under the name.',
    'Tap +, then pick the two teams and their sides.',
    'Tap each team’s name and pick its 5 players (or ? I don’t know), then Start point.',
    'After each match, tap the three dots beside it, then Share, so other staff can combine logs.',
  ],
  stats: [
    'Pick the tournament under the title.',
    'Pick Teams and tap a team to add notes and a game plan.',
    'Pick Players, then Heat maps.',
    'If several staff tracked, use Combine staff logs.',
  ],
  sandbox: [
    'On Home, tap Field. Then tap the Dodgy logo, Switch layout, and New field.',
    'Build: tap or drag bunkers onto the field, then stake each one down.',
    'Walk: look around, and walk the field at player height.',
    'Plan: draw a lane, a bounce, or a breakout.',
    'Tap the Dodgy logo, then Switch layout to see every field.',
  ],
  library: [
    'Tap the Dodgy logo, then App settings and Library.',
    'Open Teams and rosters and check our roster.',
    'Add Staff: everyone who tracks or coaches.',
    'Open Templates and fix the to-do list for a new event.',
  ],
  rules: [
    'Pick Pro, Divisional or WNXL at the top.',
    'Type a word or rule number in Search.',
    'Tap the star on a rule to save it, or highlight it.',
    'Find everything you saved under Saved.',
  ],
}) as Record<GuideSection, string[]>;

/**
 * Field Day (the public field program, SOLO build) has no events, side bar, or notes list, and strangers use
 * it (Field Day review FD-R2, Dec 19): its own words for its pages and their first-time steps.
 */
/** Dodgy's guide for a page without its side bar tabs and without the spots named in `leave`; `own` replaces a spot's words. */
const forFieldDay = (g: PageGuide, title: string, leave: string[] = [], own: Record<string, string> = {}): PageGuide => ({
  ...g,
  section: 'sandbox',
  title,
  spots: g.spots
    .filter((s) => s !== LOGO && s !== THEME_BTN && !leave.includes(s.name))
    .map((s) => (own[s.name] ? { ...s, text: own[s.name] } : s)),
});

/** What New field does there. */
const STARTS = `starts a blank field${LANES_ONLY ? ', or lanes only with no bunkers' : ''}, or opens one someone sent you`;

const FIELD_DAY_SHELF: PageGuide = {
  section: 'sandbox',
  title: 'Your fields',
  about: 'Pick a layout, then Build, Walk, Plan, or Play on it. Everything stays on this device.',
  spots: [
    { find: '.start-field', name: 'The layout', text: 'The one you picked. Until you pick, it’s your default layout, or the field you used last. Tap it to walk it.' },
    { find: '.field-strip', name: 'Your layouts', text: `Yours first, then the 2026 NXL ones. Tap one to put it up top. New, at the end, ${STARTS}.` },
    { find: '.field-switch', name: 'Switch layout', text: `Every layout: yours first, then the 2026 NXL ones. New field, at the top, ${STARTS}. The three dots rename, share, duplicate, or delete one.` },
    { find: '.start-modes', name: 'The five buttons', text: 'Build, Walk, Plan, and Play open the layout up top. Settings has the theme, the controls, this guide, and more.' },
    { find: '.dm-btn', name: 'The logo', text: 'Rename, share, duplicate, or delete the layout up top, or make it the default.' },
  ],
};

export const FIELD_DAY_GUIDES: Partial<Record<GuidePage, PageGuide>> = {
  sandbox: forFieldDay({ ...BOTH.sandbox, about: 'Make a field, walk it, and plan on it. Everything saves on this device by itself; Save or send › Save a copy keeps one for good.' }, 'A field', ['Team plans', 'Whose plan']),
  library: forFieldDay(BOTH.library, 'Bunker library', [], { '‹ Back': 'Back to your fields.' }),
  rules: forFieldDay(BOTH.rules, 'Rulebook', [], { 'Rulebook picker': 'Pro, Divisional, or WNXL rules.' }),
  profile: forFieldDay({ ...BOTH.profile, about: 'Your name and how the app looks and works for you. It stays on this device only.' }, 'Your profile', ['No internet', 'Import', 'Ready check', 'Storage', 'Undo a data move'], {
    You: SEND_LAYERS ? 'Your name. It goes on the lines you send.' : 'Your name. It stays on this device.',
    'Back up everything': 'One file with everything on this device. Save it to Files or iCloud Drive.',
    Restore: 'Puts this device back exactly as a backup file was. You can undo it.',
    Theme: 'Changes the colors and scenery. Your fields stay the same.',
    Version: 'Which Field Day this device runs. Update now appears when a new one is waiting.',
    ...(!SHADOW_SWITCHES && { '3D': 'Your height, the minimap, and the click when a turn lands on 45°.' }),
  }),
  'sandbox-shelf': FIELD_DAY_SHELF,
};

export const FIELD_DAY_SETUP: string[] = [
  'On Home, tap New (on a phone, Switch layout, then New field), then Blank field.',
  'Build: tap or drag bunkers onto the field, then stake each one down.',
  'Walk: look around, and walk the field at player height.',
  'Plan: draw a lane, a bounce, or a breakout.',
  'Tap the logo, top left, for your other fields, Save or send, and Take a picture.',
];

/** The guide for a page: Field Day's own words where it has them. */
export function guideFor(page: GuidePage, solo: boolean): PageGuide {
  return solo ? (FIELD_DAY_GUIDES[page] ?? FIELD_DAY_SHELF) : GUIDES[page];
}

export function setupFor(section: GuideSection, solo: boolean): string[] {
  return solo ? FIELD_DAY_SETUP : SETUP[section];
}

export function sectionName(section: GuideSection, solo: boolean): string {
  return solo && section === 'sandbox' ? 'Field Day' : SECTION_NAMES[section];
}
