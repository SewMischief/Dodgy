/** Short walk-throughs, one set per page. Keep each step to a sentence or two. */
export type HowPage = 'menu' | 'home' | 'editor' | '3d' | 'library' | 'rules' | 'track';

export interface HowTopic {
  icon: string;
  title: string;
  steps: string[];
}

const THEMES: HowTopic = {
  icon: '🎨',
  title: 'Change the theme',
  steps: [
    'On the home page, tap a theme poster along the bottom. Or tap Theme at the top of any page.',
    'Pick a theme from the list. The whole app changes right away, including the bunker colors.',
    'Themes only change the look. Your layouts, bunker shapes and stats stay exactly the same.',
  ],
};

export const HOWTO: Record<HowPage, HowTopic[]> = {
  menu: [
    {
      icon: '🏠',
      title: 'Find your way around',
      steps: [
        'The big buttons go in the order you work: Build the layout, Plan it (add the layers), Study it, Track (us and other teams, live), then Stats. The house button in the upper left of every page brings you straight back here.',
        'Stats is on its own, so you can check it any time.',
        'The Rulebook button is at the top. The bunker library is inside Build.',
      ],
    },
    THEMES,
  ],
  home: [
    {
      icon: '🗺️',
      title: 'Start a new layout',
      steps: [
        'Tap “+ New layout” and type the tournament name, like “World Cup”.',
        'The field opens. Drag bunkers from the list on the left onto the field.',
        'Everything saves on this iPad as you work, so it works with no signal.',
      ],
    },
    {
      icon: '📥',
      title: 'Open a layout someone sent you',
      steps: [
        'Tap Import.',
        'Paste the layout code, or tap “Choose a file…” and pick the layout file.',
        'It opens as a new layout. The one you already have is not changed.',
      ],
    },
    {
      icon: '📊',
      title: 'Track a match',
      steps: [
        'Tap the house button (upper left) to go home, then tap Track.',
        'Make a tournament, add the teams, then start a match.',
        'Use the How to button on that page for the tracking steps.',
      ],
    },
    THEMES,
  ],
  editor: [
    {
      icon: '🔒',
      title: 'Build, then plan',
      steps: [
        'Build is only the bunkers. It has no layers (zones, dead zones, lanes, bounces, breakouts and names are all in Plan). Tap the cube (bottom right) to check it in 3D.',
        'When the layout is built, tap “Save & plan ›”. It saves and opens Plan, where bunkers are locked so nothing moves by accident.',
        'Plan is where every layer gets added: zones, dead zones, lanes, bounce shots, breakouts and bunker names. Study shows them all, view only.',
        'In Plan, tap “✎ Edit layout” to change bunkers, then “Save & plan ›” to go back.',
      ],
    },
    {
      icon: '➕',
      title: 'Place and move bunkers',
      steps: [
        'Drag a bunker from the list on the left onto the field.',
        'Drag a bunker to move it. Tap it, then use the turn buttons at the bottom to rotate it. Turns go in 15° steps.',
        'Mirror and Snap are under the bunker list. With Mirror on, the matching bunker on the other side moves with it.',
        'With Snap on, bunkers gently pull onto the grid lines when they get close.',
        'Tap a bunker to see all its options at the bottom of the screen. Tap empty field to close them.',
        'Bunker names are a layer, so you name bunkers in Plan: tap “+ Names”, then tap a bunker.',
        'When a bunker is right, tap it and tap ✓ Set. It glows green and can’t move by accident. Tap it and “Unset to change it” to move it again.',
        'The top shows how many are set (like 12 of 48). When it says ✓ All set, the layout is done.',
      ],
    },
    {
      icon: '🟨',
      title: 'Draw a zone',
      steps: [
        'In Plan, tap “+ Zone” on the left (or “+ Dead zone” for a gray no-go area).',
        'Drag your finger around the area, like the snake side corner. The line smooths out by itself.',
        'Type a name for it and tap OK. Tap the zone later to drag it, or drag its white dots to stretch it.',
      ],
    },
    {
      icon: '🔦',
      title: 'Check line of sight',
      steps: [
        'In the field walk, tap Sight at the top. A crosshair appears on the field.',
        'Drag the crosshair to where a player stands. Spots they can’t see go dark.',
        'Tap Sight again to turn it off.',
      ],
    },
    {
      icon: '☀️',
      title: 'Place the sun and see shadows',
      steps: [
        'In the field walk (or in 3D), tap ☀️ Sun.',
        'Drag the sun around the sky circle. Near the middle is high in the sky (short shadows); near the edge is low (long shadows).',
        'The sliders fine-tune height and direction. “Theme’s sun” puts it back.',
        'Tap ✕ Close to put the control away. The sun stays where you left it, in 2D and 3D.',
      ],
    },
    {
      icon: '➰',
      title: 'Mark lanes, bounce shots and breakouts',
      steps: [
        'Tap Layers and turn on the layer you want. Hidden layers can’t be changed.',
        'Tap Draw next to it, then drag on the field: from the shooter to the target, or the path a runner takes.',
        'For a bounce shot, drag through the spot where it bounces.',
        'Tap Done at the top when you’re finished.',
      ],
    },
    {
      icon: '📤',
      title: 'Save or send the layout',
      steps: [
        'Tap ⋯, then “Tournament details…” to add the event name, place and dates.',
        'Tap ⋯, then “Save or send…”.',
        'Pick a picture, the layout file, or both. The iPad share sheet lets you save to Files, AirDrop or message it.',
      ],
    },
    {
      icon: '🧊',
      title: 'Walk the field in 3D',
      steps: [
        'In the field walk, tap 3D at the top, or double-tap the field.',
        'Use the Move stick at the bottom left to walk. Drag anywhere else to look around.',
        'Roll the height wheel next to the Move stick to go up or down. Each flick moves one stop: prone, standing, 20 ft, 50 ft.',
        'Tap “‹ Back to 2D” to return.',
      ],
    },
    THEMES,
  ],
  '3d': [
    {
      icon: '🚶',
      title: 'Walk around',
      steps: [
        'Push the Move stick at the bottom left. A small push creeps, a full push runs.',
        'Drag anywhere on the view to look around. Pinch to zoom in, up to 10x.',
        'Tap a spot on the little map in the corner to jump there.',
        'Tap Bird’s-eye to look straight down at the whole field.',
      ],
    },
    {
      icon: '👀',
      title: 'See from a player’s eyes',
      steps: [
        'Roll the height wheel next to the Move stick. Each flick moves one stop up or down: prone, standing, 20 ft, 50 ft. Kneel and crouch are on the Player buttons.',
        'Tap “Show player” to place a life-size player. Drag them to move them; hold on them to crouch, kneel, then go prone.',
        'Use − and + to set the player’s height.',
      ],
    },
    {
      icon: '☀️',
      title: 'Move the sun',
      steps: [
        'Tap ☀️ Sun at the top. Shadows turn on.',
        'Drag the sun around the sky circle: middle = high, edge = low and long shadows.',
        'Tap ✕ Close when it looks right. The 2D field walk uses the same sun.',
      ],
    },
    {
      icon: '🎯',
      title: 'Mark a lane while walking',
      steps: [
        'Walk to where the shooter stands. The lane starts right where your camera is.',
        'Tap “+ Mark” next to Shooting lanes, Bounce shots or Breakouts.',
        'Aim the crosshair and tap Add point. For a breakout, walk the route and tap Add point at each turn, then Finish.',
      ],
    },
    {
      icon: '📸',
      title: 'Save a picture',
      steps: ['Line up the view you want.', 'Tap Picture. It adds the tournament name and dates on top and opens the share sheet.'],
    },
    THEMES,
  ],
  library: [
    {
      icon: '📏',
      title: 'Change a bunker’s size',
      steps: ['Find the bunker in the list.', 'Change its length, width or height in feet right on its card.', 'Every layout uses the new size. “Reset sizes” puts the starting sizes back.'],
    },
    THEMES,
  ],
  rules: [
    {
      icon: '🔎',
      title: 'Find a rule',
      steps: [
        'Pick the rulebook at the top (Pro, Divisional or WNXL).',
        'Type a few words in the search box, like “bunkering” or “ramping”.',
        'Tap a result to read the whole rule. It works with no signal.',
      ],
    },
    THEMES,
  ],
  track: [
    {
      icon: '🏆',
      title: 'Set up a tournament',
      steps: [
        'Tap to make a new tournament and give it a name.',
        'Set up the teams (up to 24) in Build › Rosters before the event: paste each team from pbleagues.com, add numbers, positions and photos, and put teams into brackets.',
        'During the tournament, fix a single player in the Teams tab here.',
        'Pick the field layout so tracking uses the right bunkers.',
      ],
    },
    {
      icon: '⏱️',
      title: 'Track a point live',
      steps: [
        'Start a match and pick the two teams.',
        'When a player is out, tap them, then tap Out. Penalty and More are on the same menu.',
        'Tap “Beat ▶” to move to the next moment of the point.',
        'At the end of the point, save it with the same players or new ones.',
      ],
    },
    {
      icon: '📊',
      title: 'Review stats and replay',
      steps: [
        'Open Review from the match or tournament.',
        'Use the filters at the top to pick a team, player or match.',
        'See K/D, breakout heat maps and points played. Pick one match to replay it.',
      ],
    },
    THEMES,
  ],
};
