import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Backdrop, BunkerType, FieldSite, Layout, Mark, MarkLayer, Orientation, PlacedBunker, Settings } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { birdsEyeFrame, type BirdsEyeBand } from '../lib/birdsEye';
import { nearFor } from '../lib/viewDepth';
import { addBanners } from '../lib/banners';
import { buildFieldScene, toWorld } from '../lib/scene3d';
import { sunOf } from './SunDial';
import WeatherPanel from './WeatherPanel';
import { makeSolids, pushOut } from '../lib/collide';
import { POSE_CYCLE, POSE_NAME, TEAM_BLUE, disposeFigure, eyeFor, makeFigure, type Pose } from '../lib/figure3d';
import { blockersOf, colorsOf, footprintRadius, isSolid, orientationLabel, palette, typeById } from '../lib/library';
import { keepFacing } from '../lib/orientTurn';
import { GUN_HEIGHT, LAYERS, formatDates, layerInfo, shows } from '../lib/marks';
import { footprint } from '../lib/library';
import { alignedCrossings, alignedEdges, cornerMarks, magnetSnap, SNAP_FT, normRot, setAngleStops, touchNeighbor } from '../lib/edit';
import { edgeFade, linedUp } from '../lib/linedUp';
import DimSwitch from './DimSwitch';
import NameControls from './NameControls';
import WalkColumn, { OPTIONS, SHOW_LAYERS, WALK_ICON, laneItems, nameSideItem, peopleItems, shotItem, simItem } from './WalkColumn';
import ShotPanel from './ShotPanel';
import ShotSimCard, { SimButtons } from './ShotSimCard';
import SimHandles from './SimHandles';
import { aimShot, simShots, type ShotSim, type SimHits } from '../physics/shotSim';
import { setSim, useSim } from '../lib/shotSimStore';
import { makeShotSim3d, type ShotSim3d } from '../lib/shotSim3d';
import { gunFor, lanePaint, laneLook, shooterHeight } from '../lib/laneLook';
import { Sheet } from './Sheet';

/** Short names for the walk column's tiles. */
// Goldy's layer names (Dec 19): Bounce Shots, Shooting Lanes, and Breakout Plan.
const SHORT: Record<string, string> = { bounce: 'Bounce Shots', lane: 'Shooting Lanes', breakout: 'Breakout Plan' };
const SHORT_ONE: Record<string, string> = { bounce: '+ Bounce', lane: '+ Lane', breakout: '+ Breakout' };
import { drawSlide } from '../slides/draw';
import { slideHeading, slideKeys } from '../slides/info';
import { addSlide } from '../slides/store';
import { layoutKey, spotLink, spotWords, type Spot } from '../slides/spot';
import { APP_NAME, SHOT_SIM } from '../lib/solo';

import SlideTray from '../slides/SlideTray';
import { look } from '../lib/look';
import PageTools from './PageTools';
import { newId } from '../lib/store';
import HomeButton from './HomeButton';
import { ModeChip, UndoCircles } from '../sandbox/FieldChips';
import MarkCard from './MarkCard';
import { byShown } from '../lib/layerShare';
import { dragTurn, magnetTurn, normDeg } from '../lib/turnHandle';
import { DimButton, useFieldMenuSections } from '../sandbox/FieldMenu';
import { saveFieldView, shrinkView } from '../sandbox/fieldView';
import type { SandboxMode } from '../sandbox/store';
import { click, pour, primeSound, setSoundOn, soundOn, whizz } from '../sandbox/sound';
import { NEAR_MISS, arrowStrength, bearing, panOf } from '../sandbox/threat';
import { disposePlayBody, makePlayBody, makeViewMarker, type PlayBody, type PlayPose } from '../sandbox/marker3d';
import PlayPanel, { ShootButton, type Drill, type DrillKind, type OppRound } from '../sandbox/PlayPanel';
import NippleStick from '../sandbox/NippleStick';
import { CAM_SMOOTH, isPhone, loadControlStyle, loadMotion, loadPlayView, saveControlStyle, saveMotion, savePlayView, type ControlStyle, type PlayView } from '../sandbox/controls';
import { BALL_SPEED, BODY_R, DRAG, GRAVITY, SPREAD, aimElevation, bodyTop, bodyUnderAim, gauss, hitBody, leadUnderAim, type Capsule } from '../sandbox/shot';
import { SNAP_HOLD, SNAP_SPEED, findSnap, type Snap } from '../sandbox/snap';
import { startTilt } from '../sandbox/tilt';
import { LOAD_SECS, canLoad, canShoot, fullPaint, loadTilt, loadsItself, startLoad, stepLoad, type Paint } from '../sandbox/paint';
import { eyeBob, fadeKick, holdAt } from '../sandbox/viewHold';
import { flickAct, makeFlick, stickWorld } from '../sandbox/flick';
import { aimTurn, diveLift, newMove, slideTo, speedOf, startDive, startSlide, stepMove } from '../sandbox/move';
import type { Avatar, AvatarKit } from '../sandbox/avatar';
import type { Opponents } from '../sandbox/opponents';
import { FIRE_RATE, SPRINT_PUSH, stickSpeed, LANE_RAYS, MAX_TARGETS, TARGET_R, TARGET_Y_MAX, TARGET_Y_MIN, loadTargetHeight, saveTargetHeight, bunkerAt, bunkerLabel, castLanes, inBunker, loadBreakReps, loadReps, loadTargets, outlines, rayDist, saveBreakReps, saveReps, saveTargets, startBox, type BreakRep, type Rep, type Target } from '../sandbox/play';
import { climb, groundDistance, keyClimb, nextStop, pitchFor, TILT_ABOVE } from '../lib/heightStick';
import MiniFrame, { miniOn as miniStartsOn, setMiniOn as keepMiniOn } from './MiniFrame';
import ArrangeControls, { loadSpots, saveSpots, type ControlSpots } from '../sandbox/ArrangeControls';
import { targetKit } from '../sandbox/target3d';
import OppPanel from './OppPanel';
import { freeColor, loadOpps, saveOpps, MAX_OPPS, type Opp } from '../lib/sight';
import { makeSight3d, type Sight3d } from '../lib/sight3d';
import { paintSight } from '../lib/sightPaint';
import { placedOutline } from '../lib/library';

interface Props {
  layout: Layout;
  library: BunkerType[];
  start: { x: number; y: number };
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  onClose: () => void;
  /** Saves a mark drawn while walking the field. */
  onAddMark?: (m: Mark) => void;
  /** Saves a mark whose point was dragged (final = finger lifted). */
  onUpdateMark?: (m: Mark, final: boolean) => void;
  /** Plan: zones and labels go on in 2D, so their + in the menu switches there and starts (Goldy, Dec 22). */
  onFlatAdd?: { zone: () => void; label: () => void };
  /** The picked lane, bounce, or breakout (kept through 2D and 3D), and picking one. */
  pickedMark?: string | null;
  onPickMark?: (id: string | null) => void;
  onDeleteMark?: (id: string) => void;
  /** A field's Undo and Redo, shown in every mode (Build's come with edit). */
  undo?: FieldEdit['undo'];
  /** Review: view only, with the player. Plan (default): layers editable, no player. */
  review?: boolean;
  /** Sandbox: Make, Walk, and Plan names, and no team notes. */
  sandbox?: boolean;
  onReview?: (on: boolean) => void;
  /** Where the field is and its match weather (Weather's date and time); without it, the sun is set by hand only. */
  onSite?: (s: FieldSite) => void;
  /** Build: a quick 3D check of the layout. No layers at all (no lanes, bounces, breakouts or bunker names). */
  build?: boolean;
  /** Opens the quick note box (Review). */
  onNote?: () => void;
  noteCount?: number;
  /** The field: bunkers are placed, dragged, nudged, turned and removed right here, in bird's-eye or walking. */
  edit?: FieldEdit;
  /**
   * The field's Walk: bunkers that aren't set can be grabbed and dragged (not through Play's eyes), and the
   * Play player pushes them by running into them (Goldy, Dec 13).
   */
  grab?: { onChange: (id: string, patch: Partial<PlacedBunker>, final: boolean) => void };
  /** The Field: one small Make / Walk / Plan chip in place of the top bar (Goldy's pick B, Dec 13). */
  fieldBar?: {
    mode: SandboxMode;
    onMode: (m: SandboxMode) => void;
    /** ⋯; left out on Fields, where the one field menu holds everything. */
    onMore?: () => void;
    /** `ask` opens the game (src/play). `want` and `done` started the older Play below, which has no button now: its breakout
        drill and target practice move to the game next. */
    play?: { ask: () => void; want?: boolean; done?: () => void };
  };
  /** Extra controls drawn over the view (the field's Bunkers card). */
  children?: React.ReactNode;
  /** Set: the view sits under the page's own top bar (an event layout's Build), from this many px down, with no top bar of its own. */
  top?: number;
  /** Opened from a slide (Slide-A): start exactly where the slide was taken, then walk freely. */
  spot?: Spot;
  /** Hands this view's "take a slide" to the editor's Save or send sheet. */
  slideRef?: React.MutableRefObject<null | (() => Promise<void>)>;
  /** Hands the editor where you are, so Play can bring you back here... */
  hereRef?: React.MutableRefObject<null | (() => Spot)>;
  /** ...by opening the view there again. */
  back?: Spot;
}

/** The field's bunker editing (Sandbox Make). */
export interface FieldEdit {
  snap: boolean;
  /** The turn bubble clicks onto each 45° mark. */
  turn45: boolean;
  /** Selected bunker, owned by the editor. */
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<PlacedBunker>, final: boolean) => void;
  onRemove: (id: string) => void;
  onSet: (id: string, set: boolean) => void;
  /** Opens the field's ⋯ menu (rename, save or send, photo, and the rest). */
  onMore: () => void;
  undo: { can: boolean; canRedo: boolean; undo: () => void; redo: () => void };
  /** The field photo under the layout (Goldy: it must work in bird's-eye). While lining it up, fingers move it. */
  photo?: { bd: Backdrop; img: HTMLImageElement | null; adjust: boolean; onChange: (patch: Partial<Backdrop>) => void };
  /** Filled in by the view: the field spot in the middle of the screen, and the field spot under a finger. */
  api: React.MutableRefObject<FieldEditApi | null>;
}
export interface FieldEditApi {
  center: () => [number, number];
  toField: (clientX: number, clientY: number) => [number, number] | null;
}

/** How close (feet) a touch must land to an opp's spot to pick it up. */
const OPP_TOUCH_FT = 3;
/** ...or this close on screen (pixels). */
const OPP_TOUCH_PX = 28;

const BIRDS_EYE_HEIGHT = 150;
/** Bird's-eye height and shift that fit the whole field (plus a little room) on this screen, clear of the controls. */
const birdsEyeFit = (w: number, h: number, band: BirdsEyeBand) => birdsEyeFrame(w, h, BASE_FOV, FIELD_LENGTH, FIELD_WIDTH, band, BIRDS_EYE_HEIGHT);
/** Bird's-eye turn: on a tall screen (a phone held upright) the field runs up the screen so it fills it. */
const birdsEyeYaw = (aspect: number) => (aspect < 1 ? Math.PI / 2 : 0);
const MIN_EYE = 0.5;
/** The height stick goes up to bird's-eye height (looking ahead, not down). */
const MAX_EYE = BIRDS_EYE_HEIGHT;
const BASE_FOV = 70;
/** Pinch zoom reaches 10x, about triple a normal camera zoom. */
const MAX_ZOOM = 10;
// Full push on the stick crosses the whole 150 ft field in 4 seconds; a small push creeps.

const SPEED = FIELD_LENGTH / 4;
/** Shots aimed past this far (feet from the eye) lose the arc that lands them on the crosshair, a bit at a time. */
const SHOT_FADE_START = 180;
/** How long after running a crouch tap still slides (or a flick down still dives), in ms. */
const FAST_WINDOW = 600;
const SHOT_FADE_END = 260;
/** How far the Lean buttons take you, feet. */
const LEAN_FT = 1.5;
/** The marker sits this far under your eyes and to the side of them, feet. */
const GUN_DROP = 0.5;
const GUN_SIDE = 0.5;
/** A bunker this close in front (feet) is one you're behind, so Shoot leans you out past it. */
const SNAP_REACH = 6;

