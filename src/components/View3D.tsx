import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Backdrop, BunkerType, FieldSite, Layout, Mark, MarkLayer, Orientation, PlacedBunker, Settings } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH, LOOK_SPEEDS } from '../lib/types';
import { birdsEyeFrame, type BirdsEyeBand } from '../lib/birdsEye';
import { nearFor } from '../lib/viewDepth';
import type { Kit, LogoPic } from '../lib/logos';
import type { LogoLayer, Wearer } from '../lib/logoPaint';
import { nameFor } from '../lib/nameLabels';
import { WORN_LOGO } from '../lib/wear';
import { addBanners } from '../lib/banners';
import { buildFieldScene, toWorld } from '../lib/scene3d';
import { sunOf } from './SunDial';
import WeatherPanel from './WeatherPanel';
import { makeSolids, pushOut } from '../lib/collide';
import { POSE_CYCLE, POSE_NAME, disposeFigure, eyeFor, makeFigure, type Pose } from '../lib/figure3d';
import { myEye, type OwnEyes } from '../lib/pose';
import { blockersOf } from '../lib/realBlockers';
import { footprintRadius, orientationLabel, palette, typeById } from '../lib/library';
import { keepFacing } from '../lib/orientTurn';
import { GUN_HEIGHT, LAYERS, layerInfo, shows } from '../lib/marks';
import { footprint } from '../lib/library';
import { alignedCrossings, alignedEdges, cornerMarks, magnetSnap, SNAP_FT, normRot, setAngleStops, touchNeighbor } from '../lib/edit';
import { edgeFade, linedUp } from '../lib/linedUp';
import WalkColumn, { OPTIONS, SHOW_LAYERS, WALK_ICON, laneItems, logosItem, nameSideItem, peopleItems, shotItem, simItem } from './WalkColumn';
import ShotPanel from './ShotPanel';
import ShotSimCard, { SimButtons } from './ShotSimCard';
import SimHandles from './SimHandles';
import { aimShot, simShots, type ShotSim, type SimHits } from '../physics/shotSim';
import { setSim, useSim } from '../lib/shotSimStore';
import { makeShotSim3d, type ShotSim3d } from '../lib/shotSim3d';
import { gunFor, lanePaint, laneLook, shooterHeight } from '../lib/laneLook';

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
import { newId } from '../lib/store';
import { FieldModes, UndoCircles } from '../sandbox/FieldChips';
import MarkCard from './MarkCard';
import { startHere, type LaneStart } from '../lanes/lanes';
import { byShown } from '../lib/layerShare';
import { dragTurn, magnetTurn, normDeg } from '../lib/turnHandle';
import { DimButton, useFieldMenuSections } from '../sandbox/FieldMenu';
import { saveFieldView, shrinkView } from '../sandbox/fieldView';
import type { SandboxMode } from '../sandbox/store';
import NippleStick from '../sandbox/NippleStick';
import { sign } from '../lib/invert';
import { click } from '../sandbox/sound';
import { climb, groundDistance, keyClimb, nextStop, pitchFor, TILT_ABOVE } from '../lib/heightStick';
import MiniFrame, { miniOn as miniStartsOn, setMiniOn as keepMiniOn } from './MiniFrame';
import OppPanel, { type OppLook } from './OppPanel';
import { freeColor, type Opp } from '../lib/sight';
import { loadOpps, saveOpps, MAX_OPPS } from '../lib/oppStore';
import { outOf } from '../lib/startBoxes';
import { makeSight3d, type Sight3d } from '../lib/sight3d';
import { paintSight, paintZone } from '../lib/sightPaint';
import { placedOutline } from '../lib/library';
import { Ic } from '../lib/lineIcons';