export default function View3D({ layout, onSite, library, start, settings, onSettings, onClose, onAddMark, onUpdateMark, onFlatAdd, review = false, build = false, undo: fieldUndo, pickedMark = null, onPickMark, onDeleteMark, onReview, onNote, noteCount = 0, sandbox = false, edit, grab, fieldBar, children, top, spot, slideRef, hereRef, back }: Props) {
  const editRef = useRef(edit);
  editRef.current = edit;
  const grabRef = useRef(grab);
  grabRef.current = grab;
  const resyncSolids = useRef<(bunkers: PlacedBunker[]) => void>(() => {});
  /** The field: shows the picked bunker's corner points on the ground (green on a grid crossing). */
  const photoFn = useRef<(bd: Backdrop | null, img: HTMLImageElement | null) => void>(() => {});
  const glowFn = useRef<(id: string | null, at?: { x: number; y: number }) => void>(() => {});
  /** The field: green glows under lined-up corners and faded lines under lined-up sides, on every bunker. */
  const linedFn = useRef<(bunkers: PlacedBunker[]) => void>(() => {});
  const bunkersRef = useRef(layout.bunkers);
  /** The 3D view's width over height (for the bird's-eye turn on a tall screen). */
  const aspectRef = useRef(1.5);
  bunkersRef.current = layout.bunkers;
  const marksRef = useRef<Mark[]>([]);
  marksRef.current = layout.marks ?? [];
  const updateRef = useRef(onUpdateMark);
  updateRef.current = onUpdateMark;
  const pickMarkRef = useRef({ picked: pickedMark, pick: onPickMark });
  pickMarkRef.current = { picked: pickedMark, pick: onPickMark };
  const draftRef = useRef<null | { layer: MarkLayer }>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  // On phones the top row wraps to two or three lines (a long layout name on an iPhone SE takes three), so its
  // height isn't fixed. Its real bottom goes into --v3-under, and the floating cards (Options, Play) start below it
  // instead of under a one-line guess. Only measured when the row changes size, never per frame.
  const topRowRef = useCallback((row: HTMLDivElement | null) => {
    const box = row?.parentElement;
    if (!row || !box) return;
    const put = () => box.style.setProperty('--v3-under', row.offsetTop + row.offsetHeight + 'px');
    put();
    const ro = new ResizeObserver(put);
    ro.observe(row);
    return () => {
      ro.disconnect();
      box.style.removeProperty('--v3-under');
    };
  }, []);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const stickRef = useRef<HTMLDivElement>(null);
  // Bird's-eye keeps the field between the top row and the joystick (FD-R4): what they cover, measured on resize.
  const bandRef = useRef<BirdsEyeBand>({ top: 0, bottom: 0 });
  const measureBand = () => {
    const host = hostRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    const row = host.parentElement?.querySelector('.v3-top') ?? document.querySelector('.fchip-mode');
    const stick = stickRef.current?.getBoundingClientRect();
    // Sideways (RV2): the joystick and the height stick beside it cover the lower left.
    const hs = host.parentElement?.querySelector('.hstick')?.getBoundingClientRect();
    const leftEdge = Math.max(stick && stick.width ? stick.right : 0, hs && hs.width && hs.left < box.left + box.width / 2 ? hs.right : 0);
    bandRef.current = {
      top: row ? Math.max(0, row.getBoundingClientRect().bottom - box.top) : 0,
      bottom: stick && stick.height ? Math.max(0, box.bottom - stick.top) : 0,
      left: leftEdge ? Math.max(0, leftEdge + 8 - box.left) : 0,
    };
  };
  // The top row and joystick can mount after the canvas: measure again after each render, and redraw if it moved.
  useEffect(() => {
    const was = bandRef.current;
    measureBand();
    if (was.top !== bandRef.current.top || was.bottom !== bandRef.current.bottom || was.left !== bandRef.current.left) dirtyRef.current = true;
  });
  // Every visit starts at standing eye height.
  const openAt = back ?? spot;
  const walkSpot = openAt?.view === 'walk' ? openAt : null;
  const [eye, setEye] = useState(() => walkSpot?.eye ?? eyeFor(settings.personHeight, 'standing'));
  // A sun placed by hand means you want to see shadows.
  // Play controls Goldy has moved with Arrange (kept on this device).
  const [spots, setSpotsState] = useState<ControlSpots>(loadSpots);
  const setSpots = (v: ControlSpots) => {
    saveSpots(v);
    setSpotsState(v);
  };
  const [arranging, setArranging] = useState(false);
  // Smooth (nipplejs + camera-controls) or classic sticks, kept on this device.
  const [controlStyle, setControlStyleState] = useState<ControlStyle>(loadControlStyle);
  const styleRef = useRef(controlStyle);
  styleRef.current = controlStyle;
  const at = (p: { x: number; y: number } | undefined, off = 0): React.CSSProperties | undefined =>
    playing && p ? { left: p.x - off, top: p.y - off, right: 'auto', bottom: 'auto' } : undefined;
  // The minimap can be turned off completely (kept on this device).
  const [miniOn, setMiniOn] = useState(miniStartsOn);
  const toggleMini = () => {
    keepMiniOn(!miniOn);
    setMiniOn(!miniOn);
  };
  const [shadows, setShadows] = useState(look.shadows || settings.shadows || !!settings.sun);
  /** Weather, with the sun and shadows in it (Goldy, Dec 18), opened inside the View section. */
  const [wxOpen, setWxOpen] = useState(false);
  /** The field's ⋯ menu: the view options (Weather, Minimap, Slide) live here, off the screen (Goldy). */
  const [moreOpen, setMoreOpen] = useState(false);
  const [stick, setStick] = useState({ x: 0, y: 0 });
  const [error, setError] = useState('');

  // Live values read by the render loop.
  const state = useRef({
    // The field opens in bird's-eye over the middle of the field.
    // (Opened from a slide: right where it was taken.)
    pos: walkSpot ? toWorld(walkSpot.x, walkSpot.y) : edit || openAt ? new THREE.Vector3(0, 0, 0) : toWorld(start.x, start.y),
    // Face the far end of the field from where you stand.
    yaw: walkSpot ? (walkSpot.yaw * Math.PI) / 180 : start.x < FIELD_LENGTH / 2 ? -Math.PI / 2 : Math.PI / 2,
    pitch: walkSpot ? (walkSpot.pitch * Math.PI) / 180 : 0,
    eye: walkSpot?.eye ?? eyeFor(settings.personHeight, 'standing'),
    eyeTarget: walkSpot?.eye ?? eyeFor(settings.personHeight, 'standing'),
    move: { x: 0, y: 0 },
    keys: new Set<string>(),
    birdsEye: openAt ? openAt.view !== 'walk' : !!edit,
    /** While the height glides up high: how far ahead the view meets the ground, kept steady (0 = off). */
    lookDist: 0,
    ground: null as null | { x: number; z: number },
    paused: false,
    zoom: 1,
    // Pinch zoom in log space: raw finger amount, the rubber-banded target, and a springy current value.
    zoomRaw: 0,
    zoomGoal: 0,
    zoomLog: 0,
    zoomVel: 0,
    roll: 0,
  });
  const [zoom, setZoom] = useState(1);
  const changeEyeLive = useRef<(v: number) => void>(() => {});
  const setZoomLive = useRef<(z: number) => void>(() => {});
  setZoomLive.current = setZoom;
  const [birdsEye, setBirdsEye] = useState(openAt ? openAt.view !== 'walk' : !!edit);
  const toggleBirdsEye = () => {
    const s = state.current;
    if (!s.birdsEye) {
      s.ground = { x: s.pos.x, z: s.pos.z };
      s.pos.set(0, 0, 0);
      s.birdsEye = true;
    } else {
      s.birdsEye = false;
      if (s.ground) s.pos.set(s.ground.x, 0, s.ground.z);
      else {
        // The field opened in bird's-eye: come down behind the back line, looking down the field.
        s.pos.set(-FIELD_LENGTH / 2 - 8, 0, 0);
        s.yaw = -Math.PI / 2;
        s.pitch = -0.3;
      }
    }
    setBirdsEye(s.birdsEye);
  };
  const shadowFn = useRef<(on: boolean) => void>(() => {});
  const sceneRef = useRef<THREE.Scene | null>(null);
  const figureRef = useRef<THREE.Group | null>(null);
  const worldRef = useRef<ReturnType<typeof buildFieldScene> | null>(null);
  // Draw only when something changed (saves the iPad's battery and keeps the rest of the app quick).
  const dirtyRef = useRef(true);
  // Shadows are redrawn only when something on the field changes (not when you just look or walk around).
  const shadowDirtyRef = useRef(true);
  useEffect(() => {
    dirtyRef.current = true;
  });
  const pickRef = useRef<() => { x: number; y: number; h: number } | null>(() => null);
  /** Field spot (feet, height) to screen point, filled in by the scene; null when behind you. */
  const projRef = useRef<(x: number, y: number, h: number) => [number, number] | null>(() => null);
  /** Moves the picked bunker's bubbles after each redraw. */
  const bubbleSync = useRef<() => void>(() => {});
  /** Where a bunker is while it's being dragged, so its bubbles ride along with it (Goldy, Dec 20). */
  const dragSpot = useRef<{ id: string; x: number; y: number } | null>(null);
  const shotRef = useRef<() => string | null>(() => null);
  const [shown, setShown] = useState<Partial<Record<MarkLayer, boolean>>>(settings.layers ?? {});
  const [draft, setDraft] = useState<{ layer: MarkLayer; points: number[]; heights?: number[] } | null>(null);
  const [busy, setBusy] = useState(walkSpot && !back ? "You're standing where the slide was taken. Walk anywhere to see the rest." : '');
  useEffect(() => {
    if (!walkSpot) return;
    const t = setTimeout(() => setBusy(''), 4500);
    return () => clearTimeout(t);
    // Once, when the view opens from a slide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const setBusyRef = useRef(setBusy);
  const [person, setPerson] = useState<{ height: number; pose: Pose; shown: boolean }>({ height: settings.personHeight, pose: 'standing', shown: false });

  // ---- Sandbox play mode: a player you steer, lanes from here, and two timed drills (shooting, breakout) ----
  const canPlay = sandbox && review;
  const [playing, setPlaying] = useState(false);
  const [pose, setPose] = useState<PlayPose>('stand');
  const [lean, setLean] = useState<-1 | 0 | 1>(0);
  const [sprinting, setSprinting] = useState(false);
  const [sound, setSound] = useState(soundOn);
  const [playView, setPlayView] = useState<PlayView>(loadPlayView);
  const [lanesOn, setLanesOn] = useState(true);
  const [drill, setDrill] = useState<Drill>('off');
  const [drillKind, setDrillKind] = useState<DrillKind>('shoot');
  const [reps, setReps] = useState<Rep[]>(() => (sandbox ? loadReps(layout.id) : []));
  const [breakReps, setBreakReps] = useState<BreakRep[]>(() => (sandbox ? loadBreakReps(layout.id) : []));
  const [routeId, setRouteId] = useState<string | null>(null);
  const [targets, setTargets] = useState<Target[]>(() => (sandbox ? loadTargets(layout.id) : []));
  const [targetH, setTargetH] = useState(() => loadTargetHeight(layout.id));
  // Opps ("opponent paintball player", sight cones): up to five players on the field whose light shows what they see.
  const [opps, setOppsState] = useState<Opp[]>(() => loadOpps(layout.id));
  const [oppsOpen, setOppsOpen] = useState(false);
  // The picked opp on the 3D field (Goldy, Dec 20): its bubbles turn it or take it off; dragging it moves it.
  const [oppPick, setOppPick] = useState<string | null>(null);
  const oppFn = useRef<{ pick: (id: string | null) => void; move: (id: string, x: number, y: number, final: boolean) => void }>({ pick: () => {}, move: () => {} });
  const [playerOpen, setPlayerOpen] = useState(false);
  const [shotOpen, setShotOpen] = useState(false);
  const [simple, setSimpleState] = useState(() => localStorage.getItem('dodgy:opps:simple') === '1');
  // The beam in the air: 0 off, or how see-through it is.
  const [beam, setBeamState] = useState(() => Number(localStorage.getItem('dodgy:opps:beam') ?? '0') || 0);
  const beamRef = useRef(beam);
  beamRef.current = beam;
  const setBeam = (v: number) => {
    localStorage.setItem('dodgy:opps:beam', String(v));
    setBeamState(v);
  };
  const sightRef = useRef<Sight3d | null>(null);
  // Opps stand as tall as the Shot card's shooter, and their beams fly its paint.
  const oppList = opps.map((w) => ({ ...w, eye: eyeFor(shooterHeight(settings), w.pose) }));
  const paint = lanePaint(settings);
  const paintRef = useRef(paint);
  paintRef.current = paint;
  const oppRef = useRef(oppList);
  oppRef.current = oppList;
  const simpleRef = useRef(simple);
  simpleRef.current = simple;
  const setOpps = (list: Opp[]) => {
    saveOpps(layout.id, list);
    setOppsState(list);
  };
  const setSimple = (on: boolean) => {
    localStorage.setItem('dodgy:opps:simple', on ? '1' : '0');
    setSimpleState(on);
  };
  /** Where you stand and which way you look, in field feet and degrees. */
  const mySpot = () => {
    const s = state.current;
    return { x: Math.round((s.pos.x + FIELD_LENGTH / 2) * 10) / 10, y: Math.round((s.pos.z + FIELD_WIDTH / 2) * 10) / 10, dir: Math.round((Math.atan2(-Math.cos(s.yaw), -Math.sin(s.yaw)) * 180) / Math.PI) };
  };
  oppFn.current = {
    pick: (id) => setOppPick(id),
    move: (id, x, y, final) => {
      const list = opps.map((w) => (w.id === id ? { ...w, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 } : w));
      if (final) setOpps(list);
      else setOppsState(list);
    },
  };
  const pickedOpp = oppPick ? opps.find((w) => w.id === oppPick) : undefined;
  const addOpp = () => {
    if (opps.length >= MAX_OPPS) return;
    setOpps([...opps, { id: newId(), ...mySpot(), width: 90, pose: 'standing', on: true, color: freeColor(opps) }]);
  };
  // What they see, painted once per change: in their colors or simple (the 3D field's choice), and always
  // simple for the minimap (Goldy).
  const sightPic = useRef<{ color: HTMLCanvasElement; simple: HTMLCanvasElement } | null>(null);
  const repaintSight = () => {
    const pics = (sightPic.current ??= { color: document.createElement('canvas'), simple: document.createElement('canvas') });
    const blockers = blockersOf(bunkersRef.current, library);
    paintSight({ simple: pics.simple, color: simpleRef.current ? undefined : pics.color }, oppRef.current, blockers);
    sightRef.current?.set(oppRef.current, simpleRef.current ? pics.simple : pics.color, { beam: beamRef.current, blockers, white: simpleRef.current, paint: paintRef.current });
    dirtyRef.current = true;
  };
  const oppKey = JSON.stringify(oppList) + simple + beam + '|' + paint;
  useEffect(repaintSight, [oppKey, layout.bunkers]);
  // The shot simulator (Goldy's list, Dec 17), opened from its own Options tile and shared with 2D.
  const savedSim = useSim(layout.id);
  const sim = SHOT_SIM ? savedSim : null;
  const [simOpen, setSimOpen] = useState(false);
  const simSync = useRef<() => void>(() => {});
  const groundRef = useRef<(clientX: number, clientY: number) => [number, number] | null>(() => null);
  const [simHits, setSimHits] = useState<SimHits | null>(null);
  const sim3dRef = useRef<ShotSim3d | null>(null);
  const simRef = useRef(sim);
  simRef.current = sim && !playing ? sim : null;
  const drawSim = () => {
    const w = worldRef.current, d = sim3dRef.current, s = simRef.current;
    if (!w || !d) return;
    if (s) {
      const a = aimShot(s, paint);
      setSimHits(d.set({ ...s, tilt: a.tilt, dir: a.dir, dist: a.dist }, simShots(a), w.pickables));
    } else d.clear();
    dirtyRef.current = true;
  };
  const drawSimRef = useRef(drawSim);
  drawSimRef.current = drawSim;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(drawSim, [JSON.stringify(sim) + paint, layout.bunkers, playing]);
  /** A new shot from where you stand, aimed 75 ft ahead (or as far as the field goes). */
  const addSim = () => {
    const { x, y, dir } = mySpot();
    const sx = Math.max(1, Math.min(FIELD_LENGTH - 1, x)), sy = Math.max(1, Math.min(FIELD_WIDTH - 1, y));
    const a = (dir * Math.PI) / 180;
    let d = 75;
    while (d > 5 && (sx + Math.cos(a) * d < 1 || sx + Math.cos(a) * d > FIELD_LENGTH - 1 || sy + Math.sin(a) * d < 1 || sy + Math.sin(a) * d > FIELD_WIDTH - 1)) d--;
    setSim(layout.id, { x: sx, y: sy, height: gunFor(shooterHeight(settings)), tx: Math.round((sx + Math.cos(a) * d) * 10) / 10, ty: Math.round((sy + Math.sin(a) * d) * 10) / 10, th: 3, spread: 1 });
  };
  const toggleSim = () => {
    if (!sim) addSim();
    // The other view (2D or 3D) may have removed the shot while this one's card was open.
    setSimOpen(!sim || !simOpen);
    setShotOpen(false);
    setWxOpen(false);
    setOppsOpen(false);
    setPlayerOpen(false);
  };
  /** Moves the shooter to where you stand; the target stays. */
  const startSimHere = () => {
    const { x, y } = mySpot();
    if (sim) setSim(layout.id, { ...sim, x: Math.max(1, Math.min(FIELD_LENGTH - 1, x)), y: Math.max(1, Math.min(FIELD_WIDTH - 1, y)) });
  };
  const clockRef = useRef<HTMLDivElement>(null);
  // Opponents (A3): a round against computer players, switched on in the Play card.
  const [opp, setOpp] = useState<OppRound>({ phase: 'off', count: 3, left: 0, note: '' });
  const setOppLive = useRef(setOpp);
  const oppClockRef = useRef<HTMLDivElement>(null);
  const threatRef = useRef<HTMLDivElement>(null);
  const play = useRef({
    on: false,
    x: 0,
    y: 0,
    pose: 'stand' as PlayPose,
    /** Lean: -1 left, 0 none, 1 right; leanNow eases toward it. */
    lean: 0,
    /** Which way the iPhone is tipped (sandbox/tilt.ts), or 0. */
    tipped: 0,
    leanNow: 0,
    sprintShown: false,
    speedNow: 0,
    stride: 0,
    /** Running velocity (feet per second, world x and z) and any slide or dive in progress. See sandbox/move.ts. */
    mv: newMove(),
    /** The last time you were really running, and which way: a crouch tap or a flick down soon after slides or dives. */
    fastVx: 0,
    fastVz: 0,
    fastAt: -1e9,
    /** Smoothed camera spot (Behind view). */
    camX: 0,
    camZ: 0,
    camSnap: true,
    firing: false,
    /** What you carry in a round against opponents. Null (any other time) never runs out. */
    paint: null as Paint | null,
    lastShot: 0,
    view: playView,
    lanes: true,
    /** Set when the fan needs recasting. */
    lanesDirty: true,
    lanesAt: 0,
    placing: false,
    targets: [] as Target[],
    /** Height of the targets' centers, in feet. */
    targetH: targetH,
    drill: null as null | {
      kind: DrillKind;
      phase: 'ready' | 'running' | 'done';
      t0: number;
      shown: string;
      shots: number;
      hits: number;
      route: number[];
      lastSample: number;
      sx: number;
      sy: number;
    },
  });
  const playApi = useRef({
    attach: (_mod: typeof import('../sandbox/physics')) => {},
    attachAvatar: (_kit: import('../sandbox/avatar').AvatarKit) => {},
    startOpps: (_mod: typeof import('../sandbox/opponents'), _count: number): boolean => false,
    stopOpps: () => {},
    attachCam: (_mod: typeof import('../sandbox/smoothCam')) => {},
    enter: () => {},
    exit: () => {},
    toStart: () => {},
    showRoute: (_r: number[] | null) => {},
    sync: () => {},
    setPose: (_p: PlayPose) => {},
    setTargets: (_t: Target[]) => {},
    refresh: () => {},
  });
  /** The paint readout on Shoot's ring. It redraws by itself, so a shot never redraws the whole 3D screen. */
  const showPaint = useRef<(p: Paint | null) => void>(() => {});
  const loadPod = useRef(() => {});
  const setTargetsLive = useRef<(t: Target[]) => void>(() => {});
  setTargetsLive.current = (t) => {
    setTargets(t);
    saveTargets(layout.id, t);
  };
  const setDrillLive = useRef(setDrill);
  const finishRef = useRef<(secs: number, d: { shots: number; hits: number; to: string; route: number[] }) => void>(() => {});
  finishRef.current = (secs, d) => {
    const r2 = Math.round(secs * 100) / 100;
    if (drillKind === 'shoot') {
      const rep: Rep = { id: newId(), at: Date.now(), secs: r2, shots: d.shots, hits: d.hits, targets: play.current.targets.length };
      const next = [...reps, rep];
      setReps(next);
      saveReps(layout.id, next);
      setBusy(`All hit in ${r2.toFixed(2)} s · ${d.hits} of ${d.shots} shots hit`);
    } else {
      const rep: BreakRep = { id: newId(), at: Date.now(), secs: r2, to: d.to, route: d.route };
      const next = [...breakReps, rep];
      setBreakReps(next);
      saveBreakReps(layout.id, next);
      setRouteId(rep.id);
      playApi.current.showRoute(d.route);
      setBusy(`${r2.toFixed(2)} s to ${d.to}`);
    }
    setDrill('done');
    setTimeout(() => setBusy(''), 2600);
  };
  // Moving the iPhone aims and leans (sandbox/tilt.ts), so Play there needs only the stick and Shoot.
  const phone = isPhone();
  const [motion, setMotion] = useState(loadMotion);
  const tilting = useRef({ want: false, stop: null as (() => void) | null, ask: false });
  /** iPhone asks to allow motion, and only from a tap. Without one, the next tap in Play asks. */
  const startMotion = async (): Promise<boolean> => {
    const t = tilting.current;
    if (!phone || t.stop) return true;
    t.want = true;
    t.ask = false;
    const got = await startTilt((turn) => {
      const P = play.current;
      const s = state.current;
      if (!P.on) return;
      if (turn.yaw || turn.pitch) {
        s.yaw += turn.yaw / s.zoom;
        s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch + turn.pitch / s.zoom));
        dirtyRef.current = true;
      }
      P.tipped = turn.lean;
    });
    if (typeof got !== 'function') {
      t.ask = got === 'tap' && t.want;
      return got === 'tap';
    }
    // Stopped, or started twice, while the question was up.
    if (!t.want || t.stop) got();
    else t.stop = got;
    return true;
  };
  const stopMotion = () => {
    const t = tilting.current;
    t.stop?.();
    tilting.current = { want: false, stop: null, ask: false };
    play.current.tipped = 0;
  };
  useEffect(() => stopMotion, []);
  const chooseMotion = async (on: boolean) => {
    setMotion(on);
    saveMotion(on);
    if (!on) return stopMotion();
    if (await startMotion()) return;
    setMotion(false);
    setBusy('Motion isn’t allowed, so your thumb aims');
    setTimeout(() => setBusy(''), 2600);
  };
  const startPlay = async () => {
    if (motion) void startMotion();
    if (person.shown) toggleFigure();
    if (birdsEye) toggleBirdsEye();
    // The physics engine (Rapier) and the animated player load only now, the first time you play, side by side.
    setBusy('Getting the game ready…');
    await Promise.all([
      (async () => {
        const [mod] = await Promise.all([import('../sandbox/physics'), styleRef.current === 'smooth' && loadSmoothCam()]);
        await mod.loadPhysics();
        playApi.current.attach(mod);
      })().catch(() => {
        // Still playable without it: the older, simpler bumping (or the classic camera) is used.
      }),
      (async () => {
        const mod = await import('../sandbox/avatar');
        playApi.current.attachAvatar(await mod.loadAvatars());
      })().catch(() => {
        // Still playable without it: the simple figure is used.
      }),
    ]);
    setBusy('');
    playApi.current.enter();
    setPlaying(true);
  };
  /** Starts a round against `count` computer opponents. Their code loads only now, the first time. */
  const startOpponents = async (count: number) => {
    cancelDrill();
    setOpp({ phase: 'loading', count, left: 0, note: '' });
    try {
      const mod = await import('../sandbox/opponents');
      if (playApi.current.startOpps(mod, count)) return;
    } catch {
      /* couldn't load: fall through */
    }
    setOpp({ phase: 'off', count, left: 0, note: '' });
    setBusy('Opponents need the player model, which didn’t load');
    setTimeout(() => setBusy(''), 2600);
  };
  const stopOpponents = () => {
    playApi.current.stopOpps();
    setOpp((o) => ({ ...o, phase: 'off', left: 0, note: '' }));
  };
  // camera-controls loads only for the smooth style (about 10.5 KB zipped).
  const loadSmoothCam = () => import('../sandbox/smoothCam').then((m) => playApi.current.attachCam(m));
  const chooseControls = (c: ControlStyle) => {
    saveControlStyle(c);
    setControlStyleState(c);
    stickEnd();
    if (c === 'smooth') void loadSmoothCam().catch(() => {});
    play.current.camSnap = true;
  };
  // Play tapped in Make or Plan: once the editor has switched to Walk, start playing.
  const wantPlay = !!fieldBar?.play?.want;
  useEffect(() => {
    if (!wantPlay || !canPlay || playing) return;
    fieldBar?.play?.done?.();
    void startPlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantPlay, canPlay]);
  const stopPlay = () => {
    stopMotion();
    stopOpponents();
    playApi.current.exit();
    setPlaying(false);
    setDrill('off');
    setRouteId(null);
    setPose('stand');
    setLean(0);
  };
  const setPlayPose = (p: PlayPose) => {
    setPose(p);
    play.current.pose = p;
    playApi.current.setPose(p);
    // No leaning while lying down.
    if (p === 'prone') {
      setLean(0);
      play.current.lean = 0;
    }
    play.current.lanesDirty = true;
    playApi.current.refresh();
  };
  /** A slide ends crouched and a dive ends prone (sandbox/move.ts). */
  const poseFromMove = useRef<(p: PlayPose) => void>(() => {});
  poseFromMove.current = (p) => {
    if (play.current.pose !== p) setPlayPose(p);
  };
  const setPlayCrouch = (on: boolean) => setPlayPose(on ? 'crouch' : 'stand');
  const toggleLean = (dir: -1 | 1) => {
    if (play.current.pose === 'prone') return;
    const next = lean === dir ? 0 : dir;
    setLean(next);
    play.current.lean = next;
    play.current.lanesDirty = true;
    playApi.current.refresh();
  };
  const setSprintingLive = useRef(setSprinting);
  const choosePlayView = (v: PlayView) => {
    setPlayView(v);
    savePlayView(v);
    play.current.view = v;
    playApi.current.refresh();
  };
  const toggleLanes = () => {
    setLanesOn(!lanesOn);
    play.current.lanes = !lanesOn;
    play.current.lanesDirty = true;
    playApi.current.refresh();
  };
  const freshDrill = (kind: DrillKind) => ({ kind, phase: 'ready' as const, t0: 0, shown: '', shots: 0, hits: 0, route: [], lastSample: 0, sx: play.current.x, sy: play.current.y });
  /** Starts a rep. Shooting: place targets first when there are none (or when asked), then stand them all up. */
  const startDrill = (kind: DrillKind = drillKind, place = false) => {
    const P = play.current;
    setDrillKind(kind);
    if (kind === 'breakout') {
      playApi.current.setTargets([]);
      playApi.current.toStart();
      P.placing = false;
      P.drill = freshDrill('breakout');
      setPlayCrouch(false);
      setDrill('ready');
      return;
    }
    playApi.current.showRoute(null);
    setRouteId(null);
    const placing = place || targets.length === 0;
    P.placing = placing;
    P.drill = placing ? null : freshDrill('shoot');
    playApi.current.setTargets(targets);
    setDrill(placing ? 'placing' : 'ready');
  };
  const donePlacing = () => {
    const P = play.current;
    P.placing = false;
    P.drill = freshDrill('shoot');
    playApi.current.setTargets(targets);
    setDrill('ready');
  };
  /** Raise or lower every target by half a foot. */
  const nudgeTargetH = (step: number) => {
    const h = Math.min(TARGET_Y_MAX, Math.max(TARGET_Y_MIN, targetH + step));
    if (h === targetH) return;
    setTargetH(h);
    saveTargetHeight(layout.id, h);
    play.current.targetH = h;
    playApi.current.setTargets(play.current.targets);
  };
  const cancelDrill = () => {
    play.current.drill = null;
    play.current.placing = false;
    playApi.current.setTargets([]);
    setDrill('off');
  };
  const finishNow = () => finishTick.current();
  const lastList: Array<{ secs: number }> = drillKind === 'shoot' ? reps : breakReps;
  const lastSecs = lastList.length ? lastList[lastList.length - 1].secs.toFixed(2) + ' s' : '';
  const fireRef = useRef<() => void>(() => {});
  const placeTap = useRef<(x: number, y: number) => void>(() => {});
  const finishTick = useRef<() => void>(() => {});
  const pickRep = (r: BreakRep | null) => {
    setRouteId(r ? r.id : null);
    playApi.current.showRoute(r ? r.route : null);
  };
  const deleteRep = (id: string) => {
    if (drillKind === 'shoot') {
      const next = reps.filter((r) => r.id !== id);
      setReps(next);
      saveReps(layout.id, next);
    } else {
      const next = breakReps.filter((r) => r.id !== id);
      setBreakReps(next);
      saveBreakReps(layout.id, next);
      if (routeId === id) pickRep(null);
    }
  };
  // Leaving Walk (or the Sandbox) ends play.
  useEffect(() => {
    if (!canPlay && playing) stopPlay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPlay]);

  /** Puts the player figure a few steps in front of you, facing the way you face. */
  const placeFigure = (p: { height: number; pose: Pose }, reuseSpot: boolean) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const old = figureRef.current;
    const s = state.current;
    let pos: THREE.Vector3;
    let rotY: number;
    if (reuseSpot && old) {
      pos = old.position.clone();
      rotY = old.rotation.y;
    } else {
      pos = new THREE.Vector3(s.pos.x - Math.sin(s.yaw) * 10, 0, s.pos.z - Math.cos(s.yaw) * 10);
      rotY = s.yaw + Math.PI / 2;
    }
    if (old) {
      scene.remove(old);
      disposeFigure(old);
    }
    const fig = makeFigure(p.height, p.pose);
    fig.position.copy(pos);
    fig.rotation.y = rotY;
    scene.add(fig);
    figureRef.current = fig;
  };

  const choosePose = (pose: Pose) => {
    const next = { ...person, pose };
    setPerson(next);
    changeEye(eyeFor(next.height, pose));
    if (person.shown) placeFigure(next, true);
  };

  /** Holding on the player steps them through stand, crouch, kneel and prone. */
  const holdPose = useRef<() => void>(() => {});
  holdPose.current = () => {
    const pose = POSE_CYCLE[(POSE_CYCLE.indexOf(person.pose) + 1) % POSE_CYCLE.length];
    const next = { ...person, pose };
    setPerson(next);
    placeFigure(next, true);
    setBusy(POSE_NAME[pose]);
    setTimeout(() => setBusy(''), 900);
  };

  const changeHeight = (d: number) => {
    const height = Math.round(Math.max(4.5, Math.min(7.5, person.height + d)) * 12) / 12;
    const next = { ...person, height };
    setPerson(next);
    onSettings({ personHeight: height });
    changeEye(eyeFor(height, next.pose));
    if (person.shown) placeFigure(next, true);
  };

  const toggleFigure = () => {
    if (person.shown) {
      const scene = sceneRef.current;
      if (scene && figureRef.current) {
        scene.remove(figureRef.current);
        disposeFigure(figureRef.current);
        figureRef.current = null;
      }
      setPerson({ ...person, shown: false });
    } else {
      placeFigure(person, false);
      setPerson({ ...person, shown: true });
    }
  };

  // Plan has no player: hide it when switching over. The camera stays exactly where it was.
  useEffect(() => {
    if (!review && person.shown) toggleFigure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [review]);

  useEffect(() => {
    const host = hostRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setError('3D is not available on this device.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = look.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';

    const camera = new THREE.PerspectiveCamera(BASE_FOV, 1, nearFor(0), 5000);
    camera.rotation.order = 'YXZ';
    const world = buildFieldScene(layout, library, renderer, settings.sun);
    const dropBanners = addBanners(world.scene, () => { dirtyRef.current = true; });
    let solids = makeSolids(layout.bunkers, library);
    resyncSolids.current = (bunkers) => {
      solids = makeSolids(bunkers, library);
      phys?.syncBunkers(world.pickables as THREE.Mesh[]);
    };
    // The field's Walk: run straight into a bunker that isn't set and it sticks to the front of the player,
    // square and at the same distance, moving with every step until you back away from it (Goldy, Dec 13).
    const pushed = new Set<THREE.Object3D>();
    let pushedAt = 0;
    let stuck: null | { m: THREE.Object3D } = null;
    const playerAt = () => ({ x: play.current.x - FIELD_LENGTH / 2, z: play.current.y - FIELD_WIDTH / 2 });
    /** Before the player moves: a stuck bunker goes first, by the same step. Returns false once you back away. */
    const carryStuck = (dx: number, dz: number) => {
      if (!stuck) return;
      if (!world.pickables.includes(stuck.m)) {
        stuck = null;
        return;
      }
      const step = Math.hypot(dx, dz);
      if (step < 1e-6) return;
      const p = playerAt();
      const ox = stuck.m.position.x - p.x;
      const oz = stuck.m.position.z - p.z;
      const on = Math.hypot(ox, oz) || 1;
      // Backing away (or turning well off it) lets go.
      if ((dx * ox + dz * oz) / (step * on) < -0.2) {
        stuck = null;
        return;
      }
      stuck.m.position.x += dx;
      stuck.m.position.z += dz;
      pushed.add(stuck.m);
      pushedAt = performance.now();
      phys?.syncBunkers(world.pickables as THREE.Mesh[]);
      shadowDirtyRef.current = true;
    };
    /** After the player moves: blocked head-on by a bunker that isn't set? It sticks. */
    const pushBunker = (bx: number, bz: number) => {
      if (stuck) return;
      const blocked = Math.hypot(bx, bz);
      if (blocked < 0.002) return;
      const p = playerAt();
      let best: THREE.Object3D | null = null;
      let bestD = Infinity;
      for (const m of world.pickables) {
        const b = bunkersRef.current.find((x) => x.id === m.userData.bunkerId);
        const t = b && !b.set ? typeById(library, b.typeId) : undefined;
        if (!t) continue;
        const dx = m.position.x - p.x;
        const dz = m.position.z - p.z;
        const d = Math.hypot(dx, dz);
        // Straight ahead (within about 45 degrees of the way you were blocked) and close enough to touch.
        if (d < footprintRadius(t, b!.orientation) + 2.5 && (dx * bx + dz * bz) / (d * blocked || 1) > 0.7 && d < bestD) {
          best = m;
          bestD = d;
        }
      }
      if (best) stuck = { m: best };
    };
    /** Saves pushed bunkers once the pushing stops. */
    const settlePushed = (now: number) => {
      if (!pushed.size || now - pushedAt < 350) return;
      for (const m of pushed) {
        const id = m.userData.bunkerId as string;
        grabRef.current?.onChange(id, { x: Math.round((m.position.x + FIELD_LENGTH / 2) * 1000) / 1000, y: Math.round((m.position.z + FIELD_WIDTH / 2) * 1000) / 1000 }, true);
      }
      pushed.clear();
    };
    const glows = new THREE.Group();
    glows.renderOrder = 11;
    world.scene.add(glows);
    const glowGeo = new THREE.CircleGeometry(0.55, 24).rotateX(-Math.PI / 2);
    const dotGeo = new THREE.CircleGeometry(0.22, 16).rotateX(-Math.PI / 2);
    const glowOn = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85, depthTest: false });
    const dotOff = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false });
    // The field photo: a flat picture just above the grass, see-through like in 2D.
    const photoMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    const photoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), photoMat);
    photoMesh.renderOrder = 1;
    photoMesh.visible = false;
    world.scene.add(photoMesh);
    let photoImg: HTMLImageElement | null = null;
    photoFn.current = (bd, img) => {
      if (img !== photoImg) {
        photoMat.map?.dispose();
        photoMat.map = img ? new THREE.Texture(img) : null;
        if (photoMat.map) {
          photoMat.map.colorSpace = THREE.SRGBColorSpace;
          photoMat.map.needsUpdate = true;
        }
        photoMat.needsUpdate = true;
        photoImg = img;
      }
      photoMesh.visible = !!(bd && img && !bd.hidden);
      if (bd) {
        photoMesh.scale.set(bd.w * bd.ftPerPx, 1, bd.h * bd.ftPerPx);
        photoMesh.position.set(bd.x - FIELD_LENGTH / 2, 0.04, bd.y - FIELD_WIDTH / 2);
        photoMesh.rotation.y = (-bd.rot * Math.PI) / 180;
        photoMat.opacity = 1 - bd.fade;
      }
      dirtyRef.current = true;
    };
    const ph0 = editRef.current?.photo;
    photoFn.current(ph0?.bd ?? null, ph0?.img ?? null);
    // The picked bunker's blue glow around its foot (Goldy, Dec 20), one texture per shape and turn.
    const haloMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), haloMat);
    halo.renderOrder = 3;
    halo.visible = false;
    world.scene.add(halo);
    let haloKey = '';
    const HALO_PAD = 4;
    const HALO_PX = 24;
    const showHalo = (b: PlacedBunker | undefined, t: BunkerType | undefined, at?: { x: number; y: number }) => {
      halo.visible = !!(b && t);
      if (!b || !t) return;
      const key = [b.typeId, b.orientation, b.rot, b.flip].join(':');
      if (key !== haloKey) {
        haloKey = key;
        const o = placedOutline({ ...b, x: 0, y: 0 }, t);
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i < o.length; i += 2) {
          minX = Math.min(minX, o[i]); maxX = Math.max(maxX, o[i]);
          minY = Math.min(minY, o[i + 1]); maxY = Math.max(maxY, o[i + 1]);
        }
        const w = maxX - minX + HALO_PAD * 2;
        const h = maxY - minY + HALO_PAD * 2;
        const c = document.createElement('canvas');
        c.width = Math.ceil(w * HALO_PX);
        c.height = Math.ceil(h * HALO_PX);
        const g = c.getContext('2d')!;
        const path = () => {
          g.beginPath();
          for (let i = 0; i < o.length; i += 2) g.lineTo((o[i] - minX + HALO_PAD) * HALO_PX, (o[i + 1] - minY + HALO_PAD) * HALO_PX);
          g.closePath();
        };
        g.lineJoin = 'round';
        g.shadowColor = 'rgba(47,123,255,1)';
        g.shadowBlur = 2 * HALO_PX;
        g.strokeStyle = 'rgba(90,160,255,1)';
        g.lineWidth = 0.9 * HALO_PX;
        path();
        for (let i = 0; i < 3; i++) g.stroke();
        haloMat.map?.dispose();
        haloMat.map = new THREE.CanvasTexture(c);
        haloMat.map.colorSpace = THREE.SRGBColorSpace;
        haloMat.needsUpdate = true;
        halo.scale.set(w, 1, h);
        halo.userData.cx = (minX + maxX) / 2;
        halo.userData.cy = (minY + maxY) / 2;
      }
      const x = at?.x ?? b.x;
      const y = at?.y ?? b.y;
      halo.position.set(x + halo.userData.cx - FIELD_LENGTH / 2, 0.07, y + halo.userData.cy - FIELD_WIDTH / 2);
    };
    glowFn.current = (id, at) => {
      glows.clear();
      const b = id ? bunkersRef.current.find((x) => x.id === id) : undefined;
      const t = b && !b.set ? typeById(library, b.typeId) : undefined;
      showHalo(b, t, at);
      if (b && t) {
        for (const c of cornerMarks(t, { ...b, ...at }, SNAP_FT)) {
          const m = new THREE.Mesh(c.on ? glowGeo : dotGeo, c.on ? glowOn : dotOff);
          m.position.set(c.x - FIELD_LENGTH / 2, 0.06, c.y - FIELD_WIDTH / 2);
          // From high above, bigger so they still show; close up, true size.
          m.scale.setScalar(state.current.birdsEye ? Math.max(1, 2.5 / state.current.zoom) : 1);
          m.renderOrder = 11;
          glows.add(m);
        }
      }
      dirtyRef.current = true;
    };
    // Lined-up marks (Goldy's picks from 2D, Dec 12): a medium soft glow about 4 ft across under each corner on a
    // grid crossing, and pick D under a side on a grid line: a thin line with a soft glow, faded at both ends.
    const lined = new THREE.Group();
    world.scene.add(lined);
    const linedTex = (w: number, h: number, paint: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      paint(c.getContext('2d')!);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      return tx;
    };
    // Added light (not painted over), so the green reads on green grass; drawn over the bunker's foot from above.
    const spotMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      map: linedTex(64, 64, (g) => {
        const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        for (const [at, a] of [[0, 1], [0.2, 0.85], [0.45, 0.55], [0.7, 0.25], [0.88, 0.08], [1, 0]]) r.addColorStop(at, `rgba(90,255,140,${a})`);
        g.fillStyle = r;
        g.fillRect(0, 0, 64, 64);
      }),
    });
    const edgeMat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      map: linedTex(128, 32, (g) => {
        const v = g.createLinearGradient(0, 0, 0, 32);
        for (const [at, a] of [[0, 0], [0.25, 0.25], [0.4, 0.55], [0.5, 0.85], [0.6, 0.55], [0.75, 0.25], [1, 0]]) v.addColorStop(at, `rgba(90,255,140,${a})`);
        g.fillStyle = v;
        g.fillRect(0, 0, 128, 32);
        g.fillStyle = 'rgb(170,255,190)';
        g.fillRect(0, 15, 128, 2);
        // Fade both ends (the glow never reaches past the side).
        g.globalCompositeOperation = 'destination-in';
        const f = g.createLinearGradient(0, 0, 128, 0);
        for (let i = 0; i <= 8; i++) f.addColorStop(i / 8, `rgba(0,0,0,${edgeFade(i / 8)})`);
        g.fillStyle = f;
        g.fillRect(0, 0, 128, 32);
      }),
    });
    const spotGeo = new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2);
    const edgeGeo = new THREE.PlaneGeometry(1, 2).rotateX(-Math.PI / 2);
    linedFn.current = (bunkers) => {
      lined.clear();
      if (!editRef.current) return;
      const step = SNAP_FT;
      const kinds = bunkers.map((b) => ({ b, t: typeById(library, b.typeId) })).filter((k): k is { b: PlacedBunker; t: BunkerType } => !!k.t);
      const marks = linedUp(kinds, (k) => alignedCrossings(k.t, k.b, step), (k) => alignedEdges(k.t, k.b, step));
      for (const [x, y] of marks.spots) {
        const m = new THREE.Mesh(spotGeo, spotMat);
        m.position.set(x - FIELD_LENGTH / 2, 0.05, y - FIELD_WIDTH / 2);
        m.renderOrder = 2;
        lined.add(m);
      }
      for (const [x1, y1, x2, y2] of marks.edges) {
        const m = new THREE.Mesh(edgeGeo, edgeMat);
        m.scale.x = Math.hypot(x2 - x1, y2 - y1);
        m.position.set((x1 + x2) / 2 - FIELD_LENGTH / 2, 0.05, (y1 + y2) / 2 - FIELD_WIDTH / 2);
        m.rotation.y = -Math.atan2(y2 - y1, x2 - x1);
        m.renderOrder = 2;
        lined.add(m);
      }
      dirtyRef.current = true;
    };
    linedFn.current(bunkersRef.current);
    // Play mode: bunkers you can bump into, with the start boxes too (the player can't walk through them).
    const solidBunkers = layout.bunkers.filter((b) => typeById(library, b.typeId));
    const sbType = typeById(library, 'startbase');
    const playSolids = sbType
      ? [...solids, ...makeSolids([0, 1].map((side) => ({ id: 'sb' + side, typeId: 'startbase', x: side ? FIELD_LENGTH - sbType.width / 2 : sbType.width / 2, y: FIELD_WIDTH / 2, rot: 90, orientation: 'upright' as const })), library)]
      : solids;
    const shapes = outlines(solids);
    const playShapes = outlines(playSolids);
    const sbDepth = sbType ? sbType.width : 4;
    // Rapier physics for Play (null until Play first opens, or if it couldn't load).
    let phys: import('../sandbox/physics').Physics | null = null;
    // camera-controls follow camera (smooth style only; null until it loads).
    let smoothCam: import('../sandbox/smoothCam').SmoothCam | null = null;
    world.setShadows(look.shadows || settings.shadows || !!settings.sun, renderer);
    const sight = makeSight3d(world.scene);
    sightRef.current = sight;
    const sim3d = makeShotSim3d(world.scene);
    sim3dRef.current = sim3d;
    repaintSight();
    shadowFn.current = (on) => {
      world.setShadows(on, renderer);
      shadowDirtyRef.current = true;
    };
    sceneRef.current = world.scene;
    worldRef.current = world;
    drawSimRef.current();

    // Aim marker: shows exactly where a bounce shot hits a bunker, or where a lob lands.
    const marker = new THREE.Group();
    const markerDot = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
    const markerRing = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.0, 32), new THREE.MeshBasicMaterial({ color: 0x5cb8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthTest: false }));
    markerDot.renderOrder = markerRing.renderOrder = 10;
    marker.add(markerDot, markerRing);
    marker.visible = false;
    world.scene.add(marker);
    const aimRay = new THREE.Raycaster();
    const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const aimPt = new THREE.Vector3();
    const updateMarker = () => {
      const d = draftRef.current;
      if (!d || d.layer === 'breakout') {
        marker.visible = false;
        return;
      }
      aimRay.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hit = aimRay.intersectObjects(world.pickables, false)[0];
      if (hit && hit.face) {
        marker.position.copy(hit.point);
        const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
        markerRing.lookAt(hit.point.clone().add(n));
        markerRing.position.set(0, 0, 0);
        marker.visible = true;
      } else if (aimRay.ray.intersectPlane(aimPlane, aimPt)) {
        marker.position.copy(aimPt).setY(0.05);
        markerRing.lookAt(aimPt.clone().setY(10));
        marker.visible = true;
      } else marker.visible = false;
    };

    // ---- Play mode objects: built once, hidden until you play ----
    const P = play.current;
    const h = settings.personHeight;
    // The still player, made only if you start to play before the animated one has loaded.
    let bodies: Record<PlayPose, PlayBody> | null = null;
    // The animated player (sandbox/avatar.ts) takes over from the simple figure once its model has loaded.
    let avatar: Avatar | null = null;
    let avatarKit: AvatarKit | null = null;
    let opps: Opponents | null = null;
    /** The opponents round: when it started, and whether it's over. */
    const round = { on: false, t0: 0, over: false, shown: '' };
    /** Each opponent's last shot: where from (scene feet) and when. The arrows around the crosshair point at these. */
    const lastShots: Array<{ x: number; z: number; at: number } | undefined> = [];
    // Through your eyes, the marker sits in the lower right of the view.
    const viewMarker = sandbox ? makeViewMarker() : null;
    if (viewMarker) {
      camera.add(viewMarker.group);
      world.scene.add(camera);
    }
    /** The marker's kick from your last shot (1 fades to 0), feet run, and how hard you're running (0 to 1, eased). */
    let kick = 0;
    let ran = 0;
    let effort = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    /** Snap shooting: where you're leaning out to for this shot, when to tuck back in, and whether a tap's one ball is still to come. */
    let snap: (Snap & { at: number; until: number; owed: boolean }) | null = null;
    let snapSide: 1 | -1 = 1;
    let pressed = false;
    /** Where your eyes and marker are, after leaning (field feet). */
    const peek = { x: 0, y: 0 };
    const gunHeight = () => (P.pose === 'prone' ? 0.8 : P.pose === 'crouch' ? 3 : GUN_HEIGHT);
    // Lanes from here: a see-through fan on the ground, recast when you move.
    const rim = new Float32Array(LANE_RAYS * 2);
    const fanPos = new Float32Array((LANE_RAYS + 1) * 3);
    const fanGeo = new THREE.BufferGeometry();
    fanGeo.setAttribute('position', new THREE.BufferAttribute(fanPos, 3));
    const fanIdx: number[] = [];
    for (let i = 0; i < LANE_RAYS; i++) fanIdx.push(0, ((i + 1) % LANE_RAYS) + 1, i + 1);
    fanGeo.setIndex(fanIdx);
    const fanMat = new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    const fan = new THREE.Mesh(fanGeo, fanMat);
    fan.frustumCulled = false;
    fan.renderOrder = 2;
    fan.visible = false;
    world.scene.add(fan);
    let lanesReady = false;
    const castFan = () => {
      castLanes(peek.x, peek.y, gunHeight(), shapes, rim);
      fanPos[0] = peek.x - FIELD_LENGTH / 2;
      fanPos[1] = 0.08;
      fanPos[2] = peek.y - FIELD_WIDTH / 2;
      for (let i = 0; i < LANE_RAYS; i++) {
        fanPos[(i + 1) * 3] = rim[i * 2] - FIELD_LENGTH / 2;
        fanPos[(i + 1) * 3 + 1] = 0.08;
        fanPos[(i + 1) * 3 + 2] = rim[i * 2 + 1] - FIELD_WIDTH / 2;
      }
      fanGeo.attributes.position.needsUpdate = true;
      P.lanesDirty = false;
      lanesReady = true;
    };
    // A rep's route, drawn on the ground.
    let routeLine: THREE.Line | null = null;
    let routePts: number[] | null = null;
    const routeMat = new THREE.LineBasicMaterial({ color: 0x5cb8ff, depthTest: false, transparent: true });
    // Shooting drill targets: Kenney's big target as a flat picture that turns to face you; each hit spins it once,
    // sweeping it to the next rainbow color.
    const kit = targetKit(() => {
      dirtyRef.current = true;
    });
    /** spin: how much of the one-turn spin is left, in radians; dir: which way it turns. spins: hits so far (its rainbow color). */
    const targetMeshes: Array<{ m: THREE.Group; up: boolean; x: number; y: number; spin: number; dir: number; spins: number }> = [];
    const clearTargets = () => {
      for (const t of targetMeshes) {
        world.scene.remove(t.m);
        kit.drop(t.m);
      }
      targetMeshes.length = 0;
    };
    const standTargets = (list: Target[]) => {
      clearTargets();
      clearSplats();
      for (const t of list) {
        const m = kit.make(P.targetH);
        m.position.set(t.x - FIELD_LENGTH / 2, 0, t.y - FIELD_WIDTH / 2);
        world.scene.add(m);
        targetMeshes.push({ m, up: true, x: t.x, y: t.y, spin: 0, dir: 1, spins: 0 });
      }
      P.targets = list;
      physTargets();
      dirtyRef.current = true;
      shadowDirtyRef.current = true;
    };
    // Paintballs: a small pool, moved only while they fly.
    // Drawn bigger than a real 0.68 ball (about 4x) so you can follow it, with a glowing tail.
    const ballGeo = new THREE.SphereGeometry(0.26, 10, 8);
    const ballMat = new THREE.MeshBasicMaterial({ color: 0xffd21f });
    const TAIL = 6;
    const tailGeo = new THREE.ConeGeometry(0.24, TAIL, 8, 1, true);
    tailGeo.translate(0, TAIL / 2, 0);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xffe680, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
    const UP = new THREE.Vector3(0, 1, 0);
    const back = new THREE.Vector3();
    const balls: Array<{ m: THREE.Mesh; tail: THREE.Mesh; v: THREE.Vector3; life: number; mine: boolean; heard: boolean }> = [];
    // Paint splats where balls break, cleared each rep.
    const splatGeo = new THREE.SphereGeometry(0.35, 10, 6);
    const splatMat = new THREE.MeshBasicMaterial({ color: 0xffc400 });
    const splats: THREE.Mesh[] = [];
    let splatNext = 0;
    const splat = (p: THREE.Vector3) => {
      let m = splats[splatNext];
      if (!m) {
        m = new THREE.Mesh(splatGeo, splatMat);
        m.scale.set(1, 0.3, 1);
        splats.push(m);
        world.scene.add(m);
      }
      m.position.set(p.x, Math.max(0.03, p.y), p.z);
      m.visible = true;
      splatNext = (splatNext + 1) % 40;
    };
    const clearSplats = () => {
      for (const m of splats) m.visible = false;
    };
    const aimCaster = new THREE.Raycaster();
    const aimAt = new THREE.Vector3();
    const groundY0 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    /** Where the marker points right now, with no spread: the end of the barrel, and the angles. */
    const aimNow = () => {
      aimCaster.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hit = aimCaster.intersectObjects([...world.pickables, ...targetMeshes.map((t) => kit.faceOf(t.m))], false)[0];
      // Aiming at the sky (nothing under the crosshair): the ball goes exactly where the crosshair points, no lob.
      let skyward = false;
      // An opponent under the crosshair is what you're aiming at, not the bunker or net behind them.
      const { origin, direction } = aimCaster.ray;
      const onBody = opps && round.on ? bodyUnderAim(origin, direction, hit?.distance ?? SHOT_FADE_END, opps.bodies().map((o) => o.c)) : -1;
      const near = onBody < 0 && opps && round.on ? leadUnderAim(origin, direction, hit?.distance ?? SHOT_FADE_END, opps.bodies().map((o) => o.c)) : onBody;
      if (near >= 0) aimAt.copy(origin).addScaledVector(direction, near);
      else if (hit) aimAt.copy(hit.point);
      else if (!aimCaster.ray.intersectPlane(groundY0, aimAt) || aimAt.distanceTo(aimCaster.ray.origin) > SHOT_FADE_END) {
        aimAt.copy(aimCaster.ray.origin).addScaledVector(aimCaster.ray.direction, SHOT_FADE_END);
        skyward = true;
      }
      // Out of the marker's barrel, aimed a little up so the arc lands where the crosshair points.
      const gun = new THREE.Vector3();
      const body = bodies?.[P.pose];
      if (viewMarker && P.view === 'eyes') {
        camera.updateMatrixWorld(true);
        viewMarker.muzzle.getWorldPosition(gun);
      } else if (avatar) {
        avatar.group.updateMatrixWorld(true);
        avatar.muzzle.getWorldPosition(gun);
      } else if (body) {
        body.group.updateMatrixWorld(true);
        body.muzzle.getWorldPosition(gun);
      } else gun.set(peek.x - FIELD_LENGTH / 2, gunHeight(), peek.y - FIELD_WIDTH / 2);
      const flat = Math.hypot(aimAt.x - gun.x, aimAt.z - gun.z);
      const line = Math.atan2(aimAt.y - gun.y, flat);
      let elev = line;
      if (flat <= 0.5) elev = -Math.PI / 2;
      else if (!skyward) {
        // Near: arc up so the ball lands on the crosshair. Far (SHOT_FADE_START to SHOT_FADE_END ft, about the most a paintball
        // can reach): fade that arc out bit by bit, so the ball's angle never jumps as the crosshair slides up into the sky.
        const arc = aimElevation(flat, aimAt.y - gun.y) - line;
        const fade = Math.min(1, Math.max(0, (SHOT_FADE_END - aimAt.distanceTo(aimCaster.ray.origin)) / (SHOT_FADE_END - SHOT_FADE_START)));
        elev = line + arc * fade;
      }
      return { gun, elev, az: Math.atan2(aimAt.z - gun.z, aimAt.x - gun.x) };
    };
    /** Paint leaves along the barrel, and keeps the speed you're running at. */
    const muzzleVelocity = (elev: number, az: number) =>
      new THREE.Vector3(Math.cos(elev) * Math.cos(az), Math.sin(elev), Math.cos(elev) * Math.sin(az)).multiplyScalar(BALL_SPEED).add(new THREE.Vector3(P.mv.vx, 0, P.mv.vz));
    const fire = () => {
      const d = P.drill;
      // The first shot starts the shooting clock.
      if (d && d.kind === 'shoot' && d.phase === 'ready') {
        d.phase = 'running';
        d.t0 = performance.now();
        setDrillLive.current('running');
      }
      if (d && d.kind === 'shoot' && d.phase === 'running') d.shots++;
      click();
      kick = 1;
      const { gun, elev, az } = aimNow();
      // Spread: no two balls leave quite the same way.
      launch(gun, muzzleVelocity(elev + gauss() * SPREAD, az + gauss() * SPREAD), true);
    };
    const setPaint = (p: Paint | null) => {
      P.paint = p;
      showPaint.current(p);
    };
    loadPod.current = () => {
      if (!P.paint || !startLoad(P.paint)) return;
      pour(LOAD_SECS);
      showPaint.current(P.paint);
      dirtyRef.current = true;
    };
    /** How far you can lean to one side (1 is right) before bumping into something, feet. */
    const leanRoom = (side: number) => {
      const yaw = state.current.yaw;
      return rayDist(P.x, P.y, Math.cos(yaw) * side, -Math.sin(yaw) * side, 0, playShapes, false) - 0.5;
    };
    /** A bunker is right in front of you. */
    const tucked = () => {
      const { yaw } = state.current;
      const at = new THREE.Vector3(P.x - FIELD_LENGTH / 2, P.pose === 'prone' ? 0.8 : 2, P.y - FIELD_WIDTH / 2);
      return !!phys?.cast(at, new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), SNAP_REACH);
    };
    /** The lean, or stand-up, that gets your marker and eyes past the bunker you're behind. */
    const seekSnap = (): Snap | null => {
      if (!phys) return null;
      const { yaw } = state.current;
      const cp = Math.cos(state.current.pitch);
      const look = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(state.current.pitch), -Math.cos(yaw) * cp);
      const from = new THREE.Vector3();
      const clear = (lean: number, stand: boolean) => {
        const eye = eyeFor(settings.personHeight, stand || P.pose === 'stand' ? 'standing' : P.pose);
        const past = (side: number, y: number) =>
          !phys!.cast(from.set(P.x - FIELD_LENGTH / 2 + Math.cos(yaw) * side, y, P.y - FIELD_WIDTH / 2 - Math.sin(yaw) * side), look, SNAP_REACH);
        // The marker is beside your eyes, on the side you're leaning (the right when you're not).
        return past(lean, eye) && past(lean + (lean < 0 ? -GUN_SIDE : GUN_SIDE), eye - GUN_DROP);
      };
      return findSnap(clear, leanRoom, P.pose === 'crouch', snapSide);
    };
    /** Sends one ball from `gun` at velocity `v`. Yours, or an opponent's. */
    const launch = (gun: THREE.Vector3, v: THREE.Vector3, mine: boolean) => {
      let b = balls.find((x) => x.life <= 0);
      if (!b) {
        if (balls.length >= 60) return;
        const tail = new THREE.Mesh(tailGeo, tailMat);
        b = { m: new THREE.Mesh(ballGeo, ballMat), tail, v: new THREE.Vector3(), life: 0, mine, heard: false };
        b.m.add(tail);
        balls.push(b);
        world.scene.add(b.m);
      }
      b.mine = mine;
      b.heard = false;
      b.m.position.copy(gun);
      b.v.copy(v);
      b.life = 4;
      b.m.visible = true;
      b.tail.scale.setScalar(0.3); // the tail grows in over the first few feet
    };
    /** Your body for an opponent's ball (scene feet): standing or crouched upright, or lying along where you face. */
    const myBody = (): Capsule => {
      const x = peek.x - FIELD_LENGTH / 2;
      const z = peek.y - FIELD_WIDTH / 2;
      if (P.pose === 'prone') {
        const fx = -Math.sin(state.current.yaw);
        const fz = -Math.cos(state.current.yaw);
        return { ax: x - fx * 2.4, ay: 0.55, az: z - fz * 2.4, bx: x + fx * 2.6, by: 0.55, bz: z + fz * 2.6, r: 0.6 };
      }
      const top = bodyTop(h, P.pose === 'crouch') + (P.mv.act === 'dive' ? diveLift(P.mv.t) : 0);
      return { ax: x, ay: 0.6, az: z, bx: x, by: P.mv.act === 'slide' ? 2 : top, bz: z, r: BODY_R };
    };
    /** You got hit: the round is lost. */
    const playerHit = () => {
      if (!round.on || round.over) return;
      round.over = true;
      avatar?.hit();
      const secs = (performance.now() - round.t0) / 1000;
      const left = opps?.left() ?? 0;
      const total = opps?.total() ?? 0;
      setOppLive.current((o) => ({ ...o, phase: 'lost', left, note: `You're hit · ${total - left} of ${total} out · ${secs.toFixed(1)} s` }));
    };
    /** You hit opponent i. */
    const oppHit = (i: number) => {
      if (!opps || !round.on || round.over) return;
      const left = opps.knock(i);
      if (left === 0) {
        round.over = true;
        const secs = (performance.now() - round.t0) / 1000;
        setOppLive.current((o) => ({ ...o, phase: 'won', left: 0, note: `You won · all ${opps!.total()} out in ${secs.toFixed(1)} s` }));
      } else setOppLive.current((o) => ({ ...o, left }));
    };
    /**
     * Every hit spins the target around once, to its next rainbow color; hits during a spin don't count. The first hit counts it as down.
     * A hit right of center (as the shooter sees it) pushes that side back, so it spins left, and the other way round.
     */
    const knock = (t: (typeof targetMeshes)[number], at: THREE.Vector3) => {
      if (t.spin > 0) return;
      t.spin = Math.PI * 2;
      const a = t.m.rotation.y;
      t.dir = (at.x - t.m.position.x) * Math.cos(a) - (at.z - t.m.position.z) * Math.sin(a) >= 0 ? 1 : -1;
      t.spins++;
      dirtyRef.current = true;
      if (!t.up) return;
      t.up = false;
      const d = P.drill;
      if (d && d.kind === 'shoot' && d.phase === 'running') {
        d.hits++;
        if (targetMeshes.every((x) => !x.up)) finishTick.current();
      }
    };
    const prevPt = new THREE.Vector3();
    const segDir = new THREE.Vector3();
    const stepBalls = (dt: number): boolean => {
      let any = false;
      const steps = Math.ceil(dt / 0.004);
      const h = dt / steps;
      for (const b of balls) {
        if (b.life <= 0) continue;
        any = true;
        for (let i = 0; i < steps && b.life > 0; i++) {
          const sp = b.v.length();
          b.v.multiplyScalar(1 - DRAG * sp * h);
          b.v.y -= GRAVITY * h;
          prevPt.copy(b.m.position);
          b.m.position.addScaledVector(b.v, h);
          b.life -= h;
          const p = b.m.position;
          // An opponent's ball going past your head: heard once, on the side it passes.
          if (!b.mine && !b.heard && round.on && !round.over) {
            const dx = p.x - (peek.x - FIELD_LENGTH / 2);
            const dz = p.z - (peek.y - FIELD_WIDTH / 2);
            if (Math.hypot(dx, dz) < NEAR_MISS) {
              b.heard = true;
              whizz(panOf(bearing(state.current.yaw, dx, dz)));
            }
          }
          // People first: the ball hits a body if it gets there before any bunker.
          if (round.on && !round.over) {
            const bunkerFrac = phys ? (() => {
              segDir.subVectors(p, prevPt);
              const len = segDir.length();
              const r = len > 1e-6 ? phys!.cast(prevPt, segDir.clone().divideScalar(len), len) : null;
              return r ? r.dist / len : 2;
            })() : 2;
            let who = -2;
            let at = bunkerFrac;
            if (b.mine && opps) {
              for (const o of opps.bodies()) {
                const f = hitBody(prevPt.x, prevPt.y, prevPt.z, p.x, p.y, p.z, o.c);
                if (f >= 0 && f < at) {
                  at = f;
                  who = o.i;
                }
              }
            } else if (!b.mine) {
              const f = hitBody(prevPt.x, prevPt.y, prevPt.z, p.x, p.y, p.z, myBody());
              if (f >= 0 && f < at) {
                at = f;
                who = -1;
              }
            }
            if (who > -2) {
              p.lerpVectors(prevPt, p, at);
              b.life = 0;
              splat(p);
              if (who === -1) playerHit();
              else oppHit(who);
              continue;
            }
          }
          if (phys) {
            // Real shapes: check the little stretch the ball just flew for a bunker, net, or target.
            segDir.subVectors(p, prevPt);
            const len = segDir.length();
            const hitR = len > 1e-6 ? phys.cast(prevPt, segDir.divideScalar(len), len) : null;
            if (hitR) {
              p.copy(prevPt).addScaledVector(segDir, hitR.dist);
              b.life = 0;
              const t = hitR.target >= 0 ? targetMeshes[hitR.target] : null;
              if (t) knock(t, p);
              else splat(p);
              continue;
            }
            if (p.y <= 0) {
              b.life = 0;
              splat(p);
            }
            continue;
          }
          const fx = p.x + FIELD_LENGTH / 2;
          const fy = p.z + FIELD_WIDTH / 2;
          if (p.y <= 0) {
            b.life = 0;
            splat(p);
          } else if (fx < -30 || fx > FIELD_LENGTH + 30 || fy < -30 || fy > FIELD_WIDTH + 30) b.life = 0;
          for (const t of targetMeshes) {
            if (Math.abs(p.y - P.targetH) < TARGET_R && Math.hypot(fx - t.x, fy - t.y) < TARGET_R + 0.14) {
              b.life = 0;
              knock(t, p);
            }
          }
          if (b.life > 0 && inBunker(fx, fy, p.y, shapes)) {
            b.life = 0;
            splat(p);
          }
        }
        if (b.life <= 0) b.m.visible = false;
        else {
          // Point the tail back along the flight.
          back.copy(b.v).normalize().negate();
          b.tail.quaternion.setFromUnitVectors(UP, back);
          if (b.tail.scale.x < 1) b.tail.scale.setScalar(Math.min(1, b.tail.scale.x + dt * 6));
        }
      }
      return any;
    };
    const showBodies = () => {
      if (sandbox && P.on && !avatar && !bodies) {
        bodies = { stand: makePlayBody(h, 'stand'), crouch: makePlayBody(h, 'crouch'), prone: makePlayBody(h, 'prone') };
        for (const b of Object.values(bodies)) world.scene.add(b.group);
      }
      if (bodies) for (const [k, b] of Object.entries(bodies)) b.group.visible = !avatar && P.on && P.view === 'behind' && P.pose === k;
      if (avatar) avatar.group.visible = P.on && P.view === 'behind';
      if (viewMarker) viewMarker.group.visible = P.on && P.view === 'eyes';
      fan.visible = P.on && P.lanes;
    };
    const syncPhys = () => {
      if (!phys) return;
      phys.place(P.x - FIELD_LENGTH / 2, P.y - FIELD_WIDTH / 2);
      const q = phys.position();
      P.x = q.x + FIELD_LENGTH / 2;
      P.y = q.z + FIELD_WIDTH / 2;
      P.camSnap = true;
    };
    const physTargets = () => phys?.setTargets(targetMeshes.map((t) => ({ x: t.x - FIELD_LENGTH / 2, z: t.y - FIELD_WIDTH / 2, y: P.targetH })), TARGET_R);
    playApi.current = {
      attachCam: (mod) => {
        if (smoothCam) return;
        smoothCam = mod.makeSmoothCam(camera);
        P.camSnap = true;
      },
      attach: (mod) => {
        if (phys) return;
        const boxes = sbType
          ? [0, 1].map((side) => ({ x: (side ? FIELD_LENGTH - sbType.width / 2 : sbType.width / 2) - FIELD_LENGTH / 2, z: 0, hx: sbType.width / 2, hy: sbType.height / 2, hz: sbType.length / 2 }))
          : [];
        phys = mod.makePhysics(world.pickables as THREE.Mesh[], boxes, { x: state.current.pos.x, z: state.current.pos.z }, P.pose);
        physTargets();
      },
      startOpps: (mod, count) => {
        if (!avatarKit) return false;
        P.drill = null;
        standTargets([]);
        clearSplats();
        playApi.current.toStart();
        opps ??= mod.makeOpponents({
          scene: world.scene,
          kit: avatarKit,
          heightFt: h,
          shapes,
          solids: playSolids,
          fire: (from, dir, who) => {
            launch(from, dir.clone().multiplyScalar(BALL_SPEED), false);
            lastShots[who] = { x: from.x, z: from.z, at: performance.now() };
          },
          boxDepth: sbDepth,
          player: () => ({ x: peek.x, y: peek.y, chest: P.pose === 'prone' ? 0.6 : P.pose === 'crouch' ? 3 : h * 0.72, speed: speedOf(P.mv) }),
        });
        const n = opps.start(count, P.x);
        setPaint(fullPaint());
        lastShots.length = 0;
        round.on = true;
        round.over = false;
        round.t0 = performance.now();
        round.shown = '';
        setOppLive.current((o) => ({ ...o, phase: 'playing', count, left: n, note: '' }));
        dirtyRef.current = true;
        return true;
      },
      stopOpps: () => {
        opps?.clear();
        round.on = false;
        round.over = false;
        setPaint(null);
        dirtyRef.current = true;
      },
      attachAvatar: (kit) => {
        avatarKit = kit;
        if (avatar || !sandbox) return;
        avatar = kit.make(h, TEAM_BLUE);
        world.scene.add(avatar.group);
        showBodies();
        dirtyRef.current = true;
      },
      sync: syncPhys,
      setPose: (p) => {
        phys?.setPose(p);
        syncPhys();
      },
      enter: () => {
        const s = state.current;
        P.on = true;
        P.mv = newMove();
        P.x = Math.max(1, Math.min(FIELD_LENGTH - 1, s.pos.x + FIELD_LENGTH / 2));
        P.y = Math.max(1, Math.min(FIELD_WIDTH - 1, s.pos.z + FIELD_WIDTH / 2));
        [P.x, P.y] = pushOut(P.x, P.y, 0, playSolids, 1.2);
        syncPhys();
        P.lanesDirty = true;
        s.pitch = -0.12;
        showBodies();
        dirtyRef.current = true;
      },
      exit: () => {
        const s = state.current;
        P.on = false;
        P.drill = null;
        opps?.clear();
        round.on = false;
        setPaint(null);
        P.pose = 'stand';
        P.lean = 0;
        P.leanNow = 0;
        clearSplats();
        s.pos.set(P.x - FIELD_LENGTH / 2, 0, P.y - FIELD_WIDTH / 2);
        playApi.current.showRoute(null);
        clearTargets();
        P.targets = [];
        P.placing = false;
        P.firing = false;
        for (const b of balls) {
          b.life = 0;
          b.m.visible = false;
        }
        showBodies();
        dirtyRef.current = true;
      },
      toStart: () => {
        const sb = startBox(P.x, sbDepth);
        P.x = sb.x;
        P.y = sb.y;
        P.mv = newMove();
        syncPhys();
        state.current.yaw = sb.yaw;
        state.current.pitch = -0.12;
        P.lanesDirty = true;
        dirtyRef.current = true;
      },
      showRoute: (r) => {
        if (routeLine) {
          world.scene.remove(routeLine);
          routeLine.geometry.dispose();
          routeLine = null;
        }
        routePts = r && r.length >= 4 ? r : null;
        if (routePts) {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i < routePts.length; i += 2) pts.push(new THREE.Vector3(routePts[i] - FIELD_LENGTH / 2, 0.2, routePts[i + 1] - FIELD_WIDTH / 2));
          routeLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), routeMat);
          routeLine.renderOrder = 3;
          world.scene.add(routeLine);
        }
        dirtyRef.current = true;
      },
      setTargets: (list) => standTargets(list),
      refresh: () => {
        showBodies();
        dirtyRef.current = true;
      },
    };
    fireRef.current = fire;
    // Placing targets: a tap on the field adds one (up to 3); a tap on one takes it away.
    placeTap.current = (cx, cy) => {
      if (!P.placing) return;
      const r = el.getBoundingClientRect();
      const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      aimCaster.setFromCamera(v, camera);
      if (!aimCaster.ray.intersectPlane(groundY0, aimAt)) return;
      const fx = Math.round((aimAt.x + FIELD_LENGTH / 2) * 10) / 10;
      const fy = Math.round((aimAt.z + FIELD_WIDTH / 2) * 10) / 10;
      if (fx < 1 || fx > FIELD_LENGTH - 1 || fy < 1 || fy > FIELD_WIDTH - 1) return;
      const near = P.targets.findIndex((t) => Math.hypot(t.x - fx, t.y - fy) < 4);
      let list: Target[];
      if (near >= 0) list = P.targets.filter((_, i) => i !== near);
      else if (P.targets.length >= MAX_TARGETS) return;
      else {
        const [ox, oy] = pushOut(fx, fy, 0, solids, TARGET_R);
        list = [...P.targets, { x: Math.round(ox * 10) / 10, y: Math.round(oy * 10) / 10 }];
      }
      standTargets(list);
      setTargetsLive.current(list);
    };
    finishTick.current = () => {
      const d = P.drill;
      if (!d || d.phase !== 'running') return;
      const secs = (performance.now() - d.t0) / 1000;
      d.phase = 'done';
      if (d.kind === 'breakout') d.route.push(Math.round(P.x * 10) / 10, Math.round(P.y * 10) / 10);
      const i = d.kind === 'breakout' ? bunkerAt(P.x, P.y, shapes) : -1;
      finishRef.current(secs, { shots: d.shots, hits: d.hits, to: i >= 0 ? bunkerLabel(solidBunkers[i], library) : 'a spot', route: d.route });
      if (clockRef.current) clockRef.current.textContent = secs.toFixed(2) + ' s';
    };

    const resize = () => {
      dirtyRef.current = true;
      const w = host.clientWidth;
      const h = host.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      aspectRef.current = camera.aspect;
      camera.updateProjectionMatrix();
      measureBand();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // Look around by dragging anywhere on the view.
    const drags = new Map<number, { x: number; y: number; t?: number }>();
    const el = renderer.domElement;
    // Grab the player figure: drag to move, hold to change pose.
    const gray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const gPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const gPt = new THREE.Vector3();
    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      gray.setFromCamera(ndc, camera);
    };
    const capture = (id: number) => {
      try {
        el.setPointerCapture(id);
      } catch {
        /* pointer already gone */
      }
    };
    let tapAt: null | { id: number; x: number; y: number } = null;
    // Lining up the field photo: one finger slides it, two fingers zoom and turn it (bunkers can't be touched).
    let photoLive: Partial<Backdrop> | null = null;
    let photoDrag: null | { id: number; sx: number; sz: number; bd: Backdrop } = null;
    let photoPinch: null | { bd: Backdrop; d0: number; a0: number } = null;
    const pairOf = () => {
      const [a, b] = [...drags.values()];
      return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    const showPhoto = (bd: Backdrop) => photoFn.current(bd, editRef.current?.photo?.img ?? null);
    let bunkerGrab: null | { id: number; bid: string; m: THREE.Object3D; offX: number; offZ: number; x: number; y: number; moved: boolean } = null;
    let targetGrab: null | { id: number; index: number; moved: boolean } = null;
    let oppGrab: null | { id: number; oid: string; offX: number; offY: number; x: number; y: number; moved: boolean; at: [number, number] | null } = null;
    let grab: null | { id: number; x: number; y: number; moved: boolean; timer: number } = null;
    // The shot simulator's two ends: drag the shooter along the ground, or the target along the ground or onto a bunker.
    let simGrab: null | { id: number; end: 'start' | 'target'; offX: number; offY: number; x: number; y: number; next: ShotSim | null } = null;
    let simFrame = 0;
    const grabSim = (e: PointerEvent) => {
      const s = simRef.current;
      if (!s || drags.size > 0) return false;
      let near = OPP_TOUCH_PX;
      let end: 'start' | 'target' | null = null;
      for (const [k, x, y, h] of [['start', s.x, s.y, 0], ['start', s.x, s.y, s.height], ['target', s.tx, s.ty, 0], ['target', s.tx, s.ty, s.th]] as const) {
        const p = projRef.current(x, y, h);
        const d = p ? Math.hypot(p[0] - e.clientX, p[1] - e.clientY) : Infinity;
        if (d < near) [near, end] = [d, k];
      }
      if (!end) return false;
      aim(e);
      const on = gray.ray.intersectPlane(gPlane, gPt);
      const [x, y] = end === 'start' ? [s.x, s.y] : [s.tx, s.ty];
      simGrab = { id: e.pointerId, end, offX: on ? x - gPt.x - FIELD_LENGTH / 2 : 0, offY: on ? y - gPt.z - FIELD_WIDTH / 2 : 0, x: e.clientX, y: e.clientY, next: null };
      capture(e.pointerId);
      return true;
    };
    const dragSim = (e: PointerEvent) => {
      const g = simGrab!, s = g.next ?? simRef.current;
      if (!s || (!g.next && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8)) return;
      aim(e);
      const r1 = (v: number) => Math.round(v * 10) / 10;
      const inX = (v: number) => r1(Math.max(1, Math.min(FIELD_LENGTH - 1, v))), inY = (v: number) => r1(Math.max(1, Math.min(FIELD_WIDTH - 1, v)));
      const hit = g.end === 'target' ? gray.intersectObjects(world.pickables, false)[0] : undefined;
      if (hit) g.next = { ...s, tx: inX(hit.point.x + FIELD_LENGTH / 2), ty: inY(hit.point.z + FIELD_WIDTH / 2), th: Math.max(0.25, r1(hit.point.y)) };
      else if (gray.ray.intersectPlane(gPlane, gPt)) {
        const x = inX(gPt.x + FIELD_LENGTH / 2 + g.offX), y = inY(gPt.z + FIELD_WIDTH / 2 + g.offY);
        g.next = g.end === 'start' ? { ...s, x, y } : { ...s, tx: x, ty: y };
      }
      // At most one new set of shots per drawn frame, however fast the finger reports.
      simFrame ||= requestAnimationFrame(() => {
        simFrame = 0;
        if (simGrab?.next) setSim(layout.id, simGrab.next, false);
      });
    };
    // Hold a mark's point, then drag it to a new spot (on a bunker or the ground).
    let pointGrab: null | { id: number; x: number; y: number; markId: string; index: number; active: boolean; timer: number; last?: Mark } = null;
    const dragPointTo = (e: PointerEvent, final: boolean) => {
      if (!pointGrab) return;
      const m = marksRef.current.find((x) => x.id === pointGrab!.markId);
      if (!m) return;
      aim(e);
      const hit = gray.intersectObjects(world.pickables, false)[0];
      let p: THREE.Vector3 | null = hit ? hit.point : null;
      if (!p && gray.ray.intersectPlane(gPlane, gPt)) p = gPt;
      if (!p) return;
      const i = pointGrab.index;
      const points = m.points.slice();
      points[i * 2] = Math.round((p.x + FIELD_LENGTH / 2) * 10) / 10;
      points[i * 2 + 1] = Math.round((p.z + FIELD_WIDTH / 2) * 10) / 10;
      const n = points.length / 2;
      const heights = m.layer === 'breakout' ? undefined : (m.heights && m.heights.length === n ? m.heights.slice() : Array(n).fill(GUN_HEIGHT));
      if (heights && !m.hand?.includes(i)) heights[i] = i === 0 ? GUN_HEIGHT : Math.max(0.3, Math.round(p.y * 10) / 10);
      const next: Mark = { ...m, points, ...(heights ? { heights } : {}) };
      pointGrab.last = next;
      updateRef.current?.(next, final);
    };
    const holdStep = () => {
      if (!grab || grab.moved) return;
      holdPose.current();
      grab.timer = window.setTimeout(holdStep, 900);
    };
    const down = (e: PointerEvent) => {
      tapAt = { id: e.pointerId, x: e.clientX, y: e.clientY };
      const ph = editRef.current?.photo;
      if (ph?.adjust && !play.current.on) {
        drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
        capture(e.pointerId);
        const bd = { ...ph.bd, ...photoLive };
        if (drags.size === 1) {
          aim(e);
          photoDrag = gray.ray.intersectPlane(gPlane, gPt) ? { id: e.pointerId, sx: gPt.x, sz: gPt.z, bd } : null;
        } else if (drags.size === 2) {
          photoDrag = null;
          const { d, a } = pairOf();
          photoPinch = { bd, d0: Math.max(10, d), a0: a };
        }
        tapAt = null;
        return;
      }
      if (grabSim(e)) {
        tapAt = null;
        return;
      }
      // The field: touch a bunker to pick it, and drag it straight away (set bunkers stay put).
      const ed = editRef.current;
      // In Play, only from behind the player (through your own eyes it would be weird, Goldy).
      if ((ed || grabRef.current) && !(play.current.on && play.current.view === 'eyes') && drags.size === 0 && !bunkerGrab) {
        aim(e);
        const bh = gray.intersectObjects(world.pickables, false)[0];
        const bid = bh?.object.userData.bunkerId as string | undefined;
        const b = bid ? bunkersRef.current.find((x) => x.id === bid) : undefined;
        // Walking: set bunkers are just part of the view (look around as usual).
        if (bh && bid && (ed || (b && !b.set))) {
          ed?.onSelect(bid);
          oppFn.current.pick(null);
          if (b && !b.set && gray.ray.intersectPlane(gPlane, gPt)) {
            const m = bh.object;
            bunkerGrab = { id: e.pointerId, bid, m, offX: m.position.x - gPt.x, offZ: m.position.z - gPt.z, x: e.clientX, y: e.clientY, moved: false };
          }
          capture(e.pointerId);
          tapAt = null;
          return;
        }
      }
      // Touch an opp to pick it, and drag it to move it (Goldy, Dec 20: "drag, move, and rotate the opps while in 3d").
      const ol = oppRef.current;
      if (ol.length && drags.size === 0 && !(play.current.on && play.current.view === 'eyes')) {
        aim(e);
        if (gray.ray.intersectPlane(gPlane, gPt)) {
          const fx = gPt.x + FIELD_LENGTH / 2;
          const fy = gPt.z + FIELD_WIDTH / 2;
          let best: (typeof ol)[number] | null = null;
          let near = OPP_TOUCH_FT;
          for (const o of ol) {
            // Close on the field, or close on screen (from bird's-eye an opp is only a few pixels wide).
            const sp = projRef.current(o.x, o.y, 0);
            const d = Math.min(Math.hypot(o.x - fx, o.y - fy), sp ? (Math.hypot(sp[0] - e.clientX, sp[1] - e.clientY) / OPP_TOUCH_PX) * OPP_TOUCH_FT : Infinity);
            if (d < near) [near, best] = [d, o];
          }
          if (best) {
            oppGrab = { id: e.pointerId, oid: best.id, offX: best.x - fx, offY: best.y - fy, x: e.clientX, y: e.clientY, moved: false, at: null };
            oppFn.current.pick(best.id);
            editRef.current?.onSelect(null);
            capture(e.pointerId);
            tapAt = null;
            return;
          }
        }
      }
      // Grab a target by hand and drag it (any time the shooting clock isn't running).
      const PD = play.current;
      if (PD.on && targetMeshes.length && drags.size === 0 && !(PD.drill && PD.drill.phase === 'running')) {
        aim(e);
        const th = gray.intersectObjects(targetMeshes.map((t) => kit.faceOf(t.m)), false)[0];
        if (th) {
          let o: THREE.Object3D | null = th.object;
          while (o && !targetMeshes.some((t) => t.m === o)) o = o.parent;
          const index = targetMeshes.findIndex((t) => t.m === o);
          if (index >= 0) {
            targetGrab = { id: e.pointerId, index, moved: false };
            capture(e.pointerId);
            return;
          }
        }
      }
      if (!pointGrab && drags.size === 0 && updateRef.current) {
        aim(e);
        const h = gray.intersectObjects(world.handles(), false)[0];
        if (h) {
          const { markId, index } = h.object.userData.handle as { markId: string; index: number };
          const pg = { id: e.pointerId, x: e.clientX, y: e.clientY, markId, index, active: false, timer: 0 };
          const mk = marksRef.current.find((x) => x.id === markId);
          // The picked line's points drag right away; others need a hold; a locked one doesn't move (Goldy, Dec 20).
          if (mk?.locked) pg.timer = 0;
          else if (pickMarkRef.current.picked === markId) pg.active = true;
          else
            pg.timer = window.setTimeout(() => {
              pg.active = true;
              setBusyRef.current('Drag the point · let go to drop it');
            }, 450);
          pointGrab = pg;
          drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
          capture(e.pointerId);
          return;
        }
      }
      const fig = figureRef.current;
      if (fig && !grab && drags.size === 0) {
        aim(e);
        if (gray.intersectObject(fig, true).length) {
          grab = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, timer: window.setTimeout(holdStep, 550) };
          capture(e.pointerId);
          return;
        }
      }
      drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
      capture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const ph = editRef.current?.photo;
      if (ph?.adjust && drags.has(e.pointerId)) {
        drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (photoPinch && drags.size === 2) {
          const { d, a } = pairOf();
          const b0 = photoPinch.bd;
          photoLive = { ftPerPx: b0.ftPerPx * (d / photoPinch.d0), rot: normRot(b0.rot + ((a - photoPinch.a0) * 180) / Math.PI) };
        } else if (photoDrag && photoDrag.id === e.pointerId) {
          aim(e);
          if (gray.ray.intersectPlane(gPlane, gPt)) photoLive = { x: photoDrag.bd.x + gPt.x - photoDrag.sx, y: photoDrag.bd.y + gPt.z - photoDrag.sz };
        }
        if (photoLive) showPhoto({ ...ph.bd, ...photoLive });
        return;
      }
      if (bunkerGrab && bunkerGrab.id === e.pointerId) {
        const g = bunkerGrab;
        if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
        g.moved = true;
        aim(e);
        if (gray.ray.intersectPlane(gPlane, gPt)) {
          // Off to the side of the field is fine (a spot to park bunkers while building).
          g.m.position.x = Math.max(-FIELD_LENGTH / 2 - 40, Math.min(FIELD_LENGTH / 2 + 40, gPt.x + g.offX));
          g.m.position.z = Math.max(-FIELD_WIDTH / 2 - 40, Math.min(FIELD_WIDTH / 2 + 40, gPt.z + g.offZ));
          // Snap dots only while building (Make), never in Walk or Play (Goldy).
          const ed = editRef.current;
          if (ed) {
            let x = g.m.position.x + FIELD_LENGTH / 2;
            let y = g.m.position.z + FIELD_WIDTH / 2;
            const b = bunkersRef.current.find((k) => k.id === g.bid);
            // The magnet pulls while dragging, not only on letting go (Goldy, Dec 20: "I didn't feel the magnetic pull").
            if (ed.snap && b && x >= 0 && x <= FIELD_LENGTH && y >= 0 && y <= FIELD_WIDTH) {
              [x, y] = magnetSnap(x, y, typeById(library, b.typeId), b.orientation, b.rot, b.flip, SNAP_FT, false);
              g.m.position.x = x - FIELD_LENGTH / 2;
              g.m.position.z = y - FIELD_WIDTH / 2;
            }
            glowFn.current(g.bid, { x, y });
            dragSpot.current = { id: g.bid, x, y };
            // The green lined-up glow follows the drag too.
            if (b) linedFn.current(bunkersRef.current.map((k) => (k.id === b.id ? { ...k, x, y } : k)));
          }
          dirtyRef.current = true;
          shadowDirtyRef.current = true;
        }
        return;
      }
      if (simGrab && simGrab.id === e.pointerId) return dragSim(e);
      if (oppGrab && oppGrab.id === e.pointerId) {
        const g = oppGrab;
        if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 8) return;
        g.moved = true;
        aim(e);
        if (gray.ray.intersectPlane(gPlane, gPt)) {
          const x = Math.max(1, Math.min(FIELD_LENGTH - 1, gPt.x + FIELD_LENGTH / 2 + g.offX));
          const y = Math.max(1, Math.min(FIELD_WIDTH - 1, gPt.z + FIELD_WIDTH / 2 + g.offY));
          g.at = [x, y];
          oppFn.current.move(g.oid, x, y, false);
        }
        return;
      }
      if (targetGrab && targetGrab.id === e.pointerId) {
        const tp = tapAt;
        if (!targetGrab.moved && tp && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) return;
        targetGrab.moved = true;
        aim(e);
        if (gray.ray.intersectPlane(gPlane, gPt)) {
          const t = targetMeshes[targetGrab.index];
          const fx = Math.max(1, Math.min(FIELD_LENGTH - 1, gPt.x + FIELD_LENGTH / 2));
          const fy = Math.max(1, Math.min(FIELD_WIDTH - 1, gPt.z + FIELD_WIDTH / 2));
          // Keep it out of the bunkers.
          [t.x, t.y] = pushOut(fx, fy, 0, solids, TARGET_R);
          t.m.position.set(t.x - FIELD_LENGTH / 2, 0, t.y - FIELD_WIDTH / 2);
          dirtyRef.current = true;
        }
        return;
      }
      if (pointGrab && pointGrab.id === e.pointerId) {
        if (pointGrab.active) {
          dragPointTo(e, false);
          return;
        }
        // Moved before the hold finished: it's a normal look-around drag.
        if (Math.hypot(e.clientX - pointGrab.x, e.clientY - pointGrab.y) > 10) {
          clearTimeout(pointGrab.timer);
          pointGrab = null;
        }
      }
      if (grab && grab.id === e.pointerId) {
        if (!grab.moved && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 10) {
          grab.moved = true;
          clearTimeout(grab.timer);
        }
        const fig = figureRef.current;
        if (grab.moved && fig) {
          aim(e);
          if (gray.ray.intersectPlane(gPlane, gPt)) {
            fig.position.x = Math.max(-FIELD_LENGTH / 2, Math.min(FIELD_LENGTH / 2, gPt.x));
            fig.position.z = Math.max(-FIELD_WIDTH / 2, Math.min(FIELD_WIDTH / 2, gPt.z));
          }
        }
        return;
      }
      const p = drags.get(e.pointerId);
      if (!p) return;
      const s = state.current;
      if (drags.size === 2) {
        // Pinch to zoom, like binoculars: up to 10x.
        const [a, b] = [...drags.entries()];
        const other = a[0] === e.pointerId ? b[1] : a[1];
        const before = Math.hypot(p.x - other.x, p.y - other.y);
        const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 10 && after > 10) {
          s.zoomRaw += Math.log(after / before);
          s.zoomGoal = rubber(s.zoomRaw);
        }
        drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
        return;
      }
      if (play.current.on) {
        // Play: slow drags turn finely, quick swipes turn further (sandbox/move.ts aimTurn).
        const ms = Math.max(4, e.timeStamp - (p.t ?? e.timeStamp - 16));
        s.yaw -= aimTurn(e.clientX - p.x, ((e.clientX - p.x) / ms) * 1000) / s.zoom;
        s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - aimTurn(e.clientY - p.y, ((e.clientY - p.y) / ms) * 1000) / s.zoom));
      } else if (s.birdsEye) {
        // Bird's-eye: one finger slides the field under it.
        const k = (2 * birdsEyeFit(el.clientWidth, el.clientHeight, bandRef.current).height * Math.tan((camera.fov * Math.PI) / 360)) / el.clientHeight;
        const by = birdsEyeYaw(camera.aspect);
        const dx = (e.clientX - p.x) * k;
        const dy = (e.clientY - p.y) * k;
        // Screen right = (cos, -sin), screen up = (-sin, -cos) on the ground; the field follows the finger.
        s.pos.x += -Math.cos(by) * dx - Math.sin(by) * dy;
        s.pos.z += Math.sin(by) * dx - Math.cos(by) * dy;
      } else {
        s.yaw -= ((e.clientX - p.x) * 0.005) / s.zoom;
        s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - ((e.clientY - p.y) * 0.005) / s.zoom));
      }
      drags.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    };
    const up = (e: PointerEvent) => {
      const ph = editRef.current?.photo;
      if (ph?.adjust && drags.has(e.pointerId)) {
        drags.delete(e.pointerId);
        photoDrag = null;
        photoPinch = null;
        if (drags.size === 0 && photoLive) {
          ph.onChange(photoLive);
          photoLive = null;
        }
        return;
      }
      if (bunkerGrab && bunkerGrab.id === e.pointerId) {
        const g = bunkerGrab;
        bunkerGrab = null;
        dragSpot.current = null;
        const ed = editRef.current ?? (grabRef.current ? { ...grabRef.current, snap: false } : undefined);
        const b = bunkersRef.current.find((x) => x.id === g.bid);
        if (g.moved && ed && b) {
          let x = g.m.position.x + FIELD_LENGTH / 2;
          let y = g.m.position.z + FIELD_WIDTH / 2;
          const onField = x >= 0 && x <= FIELD_LENGTH && y >= 0 && y <= FIELD_WIDTH;
          if (ed.snap && onField) [x, y] = magnetSnap(x, y, typeById(library, b.typeId), b.orientation, b.rot, b.flip, SNAP_FT, false);
          // Snap on: a snake beam that comes close to a neighbor slides over to touch it, as Build did (Goldy).
          if (ed.snap && onField) [x, y] = touchNeighbor(b, x, y, { bunkers: bunkersRef.current }, library);
          ed.onChange(b.id, { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 }, true);
        }
        return;
      }
      if (simGrab && simGrab.id === e.pointerId) {
        const g = simGrab;
        simGrab = null;
        if (g.next) setSim(layout.id, g.next);
        return;
      }
      if (oppGrab && oppGrab.id === e.pointerId) {
        const g = oppGrab;
        oppGrab = null;
        if (g.moved && g.at) oppFn.current.move(g.oid, g.at[0], g.at[1], true);
        return;
      }
      if (targetGrab && targetGrab.id === e.pointerId) {
        const g = targetGrab;
        targetGrab = null;
        tapAt = null;
        if (g.moved) {
          const list = targetMeshes.map((t) => ({ x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10 }));
          play.current.targets = list;
          setTargetsLive.current(list);
          physTargets();
          shadowDirtyRef.current = true;
        } else if (play.current.placing) placeTap.current(e.clientX, e.clientY);
        return;
      }
      const tp = tapAt;
      tapAt = null;
      if (tp && tp.id === e.pointerId && editRef.current && !play.current.on && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) editRef.current.onSelect(null);
      if (tp && tp.id === e.pointerId && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) oppFn.current.pick(null);
      if (tp && tp.id === e.pointerId && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10 && play.current.placing) placeTap.current(e.clientX, e.clientY);
      if (pointGrab && pointGrab.id === e.pointerId) {
        clearTimeout(pointGrab.timer);
        if (pointGrab.active && pointGrab.last) {
          updateRef.current?.(pointGrab.last, true);
          setBusyRef.current('');
        } else if (Math.hypot(e.clientX - pointGrab.x, e.clientY - pointGrab.y) < 10) {
          // A tap on a line's point picks that line.
          setBusyRef.current('');
          pickMarkRef.current.pick?.(pointGrab.markId);
        }
        pointGrab = null;
        drags.delete(e.pointerId);
        return;
      }
      if (drags.size === 2 && drags.has(e.pointerId)) {
        // Let go of a pinch past the limits: spring back softly.
        const s = state.current;
        s.zoomRaw = Math.max(0, Math.min(Math.log(MAX_ZOOM), s.zoomRaw));
        s.zoomGoal = s.zoomRaw;
      }
      if (grab && grab.id === e.pointerId) {
        clearTimeout(grab.timer);
        grab = null;
        return;
      }
      drags.delete(e.pointerId);
    };
    if (editRef.current) {
      const groundAt = (nx: number, ny: number): [number, number] | null => {
        ndc.set(nx, ny);
        gray.setFromCamera(ndc, camera);
        return gray.ray.intersectPlane(gPlane, gPt) ? [gPt.x + FIELD_LENGTH / 2, gPt.z + FIELD_WIDTH / 2] : null;
      };
      editRef.current.api.current = {
        center: () => {
          const s = state.current;
          // Walking and looking at the sky: 20 ft in front of you instead.
          const c = groundAt(0, 0) ?? [s.pos.x + FIELD_LENGTH / 2 - Math.sin(s.yaw) * 20, s.pos.z + FIELD_WIDTH / 2 - Math.cos(s.yaw) * 20];
          return [Math.max(2, Math.min(FIELD_LENGTH - 2, c[0])), Math.max(2, Math.min(FIELD_WIDTH - 2, c[1]))];
        },
        toField: (cx, cy) => {
          const r = el.getBoundingClientRect();
          if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
          return groundAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
        },
      };
    }
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    // Keys typed into a box (a bunker name, a note) don't move you.
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
    const keyDown = (e: KeyboardEvent) => {
      if (!typing(e)) state.current.keys.add(e.key.toLowerCase());
    };
    const keyUp = (e: KeyboardEvent) => state.current.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);

    let raf = 0;
    let last = performance.now();
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    let lastZoomShown = 1;
    let lastDraw = 0;
    const openedAt = performance.now();
    let lastCam: number[] = [];
    // A touch redraws the view; shadows are only redrawn when something on the field changed.
    let touched = true;
    const poke = () => {
      touched = true;
    };
    // Shadows don't depend on where you look, so they're kept between frames.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    let lastFig = '';
    let lastSeenKey = '';
    // E and C: the unrounded height while held, so slow climbs near the ground still move (like the height stick).
    let keyEye = -1;
    window.addEventListener('pointerdown', poke, true);
    window.addEventListener('pointermove', poke, true);
    window.addEventListener('pointerup', poke, true);
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = state.current;
      if (world.tick(dt)) {
        dirtyRef.current = true;
        shadowDirtyRef.current = true;
      }
      settlePushed(now);
      let mx = s.move.x;
      let my = s.move.y;
      const k = s.keys;
      if (k.has('w') || k.has('arrowup')) my += 1;
      if (k.has('s') || k.has('arrowdown')) my -= 1;
      if (k.has('a') || k.has('arrowleft')) mx -= 1;
      if (k.has('d') || k.has('arrowright')) mx += 1;
      const P = play.current;
      // Hold E to rise and C to sink while walking the layout (Play keeps its own poses).
      const kc = P.on ? 0 : keyClimb(k);
      if (kc) {
        if (keyEye < 0) keyEye = s.eyeTarget;
        keyEye = climb(keyEye, kc, dt, MIN_EYE, MAX_EYE);
        changeEyeLive.current(keyEye);
      } else keyEye = -1;
      if (P.on) {
        // ---- Play: steer the player; the camera follows. ----
        const push = Math.min(1, Math.hypot(mx, my)) * (k.has('shift') ? 1 : k.size && !s.move.x && !s.move.y ? 0.85 : 1);
        const d = P.drill;
        const sprintNow = P.pose === 'stand' && push >= SPRINT_PUSH;
        if (sprintNow !== P.sprintShown) {
          P.sprintShown = sprintNow;
          setSprintingLive.current(sprintNow);
        }
        let speed = 0;
        // Where the stick wants to go, then ease the real velocity toward it: quick to start, quicker to stop.
        let wantX = 0;
        let wantZ = 0;
        if (push > 0 && !(d && d.kind === 'breakout' && d.phase === 'done')) {
          speed = stickSpeed(push, P.pose, P.firing);
          const fx = -Math.sin(s.yaw);
          const fz = -Math.cos(s.yaw);
          const rx = Math.cos(s.yaw);
          const rz = -Math.sin(s.yaw);
          const n = Math.max(1e-6, Math.hypot(mx, my));
          wantX = ((fx * my + rx * mx) / n) * speed;
          wantZ = ((fz * my + rz * mx) / n) * speed;
        }
        // Momentum, slides, and dives (sandbox/move.ts). The stick only steers a slide or dive a little.
        const ended = stepMove(P.mv, wantX, wantZ, P.mv.act === 'move' ? 0 : Math.max(-1, Math.min(1, mx)), dt);
        if (ended) poseFromMove.current(ended);
        const mvNow = P.mv;
        if (speedOf(mvNow) > 0.02 && dt > 0) {
          if (phys) {
            if (grabRef.current && push > 0) carryStuck(mvNow.vx * dt, mvNow.vz * dt);
            const mv = phys.move(mvNow.vx * dt, mvNow.vz * dt);
            P.x += mv.x;
            P.y += mv.z;
            if (grabRef.current && push > 0) pushBunker(mvNow.vx * dt - mv.x, mvNow.vz * dt - mv.z);
            // Bumping a bunker takes the speed out in that direction (no sticky push).
            mvNow.vx = mv.x / dt;
            mvNow.vz = mv.z / dt;
          } else {
            let [nx, ny] = pushOut(P.x + mvNow.vx * dt, P.y + mvNow.vz * dt, 0, playSolids, 1.2);
            nx = Math.max(0.8, Math.min(FIELD_LENGTH - 0.8, nx));
            ny = Math.max(0.8, Math.min(FIELD_WIDTH - 0.8, ny));
            mvNow.vx = (nx - P.x) / dt;
            mvNow.vz = (ny - P.y) / dt;
            P.x = nx;
            P.y = ny;
          }
          P.lanesDirty = true;
          // Remember your top speed of the last moment (going the way the stick pushes), for a slide or dive just after.
          const sp = speedOf(mvNow);
          if (mvNow.act === 'move' && sp > 6 && (push === 0 || wantX * mvNow.vx + wantZ * mvNow.vz > 0) && (now - P.fastAt > FAST_WINDOW || sp >= Math.hypot(P.fastVx, P.fastVz))) {
            P.fastVx = mvNow.vx;
            P.fastVz = mvNow.vz;
            P.fastAt = now;
          }
        } else {
          mvNow.vx = mvNow.vz = 0;
        }
        if (phys && P.pose === 'prone') phys.face(s.yaw);
        if (push > 0) {
          if (d && d.kind === 'breakout' && d.phase === 'ready' && Math.hypot(P.x - d.sx, P.y - d.sy) > 1) {
            d.phase = 'running';
            d.t0 = now;
            d.route = [Math.round(d.sx * 10) / 10, Math.round(d.sy * 10) / 10];
            d.lastSample = now;
            setDrillLive.current('running');
          }
        }
        if (d && d.phase === 'running') {
          if (d.kind === 'breakout' && now - d.lastSample > 200) {
            d.lastSample = now;
            d.route.push(Math.round(P.x * 10) / 10, Math.round(P.y * 10) / 10);
          }
          const txt = ((now - d.t0) / 1000).toFixed(1) + ' s';
          if (txt !== d.shown && clockRef.current) {
            d.shown = txt;
            clockRef.current.textContent = txt;
          }
          // Tucked in: crouched at a bunker, away from the start box. That stops the clock.
          if (d.kind === 'breakout' && P.pose !== 'stand' && Math.hypot(P.x - d.sx, P.y - d.sy) > 10 && bunkerAt(P.x, P.y, shapes) >= 0) finishTick.current();
        }
        // Out of paint in the hopper, Shoot pours in the next pod. Loading, you're tucked in and can't shoot.
        if (P.paint) {
          if ((P.firing && P.paint.hopper === 0) || (phone && !P.firing && !snap && now - P.lastShot > 600 && loadsItself(P.paint, tucked()))) loadPod.current();
          if (P.paint.loading) {
            stepLoad(P.paint, dt);
            if (!P.paint.loading) showPaint.current(P.paint);
            dirtyRef.current = true;
          }
        }
        const loaded = !P.paint || canShoot(P.paint);
        // Shoot: one ball per tap, FIRE_RATE a second while held. Balls draw only while they fly.
        // Behind a bunker, holding Shoot leans you out first, and letting go tucks you back in (sandbox/snap.ts).
        if (P.firing && loaded && !pressed && !snap && !P.lean && P.pose !== 'prone' && P.mv.act === 'move' && speedOf(P.mv) < SNAP_SPEED) {
          const found = seekSnap();
          if (found) {
            snap = { ...found, at: now, until: now + 1000, owed: true };
            if (found.lean) snapSide = found.lean > 0 ? 1 : -1;
            if (found.stand) poseFromMove.current('stand');
          }
        }
        pressed = P.firing && loaded;
        // Out far enough? Not on the frame it starts, since the eyes only learn where they're headed at the end of it.
        const out = !snap || (now > snap.at && Math.abs(P.leanNow * LEAN_FT - snap.lean) < 0.25 && Math.abs(s.eye - s.eyeTarget) < 0.3);
        if ((P.firing || snap?.owed) && loaded && out && now - P.lastShot > 1000 / FIRE_RATE) {
          P.lastShot = now;
          fireRef.current();
          if (P.paint) {
            P.paint.hopper--;
            showPaint.current(P.paint);
          }
          if (snap) snap = { ...snap, owed: false, until: now + SNAP_HOLD * 1000 };
        }
        // Back in once you're done or out of paint, or as soon as you lean, crouch, or run yourself.
        if (snap && ((now > snap.until && (snap.owed || !P.firing)) || !loaded || P.lean || (snap.stand && P.pose !== 'stand') || P.mv.act !== 'move' || speedOf(P.mv) > SNAP_SPEED)) {
          if (snap.stand && P.pose === 'stand') poseFromMove.current('crouch');
          snap = null;
        }
        if (stepBalls(dt)) dirtyRef.current = true;
        if (opps && round.on) {
          if (!round.over && opps.update(dt)) dirtyRef.current = true;
          if (!round.over) {
            const txt = `${opps.left()} left · ${((now - round.t0) / 1000).toFixed(1)} s`;
            if (txt !== round.shown && oppClockRef.current) {
              round.shown = txt;
              oppClockRef.current.textContent = txt;
            }
            // Arrows around the crosshair for shooters off screen.
            const arrows = threatRef.current?.children;
            const halfView = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
            for (let i = 0; arrows && i < arrows.length; i++) {
              const shot = lastShots[i];
              const el = arrows[i] as HTMLElement;
              const a = shot ? bearing(state.current.yaw, shot.x - (peek.x - FIELD_LENGTH / 2), shot.z - (peek.y - FIELD_WIDTH / 2)) : 0;
              const k = shot ? arrowStrength(a, halfView, (now - shot.at) / 1000) : 0;
              const shown = k.toFixed(2);
              if (k > 0) el.style.transform = `rotate(${a.toFixed(3)}rad)`;
              if (el.style.opacity !== shown) el.style.opacity = shown;
            }
          }
        }
        // Hit targets spin once in a quarter second (so up to 4 counted hits a second), changing color as they turn.
        for (const t of targetMeshes)
          if (t.spin > 0) {
            t.spin = Math.max(0, t.spin - dt * Math.PI * 8);
            kit.tint(t.m, t.spins - t.spin / (Math.PI * 2));
            dirtyRef.current = true;
          }
        // Lanes: recast at most about 8 times a second while moving, and once more when you stop.
        if (P.lanes && (P.lanesDirty || !lanesReady) && (now - P.lanesAt > 120 || push === 0)) {
          P.lanesAt = now;
          castFan();
          dirtyRef.current = true;
        }
        const eyeH = eyeFor(settings.personHeight, P.pose === 'stand' ? 'standing' : P.pose);
        // Lean: ease toward the side, stopping short of a bunker. About 1.5 ft out at the eyes.
        // Tipping the iPhone leans you, unless you're running or lying down.
        if (phone) {
          const tip = P.pose === 'prone' || speedOf(P.mv) > SNAP_SPEED ? 0 : P.tipped;
          if (tip !== P.lean) {
            P.lean = tip;
            P.lanesDirty = true;
          }
        }
        const leanTo = snap ? snap.lean / LEAN_FT : P.lean;
        if (Math.abs(leanTo - P.leanNow) > 0.002) {
          P.leanNow += (leanTo - P.leanNow) * Math.min(1, dt * 12);
          if (Math.abs(leanTo - P.leanNow) <= 0.002) P.leanNow = leanTo;
          P.lanesDirty = true;
          dirtyRef.current = true;
        }
        const rx = Math.cos(s.yaw);
        const rz = -Math.sin(s.yaw);
        let leanFt = 0;
        if (P.leanNow) {
          const side = Math.sign(P.leanNow);
          leanFt = side * Math.max(0, Math.min(LEAN_FT * Math.abs(P.leanNow), leanRoom(side)));
        }
        peek.x = P.x + rx * leanFt;
        peek.y = P.y + rz * leanFt;
        P.speedNow = speedOf(P.mv);
        // Leaning left, you shoot left-handed: the player, marker, and camera shoulder swap sides (Goldy, Dec 22).
        const lefty = P.leanNow < 0;
        if (viewMarker) viewMarker.group.scale.x = lefty ? -1 : 1;
        const body = avatar ? null : bodies?.[P.pose];
        if (avatar && P.view === 'behind') {
          avatar.group.position.set(P.x - FIELD_LENGTH / 2, P.mv.act === 'dive' ? diveLift(P.mv.t) : 0, P.y - FIELD_WIDTH / 2);
          avatar.group.rotation.y = P.mv.act === 'slide' ? Math.atan2(-P.mv.vx, -P.mv.vz) : s.yaw;
          const lean = Math.asin(Math.max(-0.7, Math.min(0.7, leanFt / Math.max(1.5, eyeH - 3))));
          if (avatar.update(dt, { speed: P.speedNow, pose: P.pose, act: P.mv.act, actT: P.mv.t, pitch: s.pitch, lean, lefty })) dirtyRef.current = true;
        }
        if (body) {
          body.group.position.set(P.x - FIELD_LENGTH / 2, 0, P.y - FIELD_WIDTH / 2);
          body.group.rotation.y = s.yaw + Math.PI / 2;
          // Lean bends at the waist: the legs stay planted and the upper body tips sideways (positive = toward the right).
          // Mirrored for a left-hander, so the tip is always toward the marker's side.
          body.group.scale.z = lefty ? -1 : 1;
          body.upper.rotation.x = Math.asin(Math.min(0.7, Math.abs(leanFt) / Math.max(1.5, eyeH - body.waist)));
          // A little running bounce, and a forward lean that grows with speed.
          if (P.speedNow > 0.3) {
            P.stride += dt * (4 + P.speedNow * 0.45);
            body.group.position.y = P.pose === 'prone' ? 0 : Math.abs(Math.sin(P.stride * Math.PI)) * Math.min(0.25, P.speedNow * 0.015);
          } else body.group.position.y = 0;
          body.group.rotation.z = P.pose === 'prone' ? 0 : -Math.min(0.25, P.speedNow * 0.011);
          if (P.speedNow > 0.05) dirtyRef.current = true;
          // The marker follows your aim up and down.
          body.gun.rotation.z = Math.max(-0.7, Math.min(0.7, s.pitch + (P.view === 'behind' ? 0.12 : 0)));
        }
        if (P.view === 'eyes') {
          s.pos.set(peek.x - FIELD_LENGTH / 2, 0, peek.y - FIELD_WIDTH / 2);
          s.eyeTarget = eyeH - Math.abs(leanFt) * 0.15 + (P.mv.act === 'dive' ? diveLift(P.mv.t) : 0);
          // Running on your feet bobs the view and sways the marker; a shot kicks it back.
          const want = calm || P.mv.act !== 'move' || P.pose === 'prone' ? 0 : Math.min(1, P.speedNow / 18);
          const was = effort + kick;
          effort += (want - effort) * Math.min(1, dt * 10);
          if (effort < 0.01) effort = 0;
          kick = fadeKick(kick, dt);
          ran += P.speedNow * dt;
          if (was || effort) dirtyRef.current = true;
          viewMarker?.hold(holdAt(camera.aspect, ran, effort, kick, loadTilt(P.paint)));
          s.roll = -leanFt * 0.1;
        } else {
          // Behind and above the player (over the leaning shoulder); pulled in when a bunker is in the way.
          const bx = Math.sin(s.yaw);
          const by = Math.cos(s.yaw);
          const behind = Math.min(11, rayDist(peek.x, peek.y, bx, by, eyeH + 2.5, playShapes, false) - 1);
          // Over the shoulder the marker is on (gliding across as you lean left), so the marker and the crosshair aren't
          // hidden behind the player.
          const shoulder = (P.pose === 'prone' ? 1.4 : 2.2) * (1 + 2 * Math.min(0, P.leanNow));
          const cx = peek.x - FIELD_LENGTH / 2 + bx * behind + rx * shoulder;
          const cz = peek.y - FIELD_WIDTH / 2 + by * behind + rz * shoulder;
          // The camera follows a touch softly, so bumps and stops don't jolt the view.
          // Smooth style: camera-controls does the gliding further down, so take the exact spot here.
          if (smoothCam && styleRef.current === 'smooth') {
            P.camX = cx;
            P.camZ = cz;
          } else if (P.camSnap) {
            P.camX = cx;
            P.camZ = cz;
            P.camSnap = false;
          } else {
            const k = 1 - Math.exp(-dt * 16);
            P.camX += (cx - P.camX) * k;
            P.camZ += (cz - P.camZ) * k;
            if (Math.abs(cx - P.camX) + Math.abs(cz - P.camZ) > 0.01) dirtyRef.current = true;
          }
          s.pos.set(P.camX, 0, P.camZ);
          s.eyeTarget = eyeH + (P.pose === 'prone' ? 3.5 : 2.5);
          s.roll = 0;
        }
      } else if (mx || my) {
        // Speed follows how far the stick is pushed, gently at first.
        const m = Math.min(1, Math.hypot(mx, my));
        const scale = m > 0 ? Math.pow(m, 1.6) / m : 0;
        mx *= scale;
        my *= scale;
        fwd.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
        right.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
        s.pos.addScaledVector(fwd, my * SPEED * dt).addScaledVector(right, mx * SPEED * dt);
        // Bunkers are solid: slide around them unless you are high enough to pass over.
        if (!s.birdsEye) {
          const [fx, fy] = pushOut(s.pos.x + FIELD_LENGTH / 2, s.pos.z + FIELD_WIDTH / 2, s.eye, solids);
          s.pos.x = fx - FIELD_LENGTH / 2;
          s.pos.z = fy - FIELD_WIDTH / 2;
        }
        const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
        s.pos.x = lim(s.pos.x, FIELD_LENGTH / 2 + 30);
        s.pos.z = lim(s.pos.z, FIELD_WIDTH / 2 + 30);
      }
      // Springy zoom: eases toward the goal with a soft bounce.
      if (Math.abs(s.zoomGoal - s.zoomLog) > 0.0005 || Math.abs(s.zoomVel) > 0.0005) {
        // Small fixed steps keep the spring steady even when frames are slow.
        const n = Math.ceil(dt / 0.004);
        for (let i = 0; i < n; i++) {
          const acc = 160 * (s.zoomGoal - s.zoomLog) - 17 * s.zoomVel;
          s.zoomVel += acc * (dt / n);
          s.zoomLog += s.zoomVel * (dt / n);
        }
        s.zoom = Math.exp(s.zoomLog);
        const shown = Math.round(Math.max(1, s.zoom) * 10) / 10;
        if (shown !== lastZoomShown) {
          lastZoomShown = shown;
          setZoomLive.current(shown);
        }
      }
      const fov = (2 * Math.atan(Math.tan(((BASE_FOV / 2) * Math.PI) / 180) / s.zoom) * 180) / Math.PI;
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      // Height changes glide rather than jump.
      // (Quicker in Play, so dropping to a crouch or prone feels snappy but never pops.)
      if (Math.abs(s.eyeTarget - s.eye) > 0.01) s.eye += (s.eyeTarget - s.eye) * Math.min(1, dt * (play.current.on ? 14 : 7));
      else s.eye = s.eyeTarget;
      // Up high, tilt down as you rise so the same spot on the field stays in view (Sky looks down at the field).
      if (s.lookDist) {
        s.pitch = pitchFor(s.eye, s.lookDist);
        if (s.eye === s.eyeTarget) s.lookDist = 0;
      }
      const bob = P.on && P.view === 'eyes' ? eyeBob(ran, effort) : 0;
      if (s.birdsEye) {
        // Straight above the field, looking down, the length of the field across the screen.
        // On an upright phone the field sits up in the clear band above the joystick (birdsEyeFrame).
        const f = birdsEyeFit(host.clientWidth, host.clientHeight, bandRef.current);
        const by = birdsEyeYaw(camera.aspect);
        camera.position.set(s.pos.x + Math.sin(by) * f.up - Math.cos(by) * f.right, f.height, s.pos.z + Math.cos(by) * f.up + Math.sin(by) * f.right);
        camera.rotation.set(-Math.PI / 2, by, 0);
      } else if (P.on && smoothCam && styleRef.current === 'smooth') {
        // Smooth style: camera-controls glides toward the spot and aim.
        const cp = Math.cos(s.pitch);
        const gliding = smoothCam.follow(s.pos.x, s.eye + bob, s.pos.z, -Math.sin(s.yaw) * cp, Math.sin(s.pitch), -Math.cos(s.yaw) * cp, s.roll, CAM_SMOOTH[P.view], P.camSnap, dt);
        P.camSnap = false;
        if (gliding) dirtyRef.current = true;
      } else {
        camera.position.set(s.pos.x, s.eye + bob, s.pos.z);
        camera.rotation.set(s.pitch, s.yaw, play.current.on ? s.roll : 0);
      }
      const near = nearFor(camera.position.y);
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      // Opps' "can they see you?" markers: worked out again only when you've moved a quarter foot or changed height.
      if (oppRef.current.length) {
        const PPs = play.current;
        const head = Math.min(s.eye, eyeFor(settings.personHeight, 'standing'));
        const me = PPs.on ? { x: PPs.x, y: PPs.y, head: eyeFor(settings.personHeight, 'standing') } : { x: s.pos.x + FIELD_LENGTH / 2, y: s.pos.z + FIELD_WIDTH / 2, head };
        const key = `${Math.round(me.x * 4)},${Math.round(me.y * 4)},${Math.round(me.head * 4)}`;
        if (key !== lastSeenKey) {
          lastSeenKey = key;
          sight.setPlayer(me);
          dirtyRef.current = true;
        }
      }
      // Skip the draw when nothing moved; still refresh now and then just in case.
      const cam = camera.position;
      const r = camera.rotation;
      const moved =
        cam.x !== lastCam[0] || cam.y !== lastCam[1] || cam.z !== lastCam[2] || r.x !== lastCam[3] || r.y !== lastCam[4] || r.z !== lastCam[5] || camera.fov !== lastCam[6];
      const f = figureRef.current;
      const figKey = f ? `${f.uuid},${f.position.x},${f.position.z},${f.rotation.y}` : '';
      // Settle-in redraws during the first two seconds only; after that, nothing redraws while you hold still.
      const idle = now - openedAt < 2000 && now - lastDraw > 250;
      const changed = shadowDirtyRef.current || figKey !== lastFig || idle;
      if (!s.paused && (moved || touched || dirtyRef.current || changed)) {
        if (changed) renderer.shadowMap.needsUpdate = true;
        shadowDirtyRef.current = false;
        dirtyRef.current = false;
        touched = false;
        lastFig = figKey;
        lastDraw = now;
        lastCam = [cam.x, cam.y, cam.z, r.x, r.y, r.z, camera.fov];
        updateMarker();
        for (const t of targetMeshes) kit.face(t.m, cam, t.dir * (Math.PI * 2 - t.spin));
        renderer.render(world.scene, camera);
        drawMini();
        bubbleSync.current();
        simSync.current();
      }
      raf = requestAnimationFrame(tick);
    };

    // Small map in the corner showing where you are.
    const mini = miniRef.current!;
    const mctx = mini.getContext('2d')!;
    const MW = 230;
    const MH = (MW * FIELD_WIDTH) / FIELD_LENGTH;
    const dpr = Math.min(window.devicePixelRatio, 2);
    mini.width = MW * dpr;
    mini.height = MH * dpr;
    const k = MW / FIELD_LENGTH;
    // The field and bunkers on the small map are drawn once; each frame only adds the arrow.
    const base = document.createElement('canvas');
    base.width = mini.width;
    base.height = mini.height;
    const bctx = base.getContext('2d')!;
    let baseKey = '';
    /** Opps on the minimap: what they see (always the simple look), then their spots with a tick where they look. */
    const drawOpps = () => {
      const wl = oppRef.current;
      if (!wl.length) return;
      if (sightPic.current && wl.some((w) => w.on)) mctx.drawImage(sightPic.current.simple, 0, 0, MW, MH);
      for (const w of wl) {
        const a = (w.dir * Math.PI) / 180;
        mctx.lineWidth = 1.6;
        mctx.strokeStyle = '#fff';
        mctx.beginPath();
        mctx.moveTo(w.x * k, w.y * k);
        mctx.lineTo((w.x + Math.cos(a) * 9) * k, (w.y + Math.sin(a) * 9) * k);
        mctx.stroke();
        mctx.beginPath();
        mctx.arc(w.x * k, w.y * k, 3.6, 0, Math.PI * 2);
        mctx.fillStyle = w.color;
        mctx.fill();
        mctx.stroke();
      }
    };
    const drawMini = () => {
      const key = look.field2d + palette.body;
      if (key !== baseKey) {
        baseKey = key;
        bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bctx.fillStyle = look.field2d;
        bctx.fillRect(0, 0, MW, MH);
        bctx.strokeStyle = '#ffffffb0';
        bctx.lineWidth = 1;
        bctx.beginPath();
        bctx.moveTo(MW / 2, 0);
        bctx.lineTo(MW / 2, MH);
        bctx.stroke();
        // A small copy of the 2D map: grid, then each bunker's real outline.
        bctx.strokeStyle = '#ffffff2a';
        bctx.beginPath();
        for (let gx = 10; gx < FIELD_LENGTH; gx += 10) (bctx.moveTo(gx * k, 0), bctx.lineTo(gx * k, MH));
        for (let gy = 10; gy < FIELD_WIDTH; gy += 10) (bctx.moveTo(0, gy * k), bctx.lineTo(MW, gy * k));
        bctx.stroke();
        for (const b of layout.bunkers) {
          const t = typeById(library, b.typeId);
          if (!t) continue;
          const f = footprint(t, b.orientation);
          bctx.save();
          bctx.translate(b.x * k, b.y * k);
          bctx.rotate((b.rot * Math.PI) / 180);
          if (b.flip) bctx.scale(1, -1);
          bctx.fillStyle = palette.body;
          bctx.strokeStyle = '#000000aa';
          bctx.lineWidth = 0.6;
          bctx.beginPath();
          if (f.kind === 'circle') bctx.arc(0, 0, Math.max(1, f.r * k), 0, Math.PI * 2);
          else for (let i = 0; i < f.pts.length; i += 2) (i ? bctx.lineTo : bctx.moveTo).call(bctx, f.pts[i] * k, f.pts[i + 1] * k);
          bctx.closePath();
          bctx.fill();
          bctx.stroke();
          bctx.restore();
        }
      }
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.drawImage(base, 0, 0);
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawOpps();
      const s = state.current;
      const PP = play.current;
      if (PP.on && PP.lanes && lanesReady) {
        mctx.fillStyle = '#ffd84a55';
        mctx.beginPath();
        for (let i = 0; i < LANE_RAYS; i++) (i ? mctx.lineTo : mctx.moveTo).call(mctx, rim[i * 2] * k, rim[i * 2 + 1] * k);
        mctx.closePath();
        mctx.fill();
      }
      if (PP.on && routePts) {
        mctx.strokeStyle = '#5cb8ff';
        mctx.lineWidth = 2;
        mctx.beginPath();
        for (let i = 0; i < routePts.length; i += 2) (i ? mctx.lineTo : mctx.moveTo).call(mctx, routePts[i] * k, routePts[i + 1] * k);
        mctx.stroke();
      }
      if (PP.on) {
        for (const t of targetMeshes) {
          mctx.fillStyle = t.up ? '#ff7a1a' : '#9a9a9a';
          mctx.strokeStyle = '#fff';
          mctx.lineWidth = 1.5;
          mctx.beginPath();
          mctx.arc(t.x * k, t.y * k, 4, 0, Math.PI * 2);
          mctx.fill();
          mctx.stroke();
        }
      }
      const px = (PP.on ? PP.x : s.pos.x + FIELD_LENGTH / 2) * k;
      const py = (PP.on ? PP.y : s.pos.z + FIELD_WIDTH / 2) * k;
      const dx = -Math.sin(s.yaw);
      const dy = -Math.cos(s.yaw);
      // You: a blue drop whose tip points where you're looking (Goldy's pick, option 5).
      mctx.save();
      mctx.translate(px, py);
      mctx.rotate(Math.atan2(dy, dx));
      mctx.beginPath();
      mctx.moveTo(10, 0);
      mctx.arc(0, 0, 6, 0.8, Math.PI * 2 - 0.8);
      mctx.closePath();
      mctx.lineJoin = 'round';
      mctx.lineWidth = 3;
      mctx.strokeStyle = '#fff';
      mctx.stroke();
      mctx.fillStyle = '#1d4ed8';
      mctx.fill();
      mctx.beginPath();
      mctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      mctx.fillStyle = '#fff';
      mctx.fill();
      mctx.restore();
    };
    const miniTap = (e: MouseEvent) => {
      const r = mini.getBoundingClientRect();
      const fx = ((e.clientX - r.left) / r.width) * FIELD_LENGTH;
      const fy = ((e.clientY - r.top) / r.height) * FIELD_WIDTH;
      const PP = play.current;
      if (PP.on) {
        if (PP.drill) return;
        [PP.x, PP.y] = pushOut(Math.max(1, Math.min(FIELD_LENGTH - 1, fx)), Math.max(1, Math.min(FIELD_WIDTH - 1, fy)), 0, playSolids, 1.2);
        PP.mv = newMove();
        syncPhys();
        PP.lanesDirty = true;
        dirtyRef.current = true;
        return;
      }
      state.current.pos.copy(toWorld(fx, fy));
    };
    mini.addEventListener('click', miniTap);

    // Where the middle of the screen points on the field (a bunker or the ground).
    const ray = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();
    const pv = new THREE.Vector3();
    projRef.current = (x, y, h) => {
      pv.set(x - FIELD_LENGTH / 2, h, y - FIELD_WIDTH / 2).project(camera);
      if (pv.z > 1) return null;
      const rc = renderer.domElement.getBoundingClientRect();
      return [rc.left + ((pv.x + 1) / 2) * rc.width, rc.top + ((1 - pv.y) / 2) * rc.height];
    };
    groundRef.current = (clientX, clientY) => {
      const rc = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((clientX - rc.left) / rc.width) * 2 - 1, 1 - ((clientY - rc.top) / rc.height) * 2), camera);
      return ray.ray.intersectPlane(groundPlane, hitPt) ? [hitPt.x + FIELD_LENGTH / 2, hitPt.z + FIELD_WIDTH / 2] : null;
    };
    pickRef.current = () => {
      ray.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hits = ray.intersectObjects(world.pickables, false);
      let p: THREE.Vector3 | null = hits.length ? hits[0].point : null;
      if (!p && ray.ray.intersectPlane(groundPlane, hitPt)) p = hitPt;
      if (!p) return null;
      const fx = p.x + FIELD_LENGTH / 2;
      const fy = p.z + FIELD_WIDTH / 2;
      if (fx < -20 || fx > FIELD_LENGTH + 20 || fy < -20 || fy > FIELD_WIDTH + 20) return null;
      return { x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10, h: Math.round(Math.max(0, p.y) * 10) / 10 };
    };
    shotRef.current = () => {
      try {
        renderer.render(world.scene, camera);
        return renderer.domElement.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      worldRef.current = null;
      pickRef.current = () => null;
      // Fields shows each free field's last 3D view, big (Goldy's pick Home-B): keep a small picture of it.
      if (sandbox) {
        try {
          renderer.render(world.scene, camera);
          const jpeg = shrinkView(renderer.domElement);
          if (jpeg) void saveFieldView(layout.id, jpeg).catch(() => {});
        } catch {
          // No picture this time; Fields shows the drawn field instead.
        }
      }
      shotRef.current = () => null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('pointerdown', poke, true);
      window.removeEventListener('pointermove', poke, true);
      window.removeEventListener('pointerup', poke, true);
      mini.removeEventListener('click', miniTap);
      if (figureRef.current) {
        world.scene.remove(figureRef.current);
        disposeFigure(figureRef.current);
        figureRef.current = null;
      }
      for (const b of bodies ? Object.values(bodies) : []) {
        world.scene.remove(b.group);
        disposePlayBody(b);
      }
      phys?.dispose();
      phys = null;
      opps?.clear();
      opps = null;
      if (avatar) {
        world.scene.remove(avatar.group);
        avatar.dispose();
        avatar = null;
      }
      smoothCam?.dispose();
      smoothCam = null;
      if (viewMarker) {
        camera.remove(viewMarker.group);
        world.scene.remove(camera);
        viewMarker.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      }
      for (const m of splats) world.scene.remove(m);
      for (const x of [splatGeo, tailGeo]) x.dispose();
      for (const x of [splatMat, tailMat]) x.dispose();
      fanGeo.dispose();
      fanMat.dispose();
      for (const x of [glowGeo, dotGeo, glowOn, dotOff, photoMat, photoMesh.geometry, spotGeo, edgeGeo, spotMat, edgeMat, spotMat.map!, edgeMat.map!]) x.dispose();
      photoMat.map?.dispose();
      routeLine?.geometry.dispose();
      routeMat.dispose();
      clearTargets();
      for (const b of balls) world.scene.remove(b.m);
      kit.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      play.current.on = false;
      sceneRef.current = null;
      sight.dispose();
      sightRef.current = null;
      cancelAnimationFrame(simFrame);
      sim3d.dispose();
      sim3dRef.current = null;
      dropBanners();
      world.dispose();
      renderer.dispose();
      // Hand the graphics memory back right away (Safari only allows a few 3D views at once).
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // Built once per opening; the layout does not change while 3D is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Zones and field walk marks, redrawn when they change.
  useEffect(() => {
    const w = worldRef.current;
    if (!w) return;
    const marks = build ? [] : (layout.marks ?? []).filter((m) => byShown(m, settings.hideBy));
    if (draft && draft.points.length >= 4) marks.push({ id: 'draft', layer: draft.layer, points: draft.points });
    const show = draft ? { ...shown, [draft.layer]: true } : shown;
    w.setOverlays(layout.zones, marks, show, !build && shows(settings, 'zones'), laneLook(settings, layout.site), settings.nameSide, pickedMark);
    w.setNames(!build && shows(settings, 'names'), settings.nameSide);
    shadowDirtyRef.current = true;
    draftRef.current = draft ? { layer: draft.layer } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.zones, layout.marks, shown, draft, settings.show, settings.nameSide, settings.lanes, settings.shot, settings.personHeight, build, layout.site, pickedMark, settings.hideBy]);

  const pickedObj = pickedMark ? (layout.marks ?? []).find((m) => m.id === pickedMark && shown[m.layer] && byShown(m, settings.hideBy)) : undefined;

  const toggleLayer = (id: MarkLayer) => {
    const next = { ...shown, [id]: !shown[id] };
    setShown(next);
    onSettings({ layers: next });
  };

  const here = () => {
    const s = state.current;
    // Right where the camera is (in Bird's-eye, the spot under the camera).
    const p = s.pos;
    return { x: Math.round((p.x + FIELD_LENGTH / 2) * 10) / 10, y: Math.round((p.z + FIELD_WIDTH / 2) * 10) / 10 };
  };

  /** Starts a mark where you stand. */
  const startMark = (layer: MarkLayer) => {
    const h = here();
    onPickMark?.(null);
    setDraft({ layer, points: [h.x, h.y] });
    if (!shown[layer]) toggleLayer(layer);
  };

  const finishMark = (points: number[], layer: MarkLayer, heights?: number[]) => {
    setDraft(null);
    if (points.length < 4) return;
    const id = newId();
    onAddMark?.({ id, layer, points, ...(heights && heights.length === points.length / 2 ? { heights } : {}) });
    // It stays picked to adjust, until Set or + New (Goldy, Dec 20).
    onPickMark?.(id);
  };

  /** Adds the next point: where you aim for lanes and bounce shots, where you stand for breakouts. */
  const addPoint = () => {
    if (!draft) return;
    const p = draft.layer === 'breakout' ? here() : pickRef.current();
    if (!p) {
      setBusy('Aim at the field or a bunker');
      setTimeout(() => setBusy(''), 1600);
      return;
    }
    // Lanes and bounce shots start where the camera is when you add the first point.
    const first = draft.layer !== 'breakout' && draft.points.length === 2;
    const startPts = first ? [here().x, here().y] : draft.points;
    const points = [...startPts, p.x, p.y];
    // Heights: the gun at about 4 ft, then exactly where you aimed (on a bunker side, or the ground).
    const heights = draft.layer === 'breakout' ? undefined : [...(first ? [GUN_HEIGHT] : draft.heights ?? [GUN_HEIGHT]), Math.max(0.3, (p as { h?: number }).h ?? 0)];
    const n = points.length / 2;
    if ((draft.layer === 'lane' && n >= 2) || (draft.layer === 'bounce' && n >= 3)) finishMark(points, draft.layer, heights);
    else setDraft({ ...draft, points, heights });
  };

  useEffect(() => {
    if (!slideRef) return;
    slideRef.current = () => takeSlideRef.current();
    return () => {
      slideRef.current = null;
    };
  }, [slideRef]);
  /** Where the camera is now, for the slide's QR code (Slide-A): open the slide and you're standing right here. */
  const hereNow = (): Spot => {
    const st = state.current;
    return st.birdsEye
      ? { key: layoutKey(layout), view: 'top', x: FIELD_LENGTH / 2, y: FIELD_WIDTH / 2, eye: 0.5, yaw: 0, pitch: -90 }
      : { key: layoutKey(layout), view: 'walk', x: st.pos.x + FIELD_LENGTH / 2, y: st.pos.z + FIELD_WIDTH / 2, eye: st.eyeTarget, yaw: (st.yaw * 180) / Math.PI, pitch: (st.pitch * 180) / Math.PI };
  };
  const hereSpot = () => {
    const at = hereNow();
    return { link: spotLink(at, location.href), words: spotWords(at), app: APP_NAME };
  };

  const hereNowRef = useRef(hereNow);
  hereNowRef.current = hereNow;
  useEffect(() => {
    if (!hereRef) return;
    hereRef.current = () => hereNowRef.current();
    return () => {
      hereRef.current = null;
    };
  }, [hereRef]);

  /** Field slides (list item C2): this view as a 16:9 slide, with the minimap and the layers showing, into the tray. */
  const takeSlide = async () => {
    const url = shotRef.current();
    if (!url) return;
    setBusy('Making slide…');
    try {
      const { title, sub } = slideHeading(layout);
      const keys = slideKeys(layout, (id) => !!shown[id]);
      const blob = await drawSlide(url, miniOn ? miniRef.current : null, { title, sub, keys, fit: 'fill', spot: sandbox ? hereSpot() : undefined });
      const n = addSlide(blob, title);
      setBusy(n < 0 ? 'The tray is full: share or clear it first' : `Slide ${n} added`);
    } catch {
      setBusy('Could not make the slide');
    }
    setTimeout(() => setBusy(''), 1600);
  };
  const takeSlideRef = useRef(takeSlide);
  takeSlideRef.current = takeSlide;


  // ---- Move stick ----
  const stickDrag = useRef<number | null>(null);
  const stickAt = (e: React.PointerEvent) => {
    const r = stickRef.current!.getBoundingClientRect();
    const R = r.width / 2;
    return stickTo((e.clientX - (r.left + R)) / R, (e.clientY - (r.top + R)) / R);
  };
  /** Both stick styles end here: x right, y down, -1..1. */
  const stickTo = (x: number, y: number) => {
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    setStick({ x, y });
    state.current.move = { x, y: -y };
    const g = stickGesture.current;
    if (g) {
      if (Number.isNaN(g.x0)) {
        g.x0 = x;
        g.y0 = y;
      }
      g.travel = Math.max(g.travel, Math.hypot(x - g.x0, y - g.y0));
      g.x = x;
      g.y = y;
    }
    return { x, y };
  };
  const stickStart = (x = NaN, y = NaN) => {
    stickGesture.current = { t0: performance.now(), x0: x, y0: y, x, y, travel: 0, px: play.current.x, py: play.current.y };
  };
  // Play gestures on the stick: a tap crouches or stands, a quick flick down goes prone, a quick flick up stands.
  // Moving, a quick flick any way slides that way and leaves you low (Goldy, Dec 24). Straight down at a run dives.
  const flick = useRef(makeFlick());
  const watchFlick = (down: React.PointerEvent) => {
    const r = stickRef.current!.getBoundingClientRect();
    const R = r.width / 2;
    const cx = r.left + R;
    const cy = r.top + R;
    flick.current.clear();
    const add = (e: PointerEvent) => {
      const P = play.current;
      const speed = speedOf(P.mv);
      const d = flick.current.add((e.clientX - cx) / R, (e.clientY - cy) / R, e.timeStamp, speed);
      if (!d || P.mv.act !== 'move' || P.pose === 'prone') return;
      const w = stickWorld(d, state.current.yaw);
      const act = flickAct(d, speed);
      if (!(act === 'dive' ? startDive(P.mv, P.mv.vx, P.mv.vz) : slideTo(P.mv, w.x, w.z))) return;
      poseFromMove.current(act === 'dive' ? 'prone' : 'crouch');
      // Letting go afterward is only letting go.
      stickGesture.current = null;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      const all = e.getCoalescedEvents?.() ?? [];
      for (const q of all.length ? all : [e]) add(q);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== down.pointerId) return;
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
  };
  const stickGesture = useRef<null | { t0: number; x0: number; y0: number; x: number; y: number; travel: number; px: number; py: number }>(null);
  const stickEnd = (released = false) => {
    stickDrag.current = null;
    setStick({ x: 0, y: 0 });
    state.current.move = { x: 0, y: 0 };
    const g = stickGesture.current;
    stickGesture.current = null;
    if (!g || !playing || !released) return;
    // A touch that never moved (nipplejs only reports moves) is a tap at the center.
    if (Number.isNaN(g.x0)) g.x0 = g.y0 = g.x = g.y = 0;
    const dur = performance.now() - g.t0;
    const dx = g.x - g.x0;
    const dy = g.y - g.y0;
    let to: PlayPose | null = null;
    if (dur < 260 && g.travel < 0.25) to = pose === 'stand' ? 'crouch' : pose === 'crouch' ? 'stand' : 'crouch';
    else if (dur < 320 && dy > 0.45 && dy > Math.abs(dx) * 1.2) to = 'prone';
    else if (dur < 320 && -dy > 0.45 && -dy > Math.abs(dx) * 1.2 && pose !== 'stand') to = 'stand';
    if (!to) return;
    const P = play.current;
    if (P.mv.act !== 'move') return;
    // Running: a crouch tap becomes a baseball slide, and a flick down becomes a dive, carrying your speed.
    const fresh = performance.now() - P.fastAt < FAST_WINDOW;
    if (fresh && pose === 'stand' && to === 'crouch' && startSlide(P.mv, P.fastVx, P.fastVz)) {
      setPlayPose('crouch');
      return;
    }
    if (fresh && pose !== 'prone' && to === 'prone' && startDive(P.mv, P.fastVx, P.fastVz)) {
      setPlayPose('prone');
      return;
    }
    // A tap or flick isn't a step: put the player back where they were.
    play.current.x = g.px;
    play.current.y = g.py;
    play.current.mv = newMove();
    playApi.current.sync();
    play.current.lanesDirty = true;
    setPlayPose(to);
    setBusy(to === 'prone' ? 'Prone' : to === 'crouch' ? 'Crouch' : 'Stand');
    setTimeout(() => setBusy(''), 700);
  };

  // The field: keep the 3D bunkers in step with the layout, and light up the picked one (blue) and set ones (green).
  useEffect(() => {
    const w = worldRef.current;
    if ((!edit && !grab) || !w) return;
    w.syncBunkers(layout.bunkers);
    resyncSolids.current(layout.bunkers);
    linedFn.current(layout.bunkers);
    dirtyRef.current = true;
    shadowDirtyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.bunkers]);
  const photoBd = edit?.photo?.bd ?? null;
  const photoImgProp = edit?.photo?.img ?? null;
  useEffect(() => {
    photoFn.current(photoBd, photoImgProp);
  }, [photoBd, photoImgProp]);
  const selId = edit?.selected ?? null;
  useEffect(() => {
    const w = worldRef.current;
    if (!edit || !w) return;
    for (const m of w.pickables) {
      const mat = (m as THREE.Mesh).material as THREE.MeshPhysicalMaterial;
      if (!mat.emissive) continue;
      const id = m.userData.bunkerId as string;
      const set = layout.bunkers.find((b) => b.id === id)?.set;
      mat.emissive.setHex(set && id !== selId ? 0x1f9d55 : 0x000000);
      mat.emissiveIntensity = 0.22;
    }
    glowFn.current(selId);
    dirtyRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId, layout.bunkers]);

  const changeEye = (v: number) => {
    // The field: bird's-eye sits above Sky on the height stick; pushing down from it comes back to walking.
    if (edit && state.current.birdsEye) {
      if (v > MAX_EYE - 3) return;
      toggleBirdsEye();
    }
    const e = Math.round(Math.max(MIN_EYE, Math.min(MAX_EYE, v)) * 10) / 10;
    const s = state.current;
    setEye(e);
    s.lookDist = Math.max(s.eye, e) > TILT_ABOVE && !play.current.on ? groundDistance(s.eye, s.pitch) : 0;
    s.eyeTarget = e;
  };
  changeEyeLive.current = changeEye;

  // Move the sun as it is dragged; re-light the bunkers from the new sky once it settles.
  const sunKey = settings.sun ? `${settings.sun.az},${settings.sun.el}` : 'theme';
  const firstSun = useRef(true);
  useEffect(() => {
    if (firstSun.current) {
      firstSun.current = false;
      return;
    }
    const spot = sunOf(settings.sun);
    worldRef.current?.setSun(spot);
    shadowDirtyRef.current = true;
    const h = window.setTimeout(() => {
      worldRef.current?.setSun(spot, true);
      shadowDirtyRef.current = true;
    }, 350);
    return () => window.clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sunKey]);

  const birdItem = { key: 'birdseye', label: 'Overhead View', icon: WALK_ICON.birdseye, on: birdsEye, onClick: toggleBirdsEye };
  const oppPanel = oppsOpen && !playing ? (
    <OppPanel
      list={opps}
      simple={simple}
      beam={beam}
      onBeam={setBeam}
      onAdd={addOpp}
      onChange={(id, patch) => setOpps(opps.map((w) => (w.id === id ? { ...w, ...patch } : w)))}
      onMoveHere={(id) => setOpps(opps.map((w) => (w.id === id ? { ...w, ...mySpot() } : w)))}
      onRemove={(id) => setOpps(opps.filter((w) => w.id !== id))}
      onSimple={setSimple}
    />
  ) : null;
  const setShadowsOn = (on: boolean) => {
    setShadows(on);
    shadowFn.current(on);
  };
  const wxPanel = wxOpen && !playing ? (
    <WeatherPanel
      layout={layout}
      readOnly={review}
      settings={settings}
      onSettings={onSettings}
      shadows={shadows}
      onShadows={setShadowsOn}
      onSite={onSite}
    />
  ) : null;
  // The player (Goldy, Dec 19: "add the player button with the shadow view that can be turned on or off") is a tile in
  // Options; its pose, height, and show switch grow out of it like Weather.
  const playerPanel = playerOpen && review && !playing ? (
    <div className="v3-player">
        <div className="v3-row">
          {POSE_CYCLE.map((p) => (
            <button key={p} className={'btn seg' + (person.pose === p ? ' on' : '')} onClick={() => choosePose(p)}>
              {POSE_NAME[p]}
            </button>
          ))}
        </div>
        <div className="v3-row">
          <button className="btn icon" onClick={() => changeHeight(-1 / 12)} aria-label="Shorter">−</button>
          <span className="v3-height">{feetInches(person.height)}</span>
          <button className="btn icon" onClick={() => changeHeight(1 / 12)} aria-label="Taller">+</button>
          <button className={'btn' + (person.shown ? ' on-accent' : '')} onClick={toggleFigure}>
            {person.shown ? 'Hide player' : 'Show player'}
          </button>
        </div>
    </div>
  ) : null;
  const viewExtra = wxPanel ?? oppPanel ?? playerPanel;
  const viewExtraName = wxPanel ? 'weather' : oppPanel ? 'Opps' : 'player';
  const miniItem = { key: 'minimap', label: 'Minimap', icon: WALK_ICON.minimap, on: miniOn, onClick: toggleMini };
  const viewItems: Array<{ key: string; label: string; icon: React.ReactNode; on?: boolean; onClick: () => void }> = [
              {
                key: 'weather',
                label: 'Weather',
                icon: WALK_ICON.weather,
                on: wxOpen || shadows || !!layout.site?.on,
                onClick: () => {
                  setWxOpen(!wxOpen);
                  setSimOpen(false);
                  setOppsOpen(false);
                  setPlayerOpen(false);
                },
              },
              // On Fields, Walk has Opps only while the field has some (Goldy, Dec 22: Walk stays simple). They're saved
              // with the field, so without the tile saved sight cones couldn't be turned off (Dodgy's review).
              ...(sandbox && review && !playing && !oppsOpen && opps.length === 0 ? [] : [{ key: 'opps', label: 'Opps', icon: WALK_ICON.opp, on: oppsOpen || opps.some((w) => w.on), onClick: () => (setOppsOpen(!oppsOpen), setSimOpen(false), setWxOpen(false), setPlayerOpen(false)) }]),
              ...(review && !playing
                ? [{ key: 'player', label: 'Player', icon: WALK_ICON.player, on: playerOpen || person.shown, onClick: () => (setPlayerOpen(!playerOpen), setSimOpen(false), setWxOpen(false), setOppsOpen(false)) }]
                : []),
              miniItem,
              { key: 'slide', label: 'Make slide', icon: WALK_ICON.picture, onClick: () => void takeSlide() }
  ];
  // On Fields, Make's view tools go in the one field menu (Goldy's pick Menu-D) instead of a More sheet.
  const inMenu = useFieldMenuSections('make-3d', edit ? [{ title: OPTIONS, items: [birdItem, ...viewItems], extra: viewExtra, extraName: viewExtraName }] : []);

  return (
    <div className={'view3d' + (playing ? ' playing' : '') + (top !== undefined ? ' under-top' : '')} style={top !== undefined ? { top } : undefined} onClickCapture={() => { if (tilting.current.ask) void startMotion(); }}>
      <div ref={hostRef} className="view3d-canvas" />
      {error && <div className="overlay-loading">{error}</div>}

      {top !== undefined ? null : fieldBar ? (
        <>
          <PageTools page={edit ? 'sandbox' : review ? 'review-3d' : 'plan-3d'} noTheme />
          <ModeChip
            mode={fieldBar.mode}
            onMode={(m) => {
              if (playing) stopPlay();
              if (m !== fieldBar.mode) fieldBar.onMode(m);
            }}
            playing={playing}
            onPlay={fieldBar.play && (playing ? stopPlay : fieldBar.play.ask)}
            onMore={inMenu ? undefined : edit ? () => setMoreOpen(true) : fieldBar.onMore}
          >
          </ModeChip>
          {(edit?.undo ?? fieldUndo) && <UndoCircles undo={(edit?.undo ?? fieldUndo)!} />}
          {edit && (
            <div className="fm-plan">
              <DimButton is3d={!birdsEye} onSwitch={toggleBirdsEye} label={birdsEye ? 'Walk view (3D)' : 'Overhead View (2D)'} />
            </div>
          )}
        </>
      ) : (
      <div ref={topRowRef} className="v3-top">
        <HomeButton />
        <PageTools page={review ? 'review-3d' : build ? 'build-3d' : 'plan-3d'} corner />
        <span className={'section-tag' + (review ? ' review' : build ? '' : ' walk')}>{review ? 'Review' : build ? 'Build' : 'Plan'}</span>
        <span className="v3-title">{layout.name}</span>
        <span className="v3-spacer" />
        {review ? (
          <>
            <button className="btn note-btn" onClick={onNote}>📝 Notes {noteCount > 0 && <b>{noteCount}</b>}</button>
            <button className="btn primary" onClick={() => onReview?.(false)}>✎ Plan (edit)</button>
          </>
        ) : build ? null : (
          <button className="btn" onClick={() => onReview?.(true)}>👁 Review</button>
        )}
        <DimSwitch
          is3d
          onChange={() => {
            onSettings(look.shadows ? { eyeHeight: eye } : { eyeHeight: eye, shadows });
            onClose();
          }}
        />
      </div>
      )}

      <div
        ref={stickRef}
        className={'stick' + (playing && sprinting ? ' sprinting' : '')}
        style={at(spots.stick)}
        onPointerDown={(e) => {
          if (playing) watchFlick(e);
          // The smooth stick (nipplejs) handles its own touches.
          if (controlStyle === 'smooth') return;
          stickDrag.current = e.pointerId;
          try {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            /* pointer already gone */
          }
          stickGesture.current = null;
          const at = stickAt(e);
          stickStart(at.x, at.y);
        }}
        onPointerMove={(e) => stickDrag.current === e.pointerId && stickAt(e)}
        onPointerUp={() => stickEnd(true)}
        onPointerCancel={() => stickEnd()}
      >
        <span className="stick-arrow up">▲</span>
        <span className="stick-arrow down">▼</span>
        <span className="stick-arrow left">◀</span>
        <span className="stick-arrow right">▶</span>
        {controlStyle === 'smooth' ? (
          <NippleStick onStart={() => stickStart()} onMove={(x, y) => stickTo(x, -y)} onEnd={() => stickEnd(true)} />
        ) : (
          <div className="stick-knob" style={{ transform: `translate(${stick.x * 45}px, ${stick.y * 45}px)` }} />
        )}
        <span className="stick-label">{playing ? `${pose === 'stand' ? (sprinting ? 'Sprinting' : 'Standing') : pose === 'crouch' ? 'Crouched' : 'Prone'} · tap to ${pose === 'crouch' ? 'stand' : 'crouch'}` : 'Move'}</span>
      </div>

      {playing ? (
        !phone && <LeanArcs lean={lean} disabled={pose === 'prone'} onLean={toggleLean} style={at(spots.stick, 40)} />
      ) : (
        <HeightStick value={edit && birdsEye ? MAX_EYE : eye} height={person.height} onChange={changeEye} birds={edit ? { on: birdsEye, toggle: toggleBirdsEye } : undefined} />
      )}
      {playing && opp.phase === 'playing' && <div ref={oppClockRef} className="drill-clock running" />}
      {playing && opp.phase === 'playing' && (
        <div ref={threatRef} className="threats" aria-hidden="true">
          {Array.from({ length: opp.count }, (_, i) => (
            <svg key={i} viewBox="-100 -100 200 200" style={{ opacity: 0 }}>
              <path d="M0-99 17-66Q0-76-17-66Z" />
            </svg>
          ))}
        </div>
      )}
      {sim && !playing && !build && !edit && (
        <SimHandles sim={sim} proj={projRef} ground={groundRef} sync={simSync} host={hostRef} onMove={(s, final) => setSim(layout.id, s, final)} />
      )}
      {pickedOpp && (
        <OppBubbles
          opp={pickedOpp}
          turn45={edit?.turn45 ?? true}
          onTurn={(dir, final) => (final ? setOpps : setOppsState)(opps.map((w) => (w.id === pickedOpp.id ? { ...w, dir } : w)))}
          onRemove={() => (setOpps(opps.filter((w) => w.id !== pickedOpp.id)), setOppPick(null))}
          onDone={() => setOppPick(null)}
          proj={projRef}
          sync={bubbleSync}
          dirty={dirtyRef}
        />
      )}
      {edit && !edit.photo?.adjust && !pickedOpp && <BunkerBubbles bunker={layout.bunkers.find((b) => b.id === edit.selected) ?? null} bunkers={layout.bunkers} library={library} edit={edit} proj={projRef} sync={bubbleSync} dirty={dirtyRef} spot={dragSpot} />}
      {children}
      {playing && drill !== 'off' && drill !== 'placing' && (
        <div key={drill} ref={clockRef} className={'drill-clock ' + drill}>
          {drill === 'ready' ? (drillKind === 'shoot' ? 'Shoot to go' : 'Push to go') : drill === 'done' ? lastSecs : ''}
        </div>
      )}
      {playing && (
        <ShootButton
          style={at(spots.shoot)}
          onFire={(on) => {
            if (on) primeSound();
            play.current.firing = on;
          }}
          onLook={(dx, dy, ms) => {
            // Same feel as dragging the field: turn left/right and tilt up/down, finer when slow.
            const s = state.current;
            s.yaw -= aimTurn(dx, (dx / ms) * 1000) / s.zoom;
            s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - aimTurn(dy, (dy / ms) * 1000) / s.zoom));
          }}
        />
      )}
      {playing && <ShootRing bare={phone} down={pose === 'crouch'} onCrouch={() => setPlayCrouch(pose !== 'crouch')} live={showPaint} onLoad={() => loadPod.current()} style={at(spots.shoot, 40)} />}
      {playing && drill !== 'placing' && (
        <div className="crosshair" />
      )}
      {playing && (
        <PlayPanel
          view={playView}
          onView={choosePlayView}
          controls={controlStyle}
          onControls={chooseControls}
          motion={phone ? motion : undefined}
          onMotion={(on) => void chooseMotion(on)}
          lanes={lanesOn}
          onLanes={toggleLanes}
          drill={drill}
          kind={drillKind}
          onKind={(k) => {
            setDrillKind(k);
            pickRep(null);
          }}
          targetCount={targets.length}
          targetH={targetH}
          onTargetH={nudgeTargetH}
          onStartDrill={() => startDrill()}
          onPlace={() => startDrill('shoot', true)}
          onDonePlacing={donePlacing}
          onCancelDrill={cancelDrill}
          onFinish={finishNow}
          sound={sound}
          onSound={() => {
            setSoundOn(!sound);
            setSound(!sound);
          }}
          reps={reps}
          breakReps={breakReps}
          routeId={routeId}
          onPickRep={pickRep}
          onDeleteRep={deleteRep}
          onStop={stopPlay}
          onArrange={() => setArranging(true)}
          opp={opp}
          onOppCount={(n) => setOpp((o) => ({ ...o, count: n }))}
          onOpp={() => void startOpponents(opp.count)}
          onOppEnd={stopOpponents}
        />
      )}
      {playing && arranging && <ArrangeControls spots={spots} onChange={setSpots} onDone={() => setArranging(false)} />}

      {zoom > 1.05 && (
        <button
          className="btn zoom-badge"
          onClick={() => {
            const s = state.current;
            s.zoomRaw = 0;
            s.zoomGoal = 0;
          }}
        >
          {zoom.toFixed(1)}× · back to 1×
        </button>
      )}
      <MiniFrame hidden={!miniOn} pos={playing ? spots.minimap : undefined}>
        <canvas ref={miniRef} />
      </MiniFrame>
      {!playing && <SlideTray zoneClass="z-3d" />}
      {!edit && !(phone && playing) && <WalkColumn
        sections={[
          {
            title: SHOW_LAYERS,
            items: build || playing
              ? []
              : [
                  ...LAYERS.map((l) => ({ key: l.id, label: SHORT[l.id], icon: WALK_ICON.dot(l.color), color: l.color, on: !!shown[l.id], onClick: () => toggleLayer(l.id) })),
                  ...peopleItems(layout.marks ?? [], settings, onSettings),
                  ...([
                    ['zones', 'Zones', WALK_ICON.zone],
                    ['names', 'Labels', WALK_ICON.names],
                  ] as const).map(([k, label, icon]) => {
                    const on = shows(settings, k);
                    return { key: k, label, icon, color: k === 'zones' ? '#5cb8ff' : undefined, on, onClick: () => onSettings({ show: { ...settings.show, [k]: !on } }) };
                  }),
                  ...(shows(settings, 'names') || shows(settings, 'zones') ? [nameSideItem(settings, onSettings)] : []),
                  ...laneItems(settings, onSettings, !!shown.lane),
                  shotItem(settings, shotOpen, () => (setShotOpen(!shotOpen), setSimOpen(false))),
                  // Minimap is a layer (Goldy, Dec 19).
                  miniItem,
                ],
            extra: shotOpen && !build && !playing ? (
              <ShotPanel settings={settings} onSettings={onSettings} />
            ) : null,
            extraName: 'shot',
          },
          {
            title: 'Draw',
            items: build || playing || !onAddMark || draft || review
              ? []
              : LAYERS.map((l) => ({ key: 'add-' + l.id, label: SHORT_ONE[l.id], icon: WALK_ICON.plus(l.color), onClick: () => startMark(l.id) })),
            adds: onFlatAdd && [
              { key: 'add-zone', label: '+ Zone', icon: null, onClick: onFlatAdd.zone },
              { key: 'add-names', label: '+ Label', icon: null, onClick: onFlatAdd.label },
            ],
          },
          {
            title: OPTIONS,
            items: [
              ...(playing ? [] : [birdItem]),
              ...viewItems.filter((i) => i.key !== 'minimap' || playing || build),
              ...(SHOT_SIM && !build && !playing ? [simItem(simOpen, !!sim, toggleSim)] : []),
            ],
            card: simOpen && sim && !build && !playing ? {
              body: <ShotSimCard sim={sim} paint={paint} hits={simHits} onClose={() => setSimOpen(false)} onChange={(s) => setSim(layout.id, s)} />,
              below: <SimButtons onStartHere={startSimHere} onRemove={() => (setSim(layout.id, null), setSimOpen(false))} />,
            } : undefined,
            extra: viewExtra,
            extraName: viewExtraName,
          },
        ]}
        where={playing ? 'play' : '3d'}
      />}
      {edit && moreOpen && (
        <Sheet title="More" onClose={() => setMoreOpen(false)}>
          <div className="v3-more-grid">
            {viewItems.map((i) => (
              <button key={i.key} className={'btn' + (i.on ? ' on' : '')} onClick={() => { i.onClick(); if (i.key === 'slide') setMoreOpen(false); }}>
                <span className="v3-more-ic">{i.icon}</span> {i.label}
              </button>
            ))}
          </div>
          {viewExtra}
          <div className="menu-list" style={{ marginTop: 12 }}>
            <button className="btn" onClick={() => { setMoreOpen(false); edit.onMore(); }}>Field settings (name, photo, save or send, snap, colors)…</button>
          </div>
        </Sheet>
      )}
        {draft && (
          <div className="v3-draft walk-draft">
            <div className="v3-draft-text">
              {layerInfo(draft.layer).one}:{' '}
              {draft.layer === 'breakout'
                ? 'walk the route, tap Add point at each turn.'
                : draft.layer === 'lane'
                  ? 'aim the crosshair where the lane goes, then Add point.'
                  : draft.points.length < 4
                    ? 'aim at the bounce spot, then Add point.'
                    : 'now aim at the target, then Add point.'}
            </div>
            <button className="btn primary" onClick={addPoint}>Add point</button>
            {draft.layer === 'breakout' && (
              <button className="btn" onClick={() => finishMark([...draft.points, here().x, here().y], draft.layer)}>Finish</button>
            )}
            <button className="btn" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        )}
      {draft && draft.layer !== 'breakout' && <div className="crosshair" />}
      {!draft && !build && pickedObj && (
        <MarkCard
          m={pickedObj}
          bar={!sandbox}
          layout={layout}
          library={library}
          gun={gunFor(shooterHeight(settings))}
          onChange={onUpdateMark}
          onLock={(locked) => {
            onUpdateMark?.({ ...pickedObj, locked: locked || undefined }, true);
            if (locked) onPickMark?.(null);
          }}
          onNew={() => startMark(pickedObj.layer)}
          onDelete={() => {
            onPickMark?.(null);
            onDeleteMark?.(pickedObj.id);
          }}
        />
      )}
      {busy && <div className="v3-toast">{busy}</div>}
      {!edit && <div className={'v3-hint' + (playing && drill === 'placing' ? ' keep' : '')}>{playing ? (drill === 'placing' ? 'Tap the field to place a target · drag a target to move it' : 'Push the stick to run · drag to aim · hold Shoot to fire, and drag it to aim while firing') : person.shown ? 'Drag the player to move them · hold on them to change pose' : (!build && (shown.bounce || shown.lane || shown.breakout) ? 'Hold a point on a lane or bounce, then drag to move it · ' : '') + 'Drag to look around · tap the map to jump'}</div>}
    </div>
  );
}

function feetInches(h: number): string {
  const total = Math.round(h * 12);
  return `${Math.floor(total / 12)}' ${total % 12}"`;
}

/** Past the zoom limits, the pinch keeps moving but with growing resistance (log zoom). */
function rubber(raw: number): number {
  const max = Math.log(MAX_ZOOM);
  const band = (over: number) => 0.35 * (1 - 1 / (1 + over / 0.35));
  if (raw < 0) return -band(-raw);
  if (raw > max) return max + band(raw - max);
  return raw;
}

/**
 * Height wheel beside the Move stick. Roll it to rise or sink gradually.
 * A quick flick moves one stop up or down: prone, standing, 20 ft, 50 ft.
 */
/** The height stops, low to high, for the ▲ and ▼ taps. */
function heightStops(h: number): Array<{ v: number; name: string }> {
  return [
    { v: eyeFor(h, 'prone'), name: 'Prone' },
    { v: eyeFor(h, 'kneeling'), name: 'Kneel' },
    { v: eyeFor(h, 'crouch'), name: 'Crouch' },
    { v: eyeFor(h, 'standing'), name: 'Stand' },
    { v: 20, name: '' },
    { v: 50, name: '' },
    { v: MAX_EYE, name: 'Sky' },
  ];
}

/** How far the knob can travel from the middle, in px. */
const KNOB_TRAVEL = 44;