interface Props {
  layout: Layout;
  library: BunkerType[];
  start: { x: number; y: number };
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  /** Saves a mark drawn while walking the field. */
  onAddMark?: (m: Mark) => void;
  /** Saves a mark whose point was dragged (final = finger lifted). */
  onUpdateMark?: (m: Mark, final: boolean) => void;
  /** Plan: zones and labels go on in 2D, so their + in the menu switches there and starts (Goldy, Dec 22). */
  /** Play's shooting, from where you stand or as a line's shooter. `save`: a shot can be kept. */
  onShoot?: { from: (s: LaneStart) => void; line: (m: Mark) => (() => void) | undefined; save: boolean };
  onFlatAdd?: { zone: () => void; label: () => void };
  /** The picked lane, bounce, or breakout (kept through 2D and 3D), and picking one. */
  pickedMark?: string | null;
  onPickMark?: (id: string | null) => void;
  onDeleteMark?: (id: string) => void;
  /** Asks for a breakout line's name. */
  onNameMark?: (id: string) => void;
  /** A field's Undo and Redo, shown in every mode (Build's come with edit). */
  undo?: FieldEdit['undo'];
  /** Review: view only, with the player. Plan (default): layers editable, no player. */
  review?: boolean;
  /** Where the field is and its match weather (Weather's date and time); without it, the sun is set by hand only. */
  onSite?: (s: FieldSite) => void;
  /** Build: a quick 3D check of the layout. No layers at all (no lanes, bounces, breakouts or bunker names). */
  build?: boolean;
  /** The field: bunkers are placed, dragged, nudged, turned and removed right here, in bird's-eye or walking. */
  edit?: FieldEdit;
  /**
   * The field's Walk: bunkers that aren't set can be grabbed and dragged (Goldy, Dec 13).
   */
  grab?: { onChange: (id: string, patch: Partial<PlacedBunker>, final: boolean) => void };
  /** A quick note is open: a tap on a bunker says the note is about it, and nothing is moved. */
  onTapBunker?: (id: string) => void;
  /** Logos on the bunkers: who wears which, the bunker being picked for, and the menu's tile. */
  logos?: { kit: Kit; worn: Record<string, string>; pics: LogoPic[]; picked: string | null; open: () => void };
  /** The round Undo buttons, and Build, Walk, Plan, and Play. */
  fieldBar: { mode: SandboxMode; onMode: (m: SandboxMode) => void; /** Opens the game (src/play). */ onPlay: () => void };
  /** Extra controls drawn over the view (the field's Bunkers card). */
  children?: React.ReactNode;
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

export default function View3D({ layout, onSite, library, start, settings, onSettings, onAddMark, onUpdateMark, onShoot, onFlatAdd, review = false, build = false, undo: fieldUndo, pickedMark = null, onPickMark, onDeleteMark, onNameMark, edit, grab, onTapBunker, logos, fieldBar, children, spot, slideRef, hereRef, back }: Props) {
  const editRef = useRef(edit);
  editRef.current = edit;
  const grabRef = useRef(grab);
  grabRef.current = grab;
  const tapRef = useRef(onTapBunker);
  tapRef.current = onTapBunker;
  const resyncSolids = useRef<(bunkers: PlacedBunker[]) => void>(() => {});
  /** The field: shows the picked bunker's corner points on the ground (green on a grid crossing). */
  const photoFn = useRef<(bd: Backdrop | null, img: HTMLImageElement | null) => void>(() => {});
  const glowFn = useRef<(id: string | null, at?: { x: number; y: number }, ringOnly?: boolean) => void>(() => {});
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
  /** Just looking (Walk, or a plan someone sent): a tap on a lane's or breakout's point picks it to shoot, and nothing moves. */
  const shootRef = useRef(false);
  shootRef.current = review && !!onShoot;
  const draftRef = useRef<null | { layer: MarkLayer }>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const lookK = useRef(1);
  lookK.current = LOOK_SPEEDS[settings.lookSpeed ?? 'medium'] ?? 1;
  const stickRef = useRef<HTMLDivElement>(null);
  // Bird's-eye keeps the field clear of the joystick (FD-R4): what it covers, measured on resize.
  const bandRef = useRef<BirdsEyeBand>({ top: 0, bottom: 0 });
  const measureBand = () => {
    const host = hostRef.current;
    if (!host) return;
    const box = host.getBoundingClientRect();
    const stick = stickRef.current?.getBoundingClientRect();
    // Sideways (RV2): the joystick and the height stick beside it cover the lower left.
    const hs = host.parentElement?.querySelector('.hstick')?.getBoundingClientRect();
    const shown = [stick, hs].filter((r) => !!r && r.width > 0) as DOMRect[];
    const swapped = shown.length > 0 && shown[0].left > box.left + box.width / 2;
    const cover = !shown.length ? 0 : swapped ? box.right - Math.min(...shown.map((r) => r.left)) : Math.max(...shown.map((r) => r.right)) - box.left;
    const side = cover ? Math.max(0, cover + 8) : 0;
    bandRef.current = {
      top: 0,
      bottom: stick && stick.height ? Math.max(0, box.bottom - stick.top) : 0,
      left: swapped ? 0 : side,
      right: swapped ? side : 0,
    };
  };
  // The joystick can mount after the canvas: measure again after each render, and redraw if it moved.
  useEffect(() => {
    const was = bandRef.current;
    measureBand();
    if (was.top !== bandRef.current.top || was.bottom !== bandRef.current.bottom || was.left !== bandRef.current.left || was.right !== bandRef.current.right) dirtyRef.current = true;
  });
  // Every visit starts at standing eye height.
  const openAt = back ?? spot;
  const walkSpot = openAt?.view === 'walk' ? openAt : null;
  const [eye, setEye] = useState(() => walkSpot?.eye ?? myEye(settings.personHeight, 'standing', settings.ownEyes));
  // A sun placed by hand means you want to see shadows.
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
  const [error, setError] = useState('');

  // Live values read by the render loop.
  const state = useRef({
    // The field opens in bird's-eye over the middle of the field.
    // (Opened from a slide: right where it was taken.)
    pos: walkSpot ? toWorld(walkSpot.x, walkSpot.y) : edit || openAt ? new THREE.Vector3(0, 0, 0) : toWorld(start.x, start.y),
    // Face the far end of the field from where you stand.
    yaw: walkSpot ? (walkSpot.yaw * Math.PI) / 180 : start.x < FIELD_LENGTH / 2 ? -Math.PI / 2 : Math.PI / 2,
    pitch: walkSpot ? (walkSpot.pitch * Math.PI) / 180 : 0,
    eye: walkSpot?.eye ?? myEye(settings.personHeight, 'standing', settings.ownEyes),
    eyeTarget: walkSpot?.eye ?? myEye(settings.personHeight, 'standing', settings.ownEyes),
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
        // The field opened in bird's-eye: come down behind the start box, looking down the field.
        const { x, y } = outOf(layout, 'left', -8);
        s.pos.copy(toWorld(x, y));
        s.yaw = -Math.PI / 2;
        s.pitch = -0.3;
      }
    }
    setBirdsEye(s.birdsEye);
  };
  const shadowFn = useRef<(on: boolean) => void>(() => {});
  const sceneRef = useRef<THREE.Scene | null>(null);
  const logoRef = useRef<LogoLayer | null>(null);
  const logoMat = useRef<THREE.MeshStandardMaterial | null>(null);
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