/**
 * Height stick, styled like the Move stick (Goldy, Dec 13). Tap ▲ or ▼ for the next stop.
 * Drag the middle label up or down to rise or sink: further = faster; it springs back to the middle on let go.
 */
function HeightStick({ value, height, onChange, birds }: { value: number; height: number; onChange: (v: number) => void; birds?: { on: boolean; toggle: () => void } }) {
  const [off, setOff] = useState(0);
  const [held, setHeld] = useState(false);
  const live = useRef({ val: value, off: 0, id: -1, y0: 0, raf: 0, t: 0 });
  // While held, keep the unrounded height here so slow pushes near the ground still move.
  if (live.current.id < 0) live.current.val = value;
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => () => cancelAnimationFrame(live.current.raf), []);
  const stops = heightStops(height);
  const name = stops.find((s) => Math.abs(s.v - value) < 0.2)?.name ?? '';
  const tick = (now: number) => {
    const L = live.current;
    const dt = Math.min(0.05, (now - L.t) / 1000);
    L.t = now;
    const v = climb(L.val, -L.off / KNOB_TRAVEL, dt, MIN_EYE, MAX_EYE);
    if (v !== L.val) {
      L.val = v;
      change.current(v);
    }
    L.raf = requestAnimationFrame(tick);
  };
  const end = (e: React.PointerEvent) => {
    const L = live.current;
    if (L.id !== e.pointerId) return;
    L.id = -1;
    L.off = 0;
    cancelAnimationFrame(L.raf);
    setOff(0);
    setHeld(false);
  };
  const step = (dir: 1 | -1) => {
    // The field: one more ▲ from Sky is bird's-eye; ▼ from bird's-eye comes back to Sky.
    if (birds && (birds.on || (dir > 0 && value >= MAX_EYE - 0.15))) {
      if (birds.on === dir < 0) birds.toggle();
      if (birds.on && dir < 0) onChange(MAX_EYE);
      return;
    }
    onChange(nextStop(stops.map((s) => s.v), value, dir));
  };
  return (
    <div className="hstick">
      <button className="hstick-arrow up" aria-label="Next height up" onClick={() => step(1)}>▲</button>
      <div className="hstick-lines" />
      <button className="hstick-arrow down" aria-label="Next height down" onClick={() => step(-1)}>▼</button>
      <div
        className={'hstick-knob' + (held ? ' held' : '')}
        style={{ transform: `translate(-50%, calc(-50% + ${off}px))` }}
        role="slider"
        aria-label="Eye height (drag up or down)"
        aria-valuemin={MIN_EYE}
        aria-valuemax={MAX_EYE}
        aria-valuenow={value}
        onPointerDown={(e) => {
          try {
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          } catch {
            /* pointer already gone */
          }
          const L = live.current;
          L.id = e.pointerId;
          L.y0 = e.clientY;
          L.t = performance.now();
          setHeld(true);
          cancelAnimationFrame(L.raf);
          L.raf = requestAnimationFrame(tick);
        }}
        onPointerMove={(e) => {
          const L = live.current;
          if (L.id !== e.pointerId) return;
          L.off = Math.max(-KNOB_TRAVEL, Math.min(KNOB_TRAVEL, e.clientY - L.y0));
          setOff(L.off);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <b>{value < 10 ? value.toFixed(1) : Math.round(value)} ft</b>
        <span>{held && off < -4 ? '▲ rising' : held && off > 4 ? '▼ lowering' : birds?.on ? 'Overhead' : name || ' '}</span>
      </div>
    </div>
  );
}

/**
 * Player controls, kept out of the way (Goldy wants a clean screen). Two styles, switchable:
 * a bar you hold by its grip and drag anywhere, or a round bubble that opens up (drag the bubble to move it).
 * Where it sits is remembered.
 */
/** The two lean buttons, drawn as curved pills hugging the top of the round move stick. */
function LeanArcs({ lean, disabled, onLean, style }: { lean: -1 | 0 | 1; disabled: boolean; onLean: (dir: -1 | 1) => void; style?: React.CSSProperties }) {
  return (
    <svg className={'lean-arcs' + (disabled ? ' off' : '')} style={style} width={ARC_C * 2} height={ARC_C * 2} viewBox={`0 0 ${ARC_C * 2} ${ARC_C * 2}`}>
      <ArcButton id="lean-left" from={140} to={106} on={lean === -1} name="Lean left" label="‹ Lean" onClick={() => !disabled && onLean(-1)} />
      <ArcButton id="lean-right" from={74} to={40} on={lean === 1} name="Lean right" label="Lean ›" onClick={() => !disabled && onLean(1)} />
    </svg>
  );
}

/**
 * On Shoot's ring: Crouch, and your pods in a round against opponents (tap to pour one in), with the hopper's count inside.
 * Beside Shoot on a sideways screen, and on top on an upright one, clear of the lean buttons.
 * `bare` (iPhone) is only the counts: tap the stick to crouch, and pods load by themselves.
 */
function ShootRing({ bare, down, onCrouch, live, onLoad, style }: { bare: boolean; down: boolean; onCrouch: () => void; live: React.MutableRefObject<(p: Paint | null) => void>; onLoad: () => void; style?: React.CSSProperties }) {
  const [paint, setPaint] = useState<Paint | null>(null);
  live.current = (p) => setPaint(p && { ...p });
  const crouch = down ? 'Stand' : 'Crouch';
  const pods = !paint ? '' : paint.loading ? 'Filling' : `${paint.pods} ${paint.pods === 1 ? 'pod' : 'pods'}`;
  const podLook = (paint?.loading ? ' on' : '') + (paint && !paint.loading && !canLoad(paint) ? ' dim' : '');
  return (
    <svg className="lean-arcs shoot-ring" style={style} width={ARC_C * 2} height={ARC_C * 2} viewBox={`0 0 ${ARC_C * 2} ${ARC_C * 2}`}>
      {!bare && <>
      <ArcButton id="crouch-side" className="side" from={153} to={118} on={down} name={crouch} label={crouch} onClick={onCrouch} />
      <ArcButton id="crouch-top" className="top" from={130} to={104} on={down} name={crouch} label={crouch} onClick={onCrouch} />
      </>}
      {paint && (
        <>
          {!bare && <>
          <ArcButton id="pods-side" className={'side' + podLook} from={215} to={180} on={false} name="Load a pod" label={pods} onClick={onLoad} />
          <ArcButton id="pods-top" className={'top' + podLook} from={75} to={47} on={false} name="Load a pod" label={pods} onClick={onLoad} />
          </>}
          {bare && <text className="hopper-pods" x={ARC_C} y={ARC_C + 74} textAnchor="middle">{pods}</text>}
          <text className={'hopper' + (paint.hopper <= LOW_PAINT ? ' low' : '')} x={ARC_C} y={ARC_C + (bare ? 59 : 66)} textAnchor="middle">
            {paint.hopper}
          </text>
        </>
      )}
    </svg>
  );
}
/** The hopper's count turns yellow with this much left. */
const LOW_PAINT = 40;

/** The curved buttons ride a ring around the stick or Shoot: its middle in the drawing, and its radius. */
const ARC_C = 125;
const ARC_R = 112;

/** One curved button, from one angle to another (degrees, clockwise on screen, so its label reads left to right). */
function ArcButton({ id, from, to, on, name, label, className = '', onClick }: { id: string; from: number; to: number; on: boolean; name: string; label: string; className?: string; onClick: () => void }) {
  const at = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${(ARC_C + ARC_R * Math.cos(a)).toFixed(1)} ${(ARC_C - ARC_R * Math.sin(a)).toFixed(1)}`;
  };
  const d = `M ${at(from)} A ${ARC_R} ${ARC_R} 0 0 1 ${at(to)}`;
  return (
    <g className={`lean-arc ${className}${on ? ' on' : ''}`} role="button" aria-label={name} onClick={onClick}>
      <path id={id} d={d} className="lean-arc-edge" />
      <path d={d} className="lean-arc-fill" />
      <text dy="5.5">
        <textPath href={'#' + id} startOffset="50%" textAnchor="middle">
          {label}
        </textPath>
      </text>
    </g>
  );
}

type Proj = React.MutableRefObject<(x: number, y: number, h: number) => [number, number] | null>;

/**
 * Round buttons around something picked on the field (Goldy, Dec 20, roughs L and M): a dashed ring around it with
 * the blue turn bubble riding the ring (drag it around to turn; with 45° on it clicks onto each 45° mark), plus the
 * other bubbles passed in. The ring follows it on screen every redraw, and while it's being dragged.
 */
function RingBubbles({ at, R, rot, turn, turn45, stops, proj, sync, dirty, children }: {
  /** Where it stands (field feet), read fresh at every redraw. */
  at: () => { x: number; y: number } | null;
  /** Ring size in feet. */
  R: number;
  rot: number;
  /** Turning: the new angle, and whether the finger has let go. Leave out for things that don't turn. */
  turn?: (rot: number, final: boolean) => void;
  turn45: boolean;
  stops?: () => number[];
  proj: Proj;
  sync: React.MutableRefObject<() => void>;
  dirty: React.MutableRefObject<boolean>;
  children?: React.ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const live = useRef({ at, R, rot });
  live.current = { at, R, rot };
  const drag = useRef<null | { id: number; rot0: number; a0: number; sign: 1 | -1; rot: number }>(null);

  // The ring's middle and size on screen, and the screen angle (degrees, clockwise from right) of a facing.
  const ringOf = () => {
    const { at: where, R: r } = live.current;
    const p0 = where();
    if (!p0) return null;
    const c = proj.current(p0.x, p0.y, 0);
    if (!c) return null;
    const angle = (deg: number) => {
      const a = (deg * Math.PI) / 180;
      const p = proj.current(p0.x + Math.cos(a) * r, p0.y + Math.sin(a) * r, 0);
      return p ? (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI : 0;
    };
    let px = 0;
    for (const [dx, dy] of [[r, 0], [0, r]]) {
      const p = proj.current(p0.x + dx, p0.y + dy, 0);
      if (p) px = Math.max(px, Math.hypot(p[0] - c[0], p[1] - c[1]));
    }
    return { c, angle, px: Math.min(150, Math.max(46, px)) };
  };

  sync.current = () => {
    const el = rootRef.current;
    if (!el) return;
    const ring = ringOf();
    if (!ring) {
      el.style.visibility = 'hidden';
      return;
    }
    el.style.visibility = '';
    el.style.left = ring.c[0] + 'px';
    el.style.top = ring.c[1] + 'px';
    el.style.setProperty('--r', ring.px + 'px');
    const place = (q: string, deg: number) => {
      const k = el.querySelector<HTMLElement>(q);
      if (!k) return;
      const r = (deg * Math.PI) / 180;
      k.style.transform = `translate(${Math.cos(r) * ring.px}px, ${Math.sin(r) * ring.px}px)`;
    };
    place('.bb-turn', ring.angle(drag.current?.rot ?? live.current.rot));
    if (turn45) for (let i = 0; i < 8; i++) place(`.bb-mark[data-i="${i}"]`, ring.angle(i * 45));
  };
  useEffect(() => {
    dirty.current = true;
    sync.current();
  });
  useEffect(() => () => {
    sync.current = () => {};
  }, [sync]);

  const fingerAngle = (e: React.PointerEvent, c: [number, number]) => (Math.atan2(e.clientY - c[1], e.clientX - c[0]) * 180) / Math.PI;
  const down = (e: React.PointerEvent) => {
    const ring = ringOf();
    if (!ring) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const r0 = live.current.rot;
    const d = normDeg(ring.angle(r0 + 1) - ring.angle(r0));
    drag.current = { id: e.pointerId, rot0: r0, a0: fingerAngle(e, ring.c), sign: d < 180 ? 1 : -1, rot: r0 };
  };
  const move = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId || !turn) return;
    const ring = ringOf();
    if (!ring) return;
    const rot = magnetTurn(dragTurn(g.rot0, g.a0, fingerAngle(e, ring.c), g.sign), turn45, stops?.() ?? []);
    if (rot !== g.rot) {
      if (turn45 && rot % 45 === 0) click();
      g.rot = rot;
      turn(rot, false);
    }
  };
  const up = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    turn?.(g.rot, true);
  };

  return (
    <div key="bb" ref={rootRef} className="bb">
      <div className="bb-ring" />
      {turn && turn45 && Array.from({ length: 8 }, (_, i) => <i key={i} className="bb-mark" data-i={i} />)}
      {turn && <button className="bb-b bb-turn" aria-label="Drag around to turn" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>↻</button>}
      {children}
    </div>
  );
}

const HAMMER = (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <g transform="rotate(-40 12 12)" fill="currentColor">
      <rect x="5" y="3" width="14" height="6" rx="1.5" />
      <rect x="10.5" y="8" width="3" height="14" rx="1.5" />
    </g>
  </svg>
);

/**
 * The picked bunker's bubbles (Goldy, Dec 20, roughs L and M): turn, red ✕ deletes, the green hammer stakes it down.
 * A staked bunker shows only the yellow hammer, to pull up the stakes. Bunkers that lie down or stand up get a gray
 * bubble for that. Its colors are in the Bunkers card (OwnColors).
 */
function BunkerBubbles({ bunker, bunkers, library, edit, proj, sync, dirty, spot }: {
  bunker: PlacedBunker | null;
  bunkers: PlacedBunker[];
  library: BunkerType[];
  edit: FieldEdit;
  proj: Proj;
  sync: React.MutableRefObject<() => void>;
  dirty: React.MutableRefObject<boolean>;
  spot: React.MutableRefObject<{ id: string; x: number; y: number } | null>;
}) {
  if (!bunker) return <div key="hint" className="v3-edit-hint">Tap a bunker to pick it · drag it to move it</div>;
  const t = typeById(library, bunker.typeId);
  const at = () => {
    const sp = spot.current;
    return sp && sp.id === bunker.id ? sp : bunker;
  };
  const R = (t ? footprintRadius(t, bunker.orientation) : 3) + 1.5;
  const ring = { at, R, rot: bunker.rot, turn45: edit.turn45, proj, sync, dirty };
  if (bunker.set) {
    return (
      <RingBubbles {...ring}>
        <button className="bb-b bb-stake up" onClick={() => edit.onSet(bunker.id, false)} aria-label="Pull up the stakes">
          {HAMMER}
          <span className="bb-lbl">Pull up stakes</span>
        </button>
      </RingBubbles>
    );
  }
  const other = t && t.orientations.length > 1 ? t.orientations.find((o) => o !== bunker.orientation) : undefined;
  return (
    <RingBubbles {...ring} turn={(rot, final) => edit.onChange(bunker.id, { rot }, final)} stops={() => setAngleStops(bunkers, bunker.typeId, bunker.id)}>
      <button className="bb-b bb-del" onClick={() => edit.onRemove(bunker.id)} aria-label="Delete">✕</button>
      <button className="bb-b bb-stake" onClick={() => edit.onSet(bunker.id, true)} aria-label="Stake it down">
        {HAMMER}
        <span className="bb-lbl">Stake Down</span>
      </button>
      {t && other && (
        <button className="bb-b bb-pose" onClick={() => edit.onChange(bunker.id, { orientation: other, rot: turnFor(t, bunker, other) }, true)} aria-label={orientationLabel(t, other)}>
          ⤾<span className="bb-lbl">{orientationLabel(t, other)}</span>
        </button>
      )}
    </RingBubbles>
  );
}

/**
 * A picked opp's bubbles (Goldy, Dec 20: "drag, move, and rotate the opps while in 3d"): drag the opp itself to
 * move it, the blue bubble turns which way it looks (the ring clicks onto 45° marks), red ✕ takes it off the field.
 */
function OppBubbles({ opp, turn45, onTurn, onRemove, onDone, proj, sync, dirty }: {
  opp: Opp;
  turn45: boolean;
  onTurn: (dir: number, final: boolean) => void;
  onRemove: () => void;
  onDone: () => void;
  proj: Proj;
  sync: React.MutableRefObject<() => void>;
  dirty: React.MutableRefObject<boolean>;
}) {
  return (
    <RingBubbles at={() => opp} R={3} rot={opp.dir} turn={onTurn} turn45={turn45} proj={proj} sync={sync} dirty={dirty}>
      <button className="bb-b bb-del" onClick={onRemove} aria-label="Take the opp off">✕</button>
      <button className="bb-b bb-done" onClick={onDone} aria-label="Done">✓<span className="bb-lbl">Done</span></button>
    </RingBubbles>
  );
}

/** The turn that keeps a bunker's long side where it was when it lies down or stands up (Goldy, Dec 20). */
function turnFor(t: BunkerType, b: PlacedBunker, o: Orientation): number {
  const pts = (x: Orientation) => {
    const f = footprint(t, x);
    return f.kind === 'poly' ? f.pts : [];
  };
  return o === b.orientation ? b.rot : keepFacing(b.rot, pts(b.orientation), pts(o));
}