  // Opps ("opponent paintball player", sight cones): up to five players on the field whose light shows what they see.
  const [opps, setOppsState] = useState<Opp[]>(() => loadOpps(layout.id));
  const [oppsOpen, setOppsOpen] = useState(false);
  // The picked opp on the 3D field (Goldy, Dec 20): its bubbles turn it or take it off; dragging it moves it.
  const [oppPick, setOppPick] = useState<string | null>(null);
  const oppFn = useRef<{ pick: (id: string | null) => void; move: (id: string, x: number, y: number, final: boolean) => void }>({ pick: () => {}, move: () => {} });
  const [playerOpen, setPlayerOpen] = useState(false);
  const [shotOpen, setShotOpen] = useState(false);
  const [oppLook, setOppLookState] = useState(() => (localStorage.getItem('dodgy:opps:look') as OppLook | null) ?? (localStorage.getItem('dodgy:opps:simple') === '1' ? 'simple' : 'colors'));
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
  const oppLookRef = useRef(oppLook);
  oppLookRef.current = oppLook;
  const setOpps = (list: Opp[]) => {
    saveOpps(layout.id, list);
    setOppsState(list);
  };
  const setOppLook = (v: OppLook) => {
    localStorage.setItem('dodgy:opps:look', v);
    setOppLookState(v);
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
  // What they see, painted once per change: in the look picked for the 3D field, and always simple for the
  // minimap (Goldy). Fog and lit ground follow how tall you stand, like the SEES YOU markers, so they paint again for that.
  const sightPic = useRef<{ color: HTMLCanvasElement; simple: HTMLCanvasElement } | null>(null);
  const zoneHead = useRef(0);
  /** Your eyes' height as the opps judge it, to the nearest 3 inches. */
  const myHead = useRef<() => number>(() => 0);
  myHead.current = () => Math.round(Math.min(state.current.eyeTarget, myEye(settings.personHeight, 'standing', settings.ownEyes)) * 4) / 4;
  const repaintSight = () => {
    const pics = (sightPic.current ??= { color: document.createElement('canvas'), simple: document.createElement('canvas') });
    const watched = oppRef.current.some((w) => w.on);
    // Every bunker's real shape in slices, which takes a while, so only when somebody is looking.
    const blockers = watched ? blockersOf(bunkersRef.current, library) : [];
    const look = oppLookRef.current;
    const zone = look === 'fog' || look === 'lit' ? look : undefined;
    paintSight({ simple: pics.simple, color: look === 'colors' ? pics.color : undefined }, oppRef.current, blockers);
    if (zone && watched) paintZone(pics.color, oppRef.current, blockers, (zoneHead.current = myHead.current()));
    sightRef.current?.set(oppRef.current, look === 'simple' ? pics.simple : pics.color, { beam: beamRef.current, blockers, white: look === 'simple', paint: paintRef.current, zone });
    dirtyRef.current = true;
  };
  const oppKey = JSON.stringify(oppList) + oppLook + beam + '|' + paint;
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
  simRef.current = sim;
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
  useEffect(drawSim, [JSON.stringify(sim) + paint, layout.bunkers]);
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
    changeEye(myEye(next.height, pose, settings.ownEyes));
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
    changeEye(myEye(height, next.pose, settings.ownEyes));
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
    // A phone or tablet can take the 3D away while you're in another app. Once it's back, light it and draw it again.
    const cameBack = () => {
      world.relight();
      dirtyRef.current = shadowDirtyRef.current = true;
    };
    renderer.domElement.addEventListener('webglcontextrestored', cameBack);
    const dropBanners = addBanners(world.scene, () => { dirtyRef.current = true; });
    let solids = makeSolids(layout.bunkers, library);
    resyncSolids.current = (bunkers) => {
      solids = makeSolids(bunkers, library);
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
    glowFn.current = (id, at, ringOnly) => {
      glows.clear();
      const b = id ? bunkersRef.current.find((x) => x.id === id) : undefined;
      const t = b && (!b.set || ringOnly) ? typeById(library, b.typeId) : undefined;
      showHalo(b, t, at);
      if (b && t && !ringOnly) {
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
    const drags = new Map<number, { x: number; y: number }>();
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
      if (ph?.adjust) {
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
      // Saying what a note is about: a tap picks, a drag looks around, and nothing on the field moves.
      if (tapRef.current) {
        drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
        capture(e.pointerId);
        return;
      }
      if (grabSim(e)) {
        tapAt = null;
        return;
      }
      // The field: touch a bunker to pick it, and drag it straight away (set bunkers stay put).
      const ed = editRef.current;
      if ((ed || grabRef.current) && drags.size === 0 && !bunkerGrab) {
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
      if (ol.length && drags.size === 0) {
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
      if (!pointGrab && drags.size === 0 && (updateRef.current || shootRef.current)) {
        aim(e);
        const h = gray.intersectObjects(world.handles(), false)[0];
        if (h) {
          const { markId, index } = h.object.userData.handle as { markId: string; index: number };
          const pg = { id: e.pointerId, x: e.clientX, y: e.clientY, markId, index, active: false, timer: 0 };
          const mk = marksRef.current.find((x) => x.id === markId);
          // The picked line's points drag right away; others need a hold; a locked one doesn't move (Goldy, Dec 20).
          if (mk?.locked || !updateRef.current) pg.timer = 0;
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
          // Snap dots only while building (Make), never in Walk (Goldy).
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
      if (s.birdsEye) {
        // Bird's-eye: one finger slides the field under it.
        const k = (2 * birdsEyeFit(el.clientWidth, el.clientHeight, bandRef.current).height * Math.tan((camera.fov * Math.PI) / 360)) / el.clientHeight;
        const by = birdsEyeYaw(camera.aspect);
        const dx = (e.clientX - p.x) * k;
        const dy = (e.clientY - p.y) * k;
        // Screen right = (cos, -sin), screen up = (-sin, -cos) on the ground; the field follows the finger.
        s.pos.x += -Math.cos(by) * dx - Math.sin(by) * dy;
        s.pos.z += Math.sin(by) * dx - Math.cos(by) * dy;
      } else {
        const k = (0.005 * lookK.current) / s.zoom;
        s.yaw -= sign('lookX') * (e.clientX - p.x) * k;
        s.pitch = Math.max(-1.45, Math.min(1.45, s.pitch - sign('lookY') * (e.clientY - p.y) * k));
      }
      drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
      const tp = tapAt;
      tapAt = null;
      if (tp && tp.id === e.pointerId && tapRef.current && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) {
        aim(e);
        const bid = gray.intersectObjects(world.pickables, false)[0]?.object.userData.bunkerId as string | undefined;
        if (bid) tapRef.current(bid);
      }
      if (tp && tp.id === e.pointerId && editRef.current && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) editRef.current.onSelect(null);
      if (tp && tp.id === e.pointerId && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 10) oppFn.current.pick(null);
      if (pointGrab && pointGrab.id === e.pointerId) {
        clearTimeout(pointGrab.timer);
        if (pointGrab.active && pointGrab.last) {
          updateRef.current?.(pointGrab.last, true);
          setBusyRef.current('');
        } else if (Math.hypot(e.clientX - pointGrab.x, e.clientY - pointGrab.y) < 10) {
          // A tap on a line's point picks that line.
          setBusyRef.current('');
          const id = pointGrab.markId;
          if (updateRef.current || marksRef.current.some((m) => m.id === id && m.layer !== 'bounce')) pickMarkRef.current.pick?.(id);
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
    let headNow = 0;
    let headSince = 0;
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
      let mx = s.move.x;
      let my = s.move.y;
      const k = s.keys;
      if (k.has('w') || k.has('arrowup')) my += 1;
      if (k.has('s') || k.has('arrowdown')) my -= 1;
      if (k.has('a') || k.has('arrowleft')) mx -= 1;
      if (k.has('d') || k.has('arrowright')) mx += 1;
      // Hold E to rise and C to sink while walking the layout.
      const kc = keyClimb(k);
      if (kc) {
        if (keyEye < 0) keyEye = s.eyeTarget;
        keyEye = climb(keyEye, kc, dt, MIN_EYE, MAX_EYE);
        changeEyeLive.current(keyEye);
      } else keyEye = -1;
      if (mx || my) {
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
      if (Math.abs(s.eyeTarget - s.eye) > 0.01) s.eye += (s.eyeTarget - s.eye) * Math.min(1, dt * 7);
      else s.eye = s.eyeTarget;
      // Up high, tilt down as you rise so the same spot on the field stays in view (Sky looks down at the field).
      if (s.lookDist) {
        s.pitch = pitchFor(s.eye, s.lookDist);
        if (s.eye === s.eyeTarget) s.lookDist = 0;
      }
      if (s.birdsEye) {
        // Straight above the field, looking down, the length of the field across the screen.
        // On an upright phone the field sits up in the clear band above the joystick (birdsEyeFrame).
        const f = birdsEyeFit(host.clientWidth, host.clientHeight, bandRef.current);
        const by = birdsEyeYaw(camera.aspect);
        camera.position.set(s.pos.x + Math.sin(by) * f.up - Math.cos(by) * f.right, f.height, s.pos.z + Math.cos(by) * f.up + Math.sin(by) * f.right);
        camera.rotation.set(-Math.PI / 2, by, 0);
      } else {
        camera.position.set(s.pos.x, s.eye, s.pos.z);
        camera.rotation.set(s.pitch, s.yaw, 0);
      }
      const near = nearFor(camera.position.y);
      if (camera.near !== near) {
        camera.near = near;
        camera.updateProjectionMatrix();
      }
      // Opps' "can they see you?" markers: worked out again only when you've moved a quarter foot or changed height.
      if (oppRef.current.length) {
        const head = myHead.current();
        const me = { x: s.pos.x + FIELD_LENGTH / 2, y: s.pos.z + FIELD_WIDTH / 2, head };
        const key = `${Math.round(me.x * 4)},${Math.round(me.y * 4)},${Math.round(me.head * 4)}`;
        if (key !== lastSeenKey) {
          lastSeenKey = key;
          sight.setPlayer(me);
          dirtyRef.current = true;
        }
        // Fog and lit ground: painted again once a change of height has settled.
        const l = oppLookRef.current;
        if (head !== headNow) {
          headNow = head;
          headSince = now;
        }
        if ((l === 'fog' || l === 'lit') && head !== zoneHead.current && now - headSince > 200 && oppRef.current.some((w) => w.on)) {
          paintZone(sightPic.current!.color, oppRef.current, blockersOf(bunkersRef.current, library), (zoneHead.current = head));
          sight.zoneChanged();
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
        if (logoRef.current) {
          for (const m of world.pickables) m.updateMatrix();
          logoRef.current.follow();
        }
        sight.lookFrom(cam);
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
      const px = (s.pos.x + FIELD_LENGTH / 2) * k;
      const py = (s.pos.z + FIELD_WIDTH / 2) * k;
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
      // Fields shows each free field's last 3D view, big (Goldy's pick Home-B): keep a small picture of it. While the 3D is gone, it would be black.
      try {
        renderer.render(world.scene, camera);
        const jpeg = renderer.getContext().isContextLost() ? null : shrinkView(renderer.domElement);
        if (jpeg) void saveFieldView(layout.id, jpeg).catch(() => {});
      } catch {
        // No picture this time; Fields shows the drawn field instead.
      }
      shotRef.current = () => null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextrestored', cameBack);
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
      for (const x of [glowGeo, dotGeo, glowOn, dotOff, photoMat, photoMesh.geometry, spotGeo, edgeGeo, spotMat, edgeMat, spotMat.map!, edgeMat.map!]) x.dispose();
      photoMat.map?.dispose();
      sceneRef.current = null;
      sight.dispose();
      sightRef.current = null;
      cancelAnimationFrame(simFrame);
      sim3d.dispose();
      sim3dRef.current = null;
      dropBanners();
      logoRef.current?.dispose();
      logoRef.current = null;
      logoMat.current = null;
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
      const blob = await drawSlide(url, miniOn ? miniRef.current : null, { title, sub, keys, fit: 'fill', spot: hereSpot() });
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
  // Logos on the bunkers. The part that paints them loads with the first one, and never on a field without any.
  const wornNow = useRef(logos);
  wornNow.current = logos;
  const wears = !!logos && Object.keys(logos.worn).length > 0;
  const named = !build && shows(settings, 'names') && layout.bunkers.some((b) => nameFor(b, 1) || nameFor(b, 2));
  const side = settings.nameSide;
  const kit = logos?.kit ?? 'normal';
  useEffect(() => {
    worldRef.current?.setKit(kit !== 'normal', () => (dirtyRef.current = true));
    dirtyRef.current = true;
  }, [kit]);
  useEffect(() => {
    const w = worldRef.current;
    if (!w || (!wears && !named && !logoRef.current)) return;
    let alive = true;
    void import('../lib/logoPaint').then(({ logoLayer }) => {
      const now = wornNow.current;
      if (!alive || worldRef.current !== w) return;
      const worn = !!now && now.kit !== 'normal';
      const vinyl = (logoMat.current ??= new THREE.MeshStandardMaterial({ envMapIntensity: look.envMap }));
      vinyl.color.set(worn ? WORN_LOGO.color : '#fff');
      vinyl.roughness = look.roughness + (worn ? WORN_LOGO.dull : 0);
      logoRef.current ??= logoLayer(w.scene, vinyl, () => (dirtyRef.current = true));
      const list: Wearer[] = [];
      for (const m of w.pickables) {
        const logo = now?.worn[m.userData.bunkerId as string];
        const { b, t } = m.userData.placed as { b: PlacedBunker; t: BunkerType };
        // Each side has the name of the end it looks toward (Goldy's Name-A2), or the one end picked in Show.
        const name = named && t.shape !== 'startbase' && (nameFor(b, 1) || nameFor(b, 2)) ? (end: 1 | 2) => nameFor(b, side === 1 || side === 2 ? side : end).toUpperCase() : undefined;
        if (!logo && !name) continue;
        m.updateMatrix();
        list.push({ t, o: b.orientation, over: !!b.over, logo, name, at: m.matrix });
      }
      void logoRef.current.set(list, now?.pics ?? []);
    }).catch(() => {});
    return () => {
      alive = false;
    };
  }, [logos?.worn, logos?.pics, kit, wears, named, side, layout.bunkers]);
  // The bunker being picked for glows, as a picked one does in Build.
  const logoFor = logos?.picked ?? null;
  useEffect(() => {
    if (logoFor) glowFn.current(logoFor, undefined, true);
    return () => {
      if (logoFor) glowFn.current(null);
    };
  }, [logoFor]);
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
    s.lookDist = Math.max(s.eye, e) > TILT_ABOVE ? groundDistance(s.eye, s.pitch) : 0;
    s.eyeTarget = e;
  };
  changeEyeLive.current = changeEye;

  // Heights changed in the menu's Controls, with the walk still open behind it: go to the one you're setting, to see it.
  // Changing your whole height moves you only if you were at one of its poses.
  const eyesWere = useRef({ h: settings.personHeight, own: settings.ownEyes });
  useEffect(() => {
    const was = eyesWere.current;
    const h = settings.personHeight;
    const own = settings.ownEyes;
    eyesWere.current = { h, own };
    if (h !== person.height) setPerson({ ...person, height: h });
    if (state.current.birdsEye) return;
    const moved = POSE_CYCLE.filter((p) => myEye(h, p, own) !== myEye(was.h, p, was.own));
    const to = moved.length === 1 ? moved[0] : moved.find((p) => Math.abs(myEye(was.h, p, was.own) - state.current.eyeTarget) < 0.1);
    if (to) changeEye(myEye(h, to, own));
  }, [settings.personHeight, settings.ownEyes]);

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
  const oppPanel = oppsOpen ? (
    <OppPanel
      list={opps}
      look={oppLook}
      beam={beam}
      onBeam={setBeam}
      onAdd={addOpp}
      onChange={(id, patch) => setOpps(opps.map((w) => (w.id === id ? { ...w, ...patch } : w)))}
      onMoveHere={(id) => setOpps(opps.map((w) => (w.id === id ? { ...w, ...mySpot() } : w)))}
      onRemove={(id) => setOpps(opps.filter((w) => w.id !== id))}
      onLook={setOppLook}
    />
  ) : null;
  const setShadowsOn = (on: boolean) => {
    setShadows(on);
    shadowFn.current(on);
  };
  const wxPanel = wxOpen ? (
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
  const playerPanel = playerOpen && review ? (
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
              ...(review && !oppsOpen && opps.length === 0 ? [] : [{ key: 'opps', label: 'Opps', icon: WALK_ICON.opp, on: oppsOpen || opps.some((w) => w.on), onClick: () => (setOppsOpen(!oppsOpen), setSimOpen(false), setWxOpen(false), setPlayerOpen(false)) }]),
              ...(review
                ? [{ key: 'player', label: 'Player', icon: WALK_ICON.player, on: playerOpen || person.shown, onClick: () => (setPlayerOpen(!playerOpen), setSimOpen(false), setWxOpen(false), setOppsOpen(false)) }]
                : []),
              miniItem,
              { key: 'slide', label: 'Make slide', icon: WALK_ICON.picture, onClick: () => void takeSlide() }
  ];
  // From where you stand, as your own player. Overhead you don't stand anywhere, and a picked line has its own Shoot.
  const shootItem = onShoot && !build && !birdsEye && !pickedObj && { key: 'add-shoot', label: 'Shoot', icon: WALK_ICON.shoot, onClick: () => onShoot.from(startHere(here().x, here().y, state.current.yaw, opps, onShoot.save)) };
  const logoItems = logos ? [logosItem(wears, () => (setWxOpen(false), setSimOpen(false), setOppsOpen(false), setPlayerOpen(false), logos.open()))] : [];
  // On Fields, Make's view tools go in the one field menu (Goldy's pick Menu-D) instead of a More sheet.
  useFieldMenuSections('make-3d', edit ? [{ title: OPTIONS, items: [birdItem, ...viewItems, ...logoItems], extra: viewExtra, extraName: viewExtraName }] : []);


  return (
    <div className={'view3d' + (settings.swapSticks ? ' swap' : '')}>
      <FieldModes {...fieldBar} />
      <div ref={hostRef} className="view3d-canvas" />
      {error && <div className="overlay-loading">{error}</div>}
      {(edit?.undo ?? fieldUndo) && <UndoCircles undo={(edit?.undo ?? fieldUndo)!} />}
      {edit && (
        <div className="fm-plan">
          <DimButton is3d={!birdsEye} onSwitch={toggleBirdsEye} label={birdsEye ? 'Walk view (3D)' : 'Overhead View (2D)'} />
        </div>
      )}

      <div ref={stickRef} className="stick">
        <span className="stick-arrow up"><Ic n="triUp" /></span>
        <span className="stick-arrow down"><Ic n="triDown" /></span>
        <span className="stick-arrow left"><Ic n="prev" /></span>
        <span className="stick-arrow right"><Ic n="play" /></span>
        <NippleStick onMove={(x, y) => (state.current.move = { x: x * sign('moveX'), y: y * sign('moveY') })} onEnd={() => (state.current.move = { x: 0, y: 0 })} />
        <span className="stick-label">Move</span>
      </div>

      <HeightStick value={edit && birdsEye ? MAX_EYE : eye} height={person.height} own={settings.ownEyes} onChange={changeEye} birds={edit ? { on: birdsEye, toggle: toggleBirdsEye } : undefined} />
      {sim && !build && !edit && (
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
      <MiniFrame hidden={!miniOn}>
        <canvas ref={miniRef} />
      </MiniFrame>
      <SlideTray left={settings.swapSticks} />
      {!edit && <WalkColumn
        sections={[
          {
            title: SHOW_LAYERS,
            items: build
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
            extra: shotOpen && !build ? (
              <ShotPanel settings={settings} onSettings={onSettings} />
            ) : null,
            extraName: 'shot',
          },
          {
            title: 'Draw',
            items: build || !onAddMark || draft || review
              ? []
              : [...LAYERS.map((l) => ({ key: 'add-' + l.id, label: SHORT_ONE[l.id], icon: WALK_ICON.plus(l.color), onClick: () => startMark(l.id) })), ...(shootItem ? [shootItem] : [])],
            adds: onFlatAdd && [
              { key: 'add-zone', label: '+ Zone', icon: null, onClick: onFlatAdd.zone },
              { key: 'add-names', label: '+ Label', icon: null, onClick: onFlatAdd.label },
            ],
          },
          {
            title: OPTIONS,
            items: [
              birdItem,
              ...viewItems.filter((i) => i.key !== 'minimap' || build),
              ...(review && shootItem ? [{ ...shootItem, key: 'shoot' }] : []),
              ...(SHOT_SIM && !build ? [simItem(simOpen, !!sim, toggleSim)] : []),
              ...logoItems,
            ],
            card: simOpen && sim && !build ? {
              body: <ShotSimCard sim={sim} paint={paint} hits={simHits} onClose={() => setSimOpen(false)} onChange={(s) => setSim(layout.id, s)} />,
              below: <SimButtons onStartHere={startSimHere} onRemove={() => (setSim(layout.id, null), setSimOpen(false))} />,
            } : undefined,
            extra: viewExtra,
            extraName: viewExtraName,
          },
        ]}
        where="3d"
      />}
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
      {review && pickedObj && (
        <MarkCard m={pickedObj} layout={layout} library={library} gun={gunFor(shooterHeight(settings))} onShoot={onShoot?.line(pickedObj)} onClose={() => onPickMark?.(null)} />
      )}
      {!draft && !build && !review && pickedObj && (
        <MarkCard
          onShoot={onShoot?.line(pickedObj)}
          m={pickedObj}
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
          onName={pickedObj.layer === 'breakout' && !pickedObj.locked && onNameMark ? () => onNameMark(pickedObj.id) : undefined}
        />
      )}
      {busy && <div className="v3-toast">{busy}</div>}
      {!edit && <div className="v3-hint">{person.shown ? 'Drag the player to move them · hold on them to change pose' : (!build && (shown.bounce || shown.lane || shown.breakout) ? 'Hold a point on a lane or bounce, then drag to move it · ' : '') + 'Drag to look around · tap the map to jump'}</div>}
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
function heightStops(h: number, own?: OwnEyes): Array<{ v: number; name: string }> {
  // Your own heights can put a kneel above a crouch, and the taps go by height.
  return [
    { v: myEye(h, 'prone', own), name: 'Prone' },
    { v: myEye(h, 'kneeling', own), name: 'Kneel' },
    { v: myEye(h, 'crouch', own), name: 'Crouch' },
    { v: myEye(h, 'standing', own), name: 'Stand' },
    { v: 20, name: '' },
    { v: 50, name: '' },
    { v: MAX_EYE, name: 'Sky' },
  ].sort((a, b) => a.v - b.v);
}

/** How far the knob can travel from the middle, in px. */
const KNOB_TRAVEL = 44;

/**
 * Height stick, styled like the Move stick (Goldy, Dec 13). Tap ▲ or ▼ for the next stop.
 * Drag the middle label up or down to rise or sink: further = faster; it springs back to the middle on let go.
 */
function HeightStick({ value, height, own, onChange, birds }: { value: number; height: number; own?: OwnEyes; onChange: (v: number) => void; birds?: { on: boolean; toggle: () => void } }) {
  const [off, setOff] = useState(0);
  const [held, setHeld] = useState(false);
  const live = useRef({ val: value, off: 0, id: -1, y0: 0, raf: 0, t: 0 });
  // While held, keep the unrounded height here so slow pushes near the ground still move.
  if (live.current.id < 0) live.current.val = value;
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => () => cancelAnimationFrame(live.current.raf), []);
  const stops = heightStops(height, own);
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
      <button className="hstick-arrow up" aria-label="Next height up" onClick={() => step(1)}><Ic n="triUp" /></button>
      <div className="hstick-lines" />
      <button className="hstick-arrow down" aria-label="Next height down" onClick={() => step(-1)}><Ic n="triDown" /></button>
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
        <span>{held && off < -4 ? <><Ic n="triUp" /> rising</> : held && off > 4 ? <><Ic n="triDown" /> lowering</> : birds?.on ? 'Overhead' : name || ' '}</span>
      </div>
    </div>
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
      {turn && <button className="bb-b bb-turn" aria-label="Drag around to turn" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><Ic n="turn" /></button>}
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
      <button className="bb-b bb-del" onClick={() => edit.onRemove(bunker.id)} aria-label="Delete"><Ic n="cross" /></button>
      <button className="bb-b bb-stake" onClick={() => edit.onSet(bunker.id, true)} aria-label="Stake it down">
        {HAMMER}
        <span className="bb-lbl">Stake Down</span>
      </button>
      {t && other && (
        <button className="bb-b bb-pose" onClick={() => edit.onChange(bunker.id, { orientation: other, rot: turnFor(t, bunker, other) }, true)} aria-label={orientationLabel(t, other)}>
          <Ic n="turn" /><span className="bb-lbl">{orientationLabel(t, other)}</span>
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
      <button className="bb-b bb-del" onClick={onRemove} aria-label="Take the opp off"><Ic n="cross" /></button>
      <button className="bb-b bb-done" onClick={onDone} aria-label="Done"><Ic n="check" /><span className="bb-lbl">Done</span></button>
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
