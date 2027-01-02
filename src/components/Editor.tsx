import { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Backdrop, BunkerType, EventInfo, Layout, Mark, MarkLayer, NoteAbout, PlacedBunker, Settings, Zone } from '../lib/types';
import { FIELD_LENGTH } from '../lib/types';
import { dropPhoto, loadLayout, loadPhoto, newId, readPhotoFile, requestPersistence, saveLayout, savePhoto } from '../lib/store';
import { makeSaver } from '../lib/saveSoon';
import { NOT_SAVED, notSaved } from '../lib/notSaved';
import { wouldLose } from '../lib/wouldLose';
import PhotoLineUp, { exactBackdrop, fittedBackdrop } from './PhotoPanel';
import { cropNxlMap, isNxlMap, NXL_2026, picUrl, readMap, saveFieldPic, type FieldPic } from '../lib/fieldMaps';
import { fixOldNxl } from '../lib/nxlFit';
import { NxlLayouts, SavedFields } from './FieldPics';
import { displayName, isSolid, NXL_BLUE, NXL_RED, palette, SOLID_GRAY, footprintRadius, typeById } from '../lib/library';
import { inPicker, pickerSort } from '../lib/kit';
import { unmirror } from '../lib/turnHandle';
import { endsOnCancel, type TrayDrag } from '../lib/trayDrag';
import { freeSpot, makeBunker, removeBunker, SNAP_FT, updateBunker } from '../lib/edit';
import { dataUrlToFile, layersFile, layersFromText, layoutFile, layoutToCode, safeFileName, shareFiles, shareLayoutFile } from '../lib/share';
import { creditMarks, mergedText, mergeMarks, timedMarks } from '../lib/layerShare';
import { LAYERS, formatDates, layerShown, marksOf, pathToMark, shows } from '../lib/marks';
import { framePicture } from '../lib/picture';
import FieldCanvas, { centroid, standsOnEnd, type FieldApi, type Selection } from './FieldCanvas';
import BunkerIcon from './BunkerIcon';
import { bunkerIcons, cachedBunkerIcons } from '../lib/iconCache';
import { Confirm, Sheet, TextPrompt, Toast } from './Sheet';
import { sunOf } from './SunDial';
import WeatherPanel from './WeatherPanel';
import { useGuidePage } from './Guide';
import WalkColumn, { OPTIONS, SHOW_LAYERS, WALK_ICON, laneItems, logosItem, nameFlipItem, peopleItems, nameSideItem, shotItem, simItem, slideItem, type WalkSection } from './WalkColumn';
import ShotPanel from './ShotPanel';
import ShotSimCard, { SimButtons } from './ShotSimCard';
import { setSim, useSim } from '../lib/shotSimStore';
import { firstShot, hits2d } from '../lib/shotSim2d';
import { loadBlockers, useBlockers } from '../lib/useBlockers';
import { gunFor, lanePaint, shooterHeight } from '../lib/laneLook';
import { codesOn, pickedName, plainNames, setPub, twoLines } from '../lib/publicNames';
import PublicName from './PublicName';
import NameCard from './NameCard';
import NameControls, { NameSideChips } from './NameControls';
import type { Named } from '../lib/nameLabels';
import FloatCard from './FloatCard';
import BunkerCard from './BunkerCard';
import { drawSlide } from '../slides/draw';
import { slideHeading, slideKeys } from '../slides/info';
import { addSlide, slideFiles, useSlides } from '../slides/store';
import { layoutKey, spotLink, spotWords, type Spot } from '../slides/spot';
import SlideTray from '../slides/SlideTray';

/** Short names for the walk column's tiles. */
/** A new field picture starts this see-through (Goldy's preferred level), so there's one less step. */
const START_FADE = 0.69;
// Goldy's layer names (Dec 19): Bounce Shots, Shooting Lanes, and Breakout Plan.
const SHORT: Record<string, string> = { bounce: 'Bounce Shots', lane: 'Shooting Lanes', breakout: 'Breakout Plan' };
const SHORT_ONE: Record<string, string> = { bounce: '+ Bounce', lane: '+ Lane', breakout: '+ Breakout' };
import { aboutNow, aboutOf, aboutText, noteDots, withNote } from '../notes/about';
import { openNote, setAbout, useNoteBox, useNoteDots, useNotesHere, type NotesHere } from '../notes/box';
import { useTeamSync } from '../lib/useTeamSync';
import { heights2D } from '../lib/bounce';

const View3D = lazy(() => import('./View3D'));
// Field Day has no notes list and no saved breakouts screen, so it never carries these.
const NotesSheet = import.meta.env.MODE === 'field' ? null : lazy(() => import('../notes/NotesSheet'));
const NoteFiles = import.meta.env.MODE === 'field' ? null : lazy(() => import('../notes/NoteFiles'));
const BreakoutEditor = import.meta.env.MODE === 'field' ? null : lazy(() => import('../track/BreakoutEditor'));
const ourBreakouts = import.meta.env.MODE === 'field' ? null : (id: string) => import('../track/ours').then((t) => t.loadOurs(id));
// Only the small frame around the game. Waiting for it as a lazy part held Play back 0.3 s; the game itself loads in the frame.
import { outOf } from '../lib/startBoxes';
import PlayGame, { type ShootLane } from '../play/PlayGame';
import { shotMark, startOn, type LaneShot, type LaneStart } from '../lanes/lanes';
import { loadOpps } from '../lib/oppStore';
import type { GoTo } from '../play/setup';
import OwnColors from './OwnColors';
import type { FieldEdit, FieldEditApi } from './View3D';
import { FieldModes, UndoCircles, type FieldList } from '../sandbox/FieldChips';
import { FieldMenu, FieldMenuContext, makeFieldMenuStore } from '../sandbox/FieldMenu';
import { liveFields } from '../sandbox/fieldMenuStore';
import RemoveConfirm from '../sandbox/RemoveConfirm';
import { removeWords } from '../sandbox/removeWords';
import { APP_NAME, SEND_LAYERS, SHOOT, SHOT_DYNAMICS, SHOT_SIM, SLIDE, SOLO, WALK_3D, WEATHER } from '../lib/solo';
import { PLAN_BREAKOUT } from '../track/store';
import type { Breakout } from '../track/types';
import { DM_ICON, DodgyNavContext, closeDodgyMenu, type PageItem } from './DodgyMenu';
import { fieldLocked, lockMessage } from '../lib/fieldLock';
import type { SandboxMode } from '../sandbox/store';
import MarkCard from './MarkCard';
import { Ic } from '../lib/lineIcons';
import { useLogos } from './useLogos';
import { logosPage, type LogosAt } from './LogosPanel';
import type { LogoPicks } from '../lib/logos';

type Snapshot = Pick<Layout, 'bunkers' | 'zones' | 'marks'>;
/** A step back is the field, or only which logos its bunkers wear (they aren't in the layout). */
type Step = Snapshot | { logos: LogoPicks };
/** A layout after a change, its changed lines with the time, so a file sent later knows which is newer. */
const timed = (before: Layout | null, l: Layout): Layout => (before?.id === l.id && l.marks !== before.marks ? { ...l, marks: timedMarks(before.marks, l.marks) } : l);

const snap = (l: Layout): Snapshot => ({ bunkers: l.bunkers, zones: l.zones, marks: l.marks });
/** The folded Bunkers chip shows these three (Goldy: Can, Dorito, Mini wedge). */
const CHIP_BUNKERS = ['can', 'dorito', 'wedge'];
const SHOW_SWATCH = { zones: '#5cb8ff', names: '#ffffff' };
const ZONE_COLORS = ['#ffd24a', '#4ad7ff', '#ff6b9a', '#9bff6b', '#c49bff'];

interface Props {
  layoutId: string;
  library: BunkerType[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  onBack: () => void;
  /** Open in the field walk (true) or the layout editor (false). Unset = walk if the layout has bunkers. */
  walk?: boolean;
  /** Review: view only (players). Layers can be shown or hidden, nothing can be changed. */
  review?: boolean;
  /** Build, Walk, or Plan was opened from here. Called once for each change. */
  onMode?: (m: SandboxMode) => void;
  /** Build, Walk, Plan, and Play, with the one field menu: what it lists, and what it can do to this field. */
  sandbox: FieldList;
  /** Opened from a slide (Slide-A): start on the spot it was taken from. */
  spot?: Spot;
  /** Opens straight into the game (a Play button in Fields). */
  play?: boolean;
}

const NO_BUNKERS: PlacedBunker[] = [];

/** Save or send's names. Field Day's are for someone who has never seen it (Goldy, Jan 2), and its field goes on its own when there are no pictures. */
const SEND = SOLO
  ? {
      file: 'Save a copy',
      fileIs: "A file that's yours for good. Open it again with New field, then Import.",
      slide: 'Take a picture',
      pack: 'Send it all to a friend',
      packIs: 'The field and your pictures, to open in Field Day',
      packNone: 'The field, to open in Field Day',
      packSent: 'Sent',
      packSaved: 'Saved',
    }
  : {
      file: 'Save to Files',
      fileIs: 'A copy that stays on this device for good, or send it. Open it again with New field › Import.',
      slide: 'Take a slide',
      pack: 'Send a pack',
      packIs: 'Your slides plus the layout, for teammates',
      packNone: 'Take a slide first',
      packSent: 'Pack sent',
      packSaved: 'Pack saved',
    };

export default function Editor({ layoutId, library, settings, onSettings, onBack, walk: walkProp, review = false, onMode, sandbox, spot, play }: Props) {
  const [layout, setLayout] = useState<Layout | null>(null);
  /** An event's field, on the Fields screen or an event page: it locks once saved. */
  const eventField = !!sandbox.event;
  // Two sections: the editor builds the layout; the field walk locks the bunkers and has the walk tools.
  const [walk, setWalkState] = useState<boolean | null>(walkProp ?? null);
  /** Weather (list build A3, with the sun and shadows in it), opened inside the Options card. */
  const [wxOpen, setWxOpen] = useState(false);
  const [shotOpen, setShotOpen] = useState(false);
  const savedSim = useSim(layoutId);
  const sim = SHOT_SIM ? savedSim : null;
  const [simOpen, setSimOpen] = useState(false);
  /** Fields step 2: an event's saved field is locked; "Unlock to fix" opens Build for this visit only. */
  const [unlocked, setUnlocked] = useState(false);
  const [asking, setAsking] = useState(false);
  /** The breakout that's open (Goldy, Dec 22): the one drawn here, or one saved with this field. */
  const [playing, setPlaying] = useState<string | null>(null);
  const [savedBreakouts, setSavedBreakouts] = useState<Breakout[]>([]);
  useEffect(() => {
    if (!playing) void ourBreakouts?.(layoutId).then(setSavedBreakouts).catch(() => {});
  }, [layoutId, playing]);
  // Plan: naming bunkers (bunker names are a layer, like lanes and breakouts).
  const [naming, setNaming] = useState(false);
  // Naming: the names strangers see, instead of our codes (Goldy's pick SN-C1).
  const [pubOn, setPubOn] = useState(false);
  const pub = naming && pubOn;
  const pubNames = useMemo(() => {
    if (!pub || !layout) return undefined;
    const plain = plainNames(layout.bunkers);
    const codes = codesOn(layout);
    return new Map(layout.bunkers.flatMap((b) => {
      const picked = pickedName(b, codes);
      const text = picked ?? plain.get(b.id);
      return text ? [[b.id, { text: twoLines(text), picked: !!picked, plain: plain.get(b.id) ?? '' }] as const] : [];
    }));
  }, [pub, layout]);
  /** Play is open over the field (src/play). */
  const [game, setGame] = useState(!!play);
  /** Shooting a lane instead of playing (src/lanes). */
  const [shooting, setShooting] = useState<ShootLane>();
  /** Where you stood in 3D when Play opened, to come back to. */
  const [back, setBack] = useState<Spot>();
  const here3d = useRef<null | (() => Spot)>(null);
  // The view reads it as it opens. After that, 3D opens where it always does.
  useEffect(() => {
    if (!game) setBack(undefined);
  }, [game]);
  const [selected, setSelected] = useState<Selection>(null);
  /** Plan and Review: the bunker whose card is open (hold a bunker). */
  const [cardId, setCardId] = useState<string | null>(null);
  const [mode, setMode] = useState<'edit' | 'zone' | 'mark'>('edit');
  const [sight, setSight] = useState<{ x: number; y: number } | null>(null);
  const [markLayer, setMarkLayer] = useState<MarkLayer>('lane');
  const [past, setPast] = useState<Step[]>([]);
  const [future, setFuture] = useState<Step[]>([]);
  const logos = useLogos(layout, settings.viewStyle, (was) => {
    typing.current = '';
    setPast((s) => [...s.slice(-99), { logos: was }]);
    setFuture([]);
  });
  /** The Logos page of the field menu, while it's open. */
  const [logosAt, setLogosAt] = useState<LogosAt | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<null | { kind: 'rename' } | { kind: 'remove' } | { kind: 'zoneName'; points: number[] } | { kind: 'markName'; id: string } | { kind: 'myName' }>(null);
  // Fields' one menu (Menu-D) gathers the open view's options here.
  const [fieldMenu] = useState(makeFieldMenuStore);
  const [menu, setMenu] = useState<null | 'event' | 'export' | 'notes' | 'nxl' | 'saved' | 'breakouts'>(null);
  const notes = layout?.notes ?? [];
  const box = useNoteBox();
  const noting = box.open && !SOLO;
  const showDots = useNoteDots();
  /** Filled in below, once the layout is here. */
  const hereRef = useRef<NotesHere | null>(null);
  hereRef.current = null;
  useNotesHere(() => hereRef.current);
  const openNotes = notes.filter((n) => !n.done).length;
  const [view3d, setView3d] = useState<null | { x: number; y: number }>((spot && spot.view !== 'flat') ? { x: 12, y: 60 } : null);
  /** The slide's spot, used once: closing 3D and coming back starts the usual way. */
  const [fromSlide] = useState(spot && spot.view !== 'flat' ? spot : undefined);
  /** The 3D view's own "take a slide", for Save or send (Slide-A). */
  const slide3d = useRef<null | (() => Promise<void>)>(null);
  const slideCount = useSlides().length;
  const [ghost, setGhost] = useState<null | { typeId: string; x: number; y: number }>(null);
  const [icons, setIcons] = useState<Record<string, string>>(() => cachedBunkerIcons(library) ?? {});
  const fieldRef = useRef<FieldApi>(null);
  /** Build has no flat field. It's put in behind the 3D only while its picture is made. */
  const [flat, setFlat] = useState(false);
  /** The field's 3D view: where the middle of the screen and a finger land on the field. */
  const api3d = useRef<FieldEditApi | null>(null);
  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const dragStartSnap = useRef<Snapshot | null>(null);
  const toastTimer = useRef<number>(0);

  // Cartoon 3D pictures for the sidebar, drawn once the editor is up.
  useEffect(() => {
    let alive = true;
    const h = window.setTimeout(() => {
      void bunkerIcons(library)
        .then((r) => alive && setIcons(r))
        .catch(() => {});
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(h);
    };
  }, [library, palette.body, palette.cap]);

  // Saves the field a moment after each change (see the auto-save below).
  /** The last save didn't land, which almost always means the device is full. It's said until one does. */
  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => {
    wouldLose('unsaved field', unsaved);
    return () => wouldLose('unsaved field', false);
  }, [unsaved]);
  const store = useCallback(async (l: Layout): Promise<boolean> => {
    const ok = await saveLayout(l).then(() => true, () => false);
    setUnsaved(!ok);
    return ok;
  }, []);
  const saver = useMemo(() => makeSaver(store), [store]);
  useEffect(() => {
    // Switching fields saves the one being left first.
    saver.now();
    void loadLayout(layoutId).then((l) => {
      setLayout(l ?? null);
      if (!l) return;
      if (WALK_3D && review && !spot) setView3d(outOf(l, 'left', 12));
      // A locked field asked to open in Build opens in Plan, with the unlock question on top.
      const locked = fieldLocked(l) && eventField;
      setWalkState((w) => {
        const to = w ?? l.bunkers.length > 0;
        if (!to && locked) {
          setAsking(true);
          return true;
        }
        return to;
      });
    });
  }, [layoutId]);

  // The field photo, read from this iPad once per photo.
  const photoId = layout?.backdrop?.photo;
  useEffect(() => {
    setPhotoImg(null);
    if (!photoId) return;
    let alive = true;
    void loadPhoto(photoId).then((url) => {
      if (!url || !alive) return;
      const img = new Image();
      img.onload = () => alive && setPhotoImg(img);
      img.src = url;
    });
    return () => {
      alive = false;
    };
  }, [photoId]);

  // Auto-save quietly on every change, so nothing is lost if Safari closes. Leaving the field, or the app going
  // to the background, saves the last change right away (src/lib/saveSoon.ts).
  useEffect(() => {
    if (layout) saver.later(layout);
  }, [layout, saver]);
  useEffect(() => {
    const hidden = () => document.visibilityState === 'hidden' && saver.now();
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pagehide', saver.now);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pagehide', saver.now);
      saver.now();
    };
  }, [saver]);
  // Once a field has bunkers, ask the device to keep this app's saved data even when space runs low.
  const hasBunkers = !!layout && layout.bunkers.length > 0;
  useEffect(() => {
    if (hasBunkers) void requestPersistence();
  }, [hasBunkers]);

  const flash = (text: string, ms = 2200) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  };

  // The newest layout, so changes made in quick succession never work on stale data.
  const layoutRef = useRef<Layout | null>(null);
  layoutRef.current = layout;
  const put = (to: Layout) => {
    const l = timed(layoutRef.current, to);
    layoutRef.current = l;
    setLayout(l);
  };

  // Online mode: team notes from teammates arrive on their own (no Undo step for those).
  const sync = useTeamSync(layout, settings, (fn) => {
    const l = layoutRef.current;
    if (!l) return;
    const before = l.notes ?? [];
    const notes = fn(before);
    if (notes !== before) put({ ...l, notes });
  });

  /** The name being typed: all of it is one Undo step, until something else changes or gets picked. */
  const typing = useRef('');
  useEffect(() => {
    typing.current = '';
  }, [selected]);

  /** Apply a change and remember the previous state for Undo. */
  const commit = useCallback((fn: (l: Layout) => Layout, before?: Snapshot) => {
    const l = layoutRef.current;
    if (!l) return;
    const next = fn(l);
    if (next === l && !before) return;
    typing.current = '';
    setPast((p) => [...p.slice(-99), before ?? snap(l)]);
    setFuture([]);
    put({ ...next, updatedAt: Date.now() });
  }, []);

  /** Live change during a drag: no Undo step until the finger lifts. */
  const live = useCallback((fn: (l: Layout) => Layout) => {
    const l = layoutRef.current;
    if (!l) return;
    if (!dragStartSnap.current) dragStartSnap.current = snap(l);
    put(fn(l));
  }, []);

  const finishLive = useCallback((fn: (l: Layout) => Layout) => {
    const before = dragStartSnap.current ?? undefined;
    dragStartSnap.current = null;
    commit(fn, before);
  }, [commit]);

  const undo = () => {
    if (!layout || past.length === 0) return;
    typing.current = '';
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    if ('logos' in prev) {
      const now = logos.now.current;
      setFuture((f) => [{ logos: now }, ...f]);
      return logos.put(prev.logos);
    }
    setFuture((f) => [snap(layout), ...f]);
    setLayout(timed(layout, { ...layout, ...prev, updatedAt: Date.now() }));
    setSelected(null);
  };
  const redo = () => {
    if (!layout || future.length === 0) return;
    typing.current = '';
    const nxt = future[0];
    setFuture((f) => f.slice(1));
    if ('logos' in nxt) {
      const now = logos.now.current;
      setPast((p) => [...p, { logos: now }]);
      return logos.put(nxt.logos);
    }
    setPast((p) => [...p, snap(layout)]);
    setLayout(timed(layout, { ...layout, ...nxt, updatedAt: Date.now() }));
    setSelected(null);
  };

  const onBunkerChange = useCallback(
    (id: string, patch: Partial<PlacedBunker>, final: boolean) => {
      const fn = (l: Layout) => updateBunker(l, id, patch, settings.mirror);
      if (final) finishLive(fn);
      else live(fn);
    },
    [settings.mirror, live, finishLive],
  );

  const onZoneMove = useCallback(
    (id: string, points: number[], final: boolean) => {
      const fn = (l: Layout) => ({ ...l, zones: l.zones.map((z) => (z.id === id ? { ...z, points } : z)) });
      if (final) finishLive(fn);
      else live(fn);
    },
    [live, finishLive],
  );

  const addBunker = (type: BunkerType, x: number, y: number) => {
    // Lying down whenever a bunker can lie down (Goldy, Dec 13: upright ones are seldom used).
    const made = makeBunker(type.orientations.includes('lying') ? { ...type, orientations: ['lying', ...type.orientations.filter((o) => o !== 'lying')] } : type, x, y, settings);
    commit((l) => ({ ...l, bunkers: [...l.bunkers, ...made] }));
    setSelected({ kind: 'bunker', id: made[0].id });
    setMode('edit');
  };

  // ---- Tray: tap to add in the middle of the view, or drag a bunker onto the field ----
  const trayDrag = useRef<TrayDrag | null>(null);
  const onTrayDown = (e: React.PointerEvent, typeId: string) => {
    trayDrag.current = { typeId, sx: e.clientX, sy: e.clientY, active: false, id: e.pointerId };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = trayDrag.current;
      if (!d || e.pointerId !== d.id) return;
      if (!d.active && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 10) d.active = true;
      if (d.active) setGhost({ typeId: d.typeId, x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      const d = trayDrag.current;
      if (!d || e.pointerId !== d.id) return;
      trayDrag.current = null;
      setGhost(null);
      const type = typeById(library, d.typeId);
      if (!type) return;
      if (d.active) {
        // Let go over a menu card or chip: no bunker (it was a slip, not a drop on the field).
        if ((document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('.fc')) return;
        const p = api3d.current?.toField(e.clientX, e.clientY);
        if (p && p[0] >= 0 && p[0] <= FIELD_LENGTH) addBunker(type, p[0], p[1]);
      } else {
        const c = api3d.current?.center() ?? [FIELD_LENGTH / 4, 60];
        const cur = layoutRef.current;
        const [fx, fy] = cur ? freeSpot(cur, library, type, c[0], c[1], settings.snap ? SNAP_FT : 5) : c;
        addBunker(type, fx, fy);
      }
    };
    const cancel = (e: PointerEvent) => {
      if (!endsOnCancel(trayDrag.current, e.pointerId)) return;
      trayDrag.current = null;
      setGhost(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  });

  /** Plan's drawn breakouts, played on their own screen, and the saved ones, which may have come with a team plan. */
  const hasDrawn = !!layout && marksOf(layout).some((m) => m.layer === 'breakout' && m.points.length >= 4);
  const playDrawn = () => void (layout && store(layout).then((ok) => ok && setPlaying(PLAN_BREAKOUT + layout.id)));
  const playBreakouts: PageItem | null = !walk
    ? null
    : savedBreakouts.length
      ? { key: 'play', label: 'Breakouts', icon: DM_ICON.play, onClick: () => setMenu('breakouts'), page: true }
      : hasDrawn
        ? { key: 'play', label: 'Play breakouts', icon: DM_ICON.play, onClick: playDrawn }
        : null;
  useGuidePage('sandbox');

  // What the bunkers block for the 2D shot simulator.
  const simBlockers = useBlockers(layout?.bunkers ?? NO_BUNKERS, library, !!sim && !view3d);
  if (!layout) {
    return (
      <div className="loading">
        <p>Loading layout…</p>
        <button className="btn" onClick={onBack}>Back</button>
      </div>
    );
  }

  const selBunker = selected?.kind === 'bunker' ? layout.bunkers.find((b) => b.id === selected.id) : undefined;
  const selType = selBunker ? typeById(library, selBunker.typeId) : undefined;
  const selZone = selected?.kind === 'zone' ? layout.zones.find((z) => z.id === selected.id) : undefined;
  const selMark = selected?.kind === 'mark' ? marksOf(layout).find((m) => m.id === selected.id) : undefined;

  const onMarkDrawn = (layer: MarkLayer, pts: number[]) => {
    const m = pathToMark(layer, pts, newId());
    if (!m) {
      flash('Drag a little farther to draw it');
      return;
    }
    const heights = heights2D(m, layout, library);
    commit((l) => ({ ...l, marks: [...marksOf(l), heights ? { ...m, heights } : m] }));
    // On a field, a new line stays picked to adjust (in 2D or 3D) until Set or + New (Goldy, Dec 20).
    setSelected({ kind: 'mark', id: m.id });
    setMode('edit');
  };

  const onMarkMove = (id: string, points: number[], final: boolean) => {
    const fn = (l: Layout) => ({
      ...l,
      marks: marksOf(l).map((m) => {
        if (m.id !== id) return m;
        const moved = { ...m, points };
        const heights = heights2D(moved, l, library, m);
        return heights ? { ...moved, heights } : moved;
      }),
    });
    if (final) finishLive(fn);
    else live(fn);
  };

  /** A whole mark changed in place (its height sliders, or a point dragged in 3D); one Undo step when final. */
  const changeMark = (m: Mark, final: boolean) => {
    const fn = (l: Layout) => ({ ...l, marks: marksOf(l).map((x) => (x.id === m.id ? m : x)) });
    if (final) finishLive(fn);
    else live(fn);
  };

  const lockMark = (id: string, locked: boolean) => {
    commit((l) => ({ ...l, marks: marksOf(l).map((m) => (m.id === id ? { ...m, locked: locked || undefined } : m)) }));
    if (locked) setSelected(null);
  };
  const deleteMark = (id: string) => {
    commit((l) => ({ ...l, marks: marksOf(l).filter((m) => m.id !== id) }));
    setSelected(null);
  };

  /** Send just the Plan layers; the lines I drew get my name first (Goldy, Dec 20: credit for contributions). */
  const sendLayers = async (me: string) => {
    closeDodgyMenu();
    if (!settings.drewAs?.includes(me.trim())) onSettings({ drewAs: [...(settings.drewAs ?? []), me.trim()] });
    put({ ...layout, marks: creditMarks(marksOf(layout), me), updatedAt: Date.now() });
    const r = await shareFiles([layersFile(layout, me)], layout.name + ' layers');
    if (r !== 'cancelled') flash(r === 'shared' ? 'Layers sent' : 'Layers file saved');
  };
  const addLayers = async (f: File) => {
    closeDodgyMenu();
    try {
      const incoming = layersFromText(await f.text());
      const me = [settings.myName?.trim() ?? '', ...(settings.drewAs ?? [])];
      const got = mergeMarks(marksOf(layout), incoming, me);
      if (got.added || got.updated || got.changed) commit((l) => ({ ...l, marks: mergeMarks(marksOf(l), incoming, me).marks }));
      // Only a line's time is newer: nothing to undo.
      else if (got.marks.some((m, i) => m !== marksOf(layout)[i])) put({ ...layout, marks: got.marks });
      flash(mergedText(got), got.updated || got.changed || got.kept || got.older ? 7000 : undefined);
    } catch {
      flash("That file doesn't have layers in it");
    }
  };

  const startDraw = (id: MarkLayer) => {
    if (!layerShown(settings, id)) onSettings({ layers: { ...settings.layers, [id]: true } });
    setMarkLayer(id);
    setMode('mark');
    setSelected(null);
    setMenu(null);
  };

  /** Typing a name saves as you go, and is one Undo step; so is each nudge or turn. */
  const nameEdit = (list: 'bunkers' | 'zones', id: string, patch: Partial<Named>) => {
    const apply = (l: Layout): Layout => ({ ...l, [list]: (l[list] as Array<Named & { id: string }>).map((x) => (x.id === id ? { ...x, ...patch } : x)), updatedAt: Date.now() });
    const what = [list, id, ...Object.keys(patch)].join();
    if (typing.current === what) return put(apply(layoutRef.current ?? layout));
    commit(apply);
    if (!('nameAt' in patch)) typing.current = what;
  };
  // Zones are Plan layers too.
  const startZone = () => {
    if (!shows(settings, 'zones')) onSettings({ show: { ...settings.show, zones: true } });
    setNaming(false);
    setMode('zone');
    setSelected(null);
    setMenu(null);
  };

  /** Done: over the field, in the menu, and on a bunker's or zone's name card. */
  const finish = () => {
    setMode('edit');
    setNaming(false);
    setSelected(null);
  };
  const startNaming = () => {
    if (!shows(settings, 'names')) onSettings({ show: { ...settings.show, names: true } });
    setMode('edit');
    setSelected(null);
    setMenu(null);
    setNaming(true);
  };

  const showLayer = (id: MarkLayer, on: boolean) => {
    onSettings({ layers: { ...settings.layers, [id]: on } });
    if (!on) {
      if (selMark?.layer === id) setSelected(null);
      if (mode === 'mark' && markLayer === id) setMode('edit');
    }
  };

  /** The 2D layout as a picture, with the tournament name and dates on top. */
  const layoutPicture = async (): Promise<File | null> => {
    setSelected(null);
    setFlat(true);
    await new Promise((r) => setTimeout(r, 50));
    const url = fieldRef.current?.picture(16);
    setFlat(false);
    if (!url) return null;
    const framed = await framePicture(url, layout.event?.name || layout.name, [formatDates(layout.event?.start, layout.event?.end), layout.event?.place].filter(Boolean).join(' · '));
    return dataUrlToFile(framed, safeFileName(layout.name) + '-layout.png');
  };

  const exportPicture = async () => {
    closeDodgyMenu();
    const f = await layoutPicture();
    if (!f) return flash('Could not make the picture');
    const r = await shareFiles([f], layout.name);
    if (r !== 'cancelled') flash(r === 'shared' ? 'Shared' : 'Picture saved');
  };

  /** Field slides (list item C2): the 2D layout, whole, as a 16:9 slide in the tray. */
  const takeSlide = async () => {
    setSelected(null);
    await new Promise((r) => setTimeout(r, 50));
    const url = fieldRef.current?.picture(16);
    if (!url) return flash(`Could not make the ${SLIDE.toLowerCase()}`);
    const { title, sub } = slideHeading(layout);
    const keys = slideKeys(layout, (id) => layerShown(settings, id));
    try {
      const at: Spot = { key: layoutKey(layout), view: 'flat', x: 75, y: 60, eye: 0.5, yaw: 0, pitch: -90 };
      const spotCard = { link: spotLink(at, location.href), words: spotWords(at), app: APP_NAME };
      const n = addSlide(await drawSlide(url, null, { title, sub, keys, fit: 'whole', spot: spotCard }), title);
      flash(n < 0 ? 'The tray is full: share or clear it first' : `${SLIDE} ${n} added`);
    } catch {
      flash(`Could not make the ${SLIDE.toLowerCase()}`);
    }
  };

  const setEvent = (patch: Partial<EventInfo>) => put({ ...layout, event: { ...layout.event, ...patch }, updatedAt: Date.now() });
  const trayTypes = pickerSort(library.filter(inPicker));

  const save = async () => {
    let l: Layout = { ...layout, savedAt: Date.now() };
    // "Delete underlay after layout is saved" (on unless turned off): the photo is only for tracing.
    const old = l.backdrop;
    if (old && settings.keepPhotoAfterSave !== true) {
      const { backdrop: _gone, ...rest } = l;
      l = rest;
    }
    put(l);
    if (!(await store(l))) return;
    if (old && !l.backdrop) await dropPhoto(old.photo, l.id);
    flash(old && !l.backdrop ? 'Saved · photo removed' : 'Saved');
  };

  const locked = !unlocked && eventField && fieldLocked(layout);
  const goSection = (toWalk: boolean) => {
    // Into Build on a locked field: ask first (Unlock to fix).
    if (!toWalk && locked) {
      setAsking(true);
      return;
    }
    if (toWalk) setUnlocked(false);
    setSelected(null);
    setMode('edit');
    setPast([]);
    setFuture([]);
    setMenu(null);
    setNaming(false);
    if (toWalk) {
      void save();
    } else {
      setSight(null);
      setWxOpen(false);
    }
    setWalkState(toWalk);
  };
  const inWalk = walk === true;
  /** Where walking starts: a few steps out of our start box. */
  const ahead = () => outOf(layoutRef.current, 'left', 12);
  /**
   * Building a field: no 2D at all, bunkers are built right in bird's-eye and walking 3D (Goldy, Dec 13 for free
   * fields; Dec 15 "Yes, 3D everywhere" for event layouts too).
   */
  const fieldMake = !inWalk;
  /** The Field's Make, Walk, and Plan (the right chip). Walking out of Make stays in 3D (Goldy: never leave 3D). */
  const fieldMode: SandboxMode = !inWalk ? 'make' : review ? 'walk' : 'plan';
  // Play (Goldy, Dec 25): the first-person game, on the field as it looks right now, from Build, Walk, or Plan alike.
  // The field's own 3D is put away while it's open: an iPhone may not hold two 3D views at once.
  const openGame = (lane?: ShootLane) => {
    setShooting(lane);
    setBack(here3d.current?.());
    setGame(true);
  };
  const askPlay = () => openGame();
  /** Play's shooting, as one player. Only your own plan can keep a shot: it goes in as an ordinary lane, picked, with one Undo. */
  const canDraw = !review && !sandbox.copyFirst;
  const keepShot = (s: LaneShot) => {
    const m = shotMark(s, newId());
    if (!m) return;
    commit((l) => ({ ...l, marks: [...marksOf(l), m] }));
    if (!layerShown(settings, 'lane')) onSettings({ layers: { ...settings.layers, lane: true } });
    setSelected({ kind: 'mark', id: m.id });
  };
  const shootFrom = (start: LaneStart) => openGame({ start, onShot: start.save ? keepShot : undefined });
  const shootLine = (m: Mark) => {
    const start = SHOOT && startOn(m, loadOpps(layoutId), canDraw);
    return start ? () => shootFrom(start) : undefined;
  };
  const nav = useContext(DodgyNavContext);
  /** The game's round buttons go where the menu's would. */
  const leaveGame = (to?: GoTo) => {
    setGame(false);
    if (to === 'home') nav?.go('start');
    else if (to && to !== fieldMode) goFieldMode(to);
  };
  const goFieldMode = (m: SandboxMode) => {
    if (m !== 'walk' && sandbox.copyFirst) return sandbox.copyFirst();
    if (m === 'make') {
      if (!inWalk) return;
      goSection(false);
      // A locked field stays where it is until the question is answered.
      if (!locked) onMode?.('make');
      return;
    }
    if (!inWalk) {
      setView3d(ahead());
      goSection(true);
    }
    setSelected(null);
    if (m === 'walk') {
      setMode('edit');
      setNaming(false);
      if (WALK_3D && !view3d) setView3d(ahead());
    }
    onMode?.(m);
  };
  if (!fieldMake) api3d.current = null;

  const copyCode = async () => {
    const code = layoutToCode(layout, savedBreakouts);
    try {
      await navigator.clipboard.writeText(code);
      flash('Layout code copied');
    } catch {
      flash(`Could not copy. Try ${SEND.file}.`);
    }
    closeDodgyMenu();
  };

  const changeBackdrop = (patch: Partial<Backdrop>) => {
    const l = layoutRef.current;
    if (!l?.backdrop) return;
    const bd = { ...l.backdrop, ...patch };
    put({ ...l, backdrop: bd, updatedAt: Date.now() });
    if (patch.set) {
      flash('Photo set · drag bunkers on top');
      // Kept in Saved fields under this field's name, for any later field (NXL layouts are already in the Library).
      if (!bd.nxl) void saveFieldPic(l.name, bd);
    }
  };
  /** Put a picture under the field. NXL maps are cut to the field and land exactly, already set. */
  const placePhoto = async (read: Promise<{ url: string; w: number; h: number; exact?: boolean }>) => {
    try {
      const pic = await read;
      let { url, w, h } = pic;
      // Built-in maps come already cut with their own measured lines; another NXL map uses the average.
      const nxl = !!pic.exact || isNxlMap(w, h);
      if (nxl && !pic.exact) ({ url, w, h } = await cropNxlMap(url, w));
      const id = newId();
      await savePhoto(id, url);
      const l = layoutRef.current;
      if (!l) return;
      const old = l.backdrop;
      // A new photo keeps the old see-through amount.
      const bd = nxl ? exactBackdrop(id, w, h) : fittedBackdrop(id, w, h);
      put({ ...l, backdrop: { ...bd, fade: old?.fade ?? START_FADE }, updatedAt: Date.now() });
      if (old) void letGo(old.photo);
      setSelected(null);
      setMode('edit');
      setMenu(null);
      if (nxl) flash('NXL layout placed on the field');
    } catch (e) {
      flash(notSaved(e) ? NOT_SAVED : 'Could not open that picture');
    }
  };
  /** A picture from the Library: an NXL layout lands exactly, a saved field lands where it was set. Each gets its own copy. */
  const placePic = async (p: FieldPic) => {
    const url = await picUrl(p);
    const l = layoutRef.current;
    if (!url || !l) return flash('Could not open that picture');
    const id = newId();
    await savePhoto(id, url);
    const old = l.backdrop;
    const bd = p.kind === 'nxl' || !p.fit ? fixOldNxl(exactBackdrop(id, p.w, p.h)) : { photo: id, w: p.w, h: p.h, ...p.fit, fade: 0, set: true };
    put({ ...l, backdrop: { ...bd, fade: old?.fade ?? START_FADE }, updatedAt: Date.now() });
    if (old) void letGo(old.photo);
    setSelected(null);
    setMode('edit');
    setMenu(null);
    flash(p.kind === 'nxl' ? 'NXL layout placed on the field' : 'Saved field placed where it was set');
  };
  const pickPhoto = (file: File | undefined) => file && placePhoto(readPhotoFile(file));
  /** The layout has a new photo, or none. That's saved first, so it never points at a picture that's gone. */
  const letGo = async (photo: string) => {
    const l = layoutRef.current;
    if (!l || !(await store(l))) return;
    await dropPhoto(photo, l.id);
  };
  const removePhoto = () => {
    const l = layoutRef.current;
    if (!l?.backdrop) return;
    const old = l.backdrop.photo;
    const { backdrop: _gone, ...rest } = l;
    put({ ...rest, updatedAt: Date.now() });
    void letGo(old);
    flash('Photo removed');
  };
  const setBunker = (id: string, on: boolean) => {
    onBunkerChange(id, { set: on || undefined }, true);
    if (on) {
      const l = layoutRef.current;
      const left = l ? l.bunkers.filter((b) => !b.set && typeById(library, b.typeId)?.shape !== 'startbase').length : 1;
      setSelected(null);
      flash(left === 0 ? 'Every bunker is staked down · the layout is done' : `Staked down · ${left} to go`);
    }
  };
  const adjustingPhoto = !inWalk && !!layout.backdrop && !layout.backdrop.set && !layout.backdrop.hidden;

  const ghostType = ghost ? typeById(library, ghost.typeId) : undefined;
  const ghostPx = ghostType ? footprintRadius(ghostType, 'upright') * 2 * 5 : 0;

  const dropBunker = (id: string) => {
    commit((l) => removeBunker(l, id, settings.mirror));
    setSelected(null);
  };
  const undoState = { can: past.length > 0, canRedo: future.length > 0, undo, redo };
  // The Logos page has its own Undo, in Walk too, and it only takes back logos.
  const lastStep = past.at(-1);
  const logoUndo = logosAt ? { can: !!lastStep && 'logos' in lastStep, canRedo: !!future[0] && 'logos' in future[0], undo, redo } : undefined;
  /** Logos show in 3D, so that's where they're picked. A teammate's plan is only to look at. */
  const openLogos = sandbox.copyFirst
    ? undefined
    : () => {
        setSelected(null);
        if (!view3d && inWalk) setView3d(ahead());
        setLogosAt({ at: 'list' });
        logos.askTeam();
      };
  const fieldEdit: FieldEdit | undefined = fieldMake
    ? {
        snap: settings.snap,
        turn45: settings.turn45 !== false,
        selected: selected?.kind === 'bunker' ? selected.id : null,
        onSelect: (id) => setSelected(id ? { kind: 'bunker', id } : null),
        onChange: onBunkerChange,
        onRemove: dropBunker,
        onSet: setBunker,
        undo: undoState,
        photo: layout.backdrop ? { bd: layout.backdrop, img: photoImg, adjust: adjustingPhoto, onChange: changeBackdrop } : undefined,
        api: api3d,
      }
    : undefined;

  // Mirror off with a mirrored bunker picked (Goldy, Dec 20): its twin goes and the picked one stays, on its own.
  const toggleMirror = () => {
    const id = selected?.kind === 'bunker' ? selected.id : null;
    if (settings.mirror && id && layout.bunkers.find((b) => b.id === id)?.twinId) {
      commit((l) => ({ ...l, bunkers: unmirror(l.bunkers, id) }));
      flash('Mirror off · its twin is gone');
    }
    onSettings({ mirror: !settings.mirror });
  };
  const picked = selected?.kind === 'bunker' ? layout.bunkers.find((b) => b.id === selected.id && !b.set) : undefined;
  const trayCard = (
    <FloatCard
      // On the sticks' side, above them: the minimap has the other side. Each side keeps its own spot.
      id={settings.swapSticks ? 'bunkers-right' : 'bunkers-left'}
      title="Bunkers"
      className="fc-bunkers"
      zoneClass={fieldMake ? 'z-3d' : 'z-field'}
      start={{ open: !document.documentElement.classList.contains('phone') || document.documentElement.classList.contains('tablet'), fx: settings.swapSticks ? 1 : 0, fy: 0 }}
      chip={
        <>
          <span className="fc-thumbs">
            {CHIP_BUNKERS.map((id) => (icons[id] ? <img key={id} src={icons[id]} alt="" draggable={false} /> : null))}
          </span>
          <span className="fc-name">Bunkers</span>
        </>
      }
    >
      <div className="tray" aria-label="Bunkers">
        {trayTypes.map((t) => (
          <button key={t.id} className="tray-item" onPointerDown={(e) => onTrayDown(e, t.id)} title={t.standard}>
            {icons[t.id] ? <img className="tray-img" src={icons[t.id]} alt="" draggable={false} /> : <BunkerIcon t={t} size={44} byType={settings.colorByType} />}
            <span>{t.name}</span>
          </button>
        ))}
        <p className="tray-tip muted small">Tap to add, or drag onto the field.</p>
      </div>
      <div className="tray-tools tray-checks">
        <Check on={settings.snap} label="Grid" onClick={() => onSettings({ snap: !settings.snap })} />
        <Check on={settings.turn45 !== false} label="45°" onClick={() => onSettings({ turn45: settings.turn45 === false })} />
        <Check on={settings.mirror} label="Mirror" onClick={toggleMirror} />
      </div>
      {picked && <OwnColors bunker={picked} onChange={(patch) => onBunkerChange(picked.id, patch, true)} />}
    </FloatCard>
  );

  const toggleSim = () => {
    if (!sim) void loadBlockers().then((blockersOf) => setSim(layout.id, firstShot(gunFor(shooterHeight(settings)), blockersOf(layout.bunkers, library))));
    // The other view (2D or 3D) may have removed the shot while this one's card was open.
    setSimOpen(!sim || !simOpen);
    setShotOpen(false);
    setWxOpen(false);
  };
  const simHits = simOpen && sim && simBlockers ? hits2d(sim, lanePaint(settings), simBlockers) : null;
  const walkSections: WalkSection[] = [
            {
              title: SHOW_LAYERS,
              items: [
                ...LAYERS.map((x) => {
                  const on = layerShown(settings, x.id);
                  return { key: x.id, label: SHORT[x.id], icon: WALK_ICON.dot(x.color), color: x.color, on, onClick: () => showLayer(x.id, !on) };
                }),
                ...peopleItems(marksOf(layout), settings, onSettings),
                ...([
                  ['zones', 'Zones', WALK_ICON.zone],
                  ['names', 'Labels', WALK_ICON.names],
                ] as const).map(([k, label, icon]) => {
                  const on = shows(settings, k);
                  return { key: k, label, icon, color: k === 'zones' ? '#5cb8ff' : undefined, on, onClick: () => onSettings({ show: { ...settings.show, [k]: !on } }) };
                }),
                ...(shows(settings, 'names') || shows(settings, 'zones') ? [nameSideItem(settings, onSettings), nameFlipItem(settings, onSettings)] : []),
                ...laneItems(settings, onSettings, layerShown(settings, 'lane')),
                ...(SHOT_DYNAMICS ? [shotItem(settings, shotOpen, () => (setShotOpen(!shotOpen), setSimOpen(false)))] : []),
              ],
              extra: shotOpen && (
                <ShotPanel settings={settings} onSettings={onSettings} />
              ),
              extraName: 'shot',
            },
            {
              title: mode !== 'edit' || naming ? (naming ? 'Tap a bunker to name it' : 'Drawing') : 'Draw',
              items: review
                ? []
                : mode !== 'edit' || naming
                  ? [{ key: 'done', label: 'Done', icon: WALK_ICON.done, on: true, onClick: finish }]
                  : [
                      ...LAYERS.map((x) => ({ key: 'add-' + x.id, label: SHORT_ONE[x.id], icon: WALK_ICON.plus(x.color), onClick: () => startDraw(x.id) })),
                      { key: 'add-zone', label: '+ Zone', icon: WALK_ICON.plus(SHOW_SWATCH.zones), onClick: startZone },
                      { key: 'add-names', label: '+ Names', icon: WALK_ICON.plus('#6b7280'), onClick: startNaming },
                    ],
            },
            {
              title: OPTIONS,
              extra: wxOpen && (
                <WeatherPanel
                  layout={layout}
                  readOnly={review}
                  settings={settings}
                  onSettings={onSettings}
                  shadows={!!settings.sunShadows2d}
                  onShadows={(on) => onSettings({ sunShadows2d: on })}
                  onSite={(site) => setLayout((l) => (l ? { ...l, site, updatedAt: Date.now() } : l))}
                />
              ),
              extraName: 'weather',
              card: simOpen && sim ? {
                body: <ShotSimCard sim={sim} paint={lanePaint(settings)} hits={simHits} about onClose={() => setSimOpen(false)} onChange={(s) => setSim(layout.id, s)} />,
                below: <SimButtons onRemove={() => (setSim(layout.id, null), setSimOpen(false))} />,
              } : undefined,
              items: [
                { key: 'sight', label: 'Sightlines', icon: WALK_ICON.sight, on: !!sight, onClick: () => setSight(sight ? null : { x: 22, y: 60 }) },
                // One Weather tile holds the sun and shadows (Goldy, Dec 18). The public field program keeps it simple:
                // the sun by hand and shadows, no forecast (Goldy, Dec 17), so there it stays called Sun.
                ...(WEATHER ? [{
                  key: 'weather',
                  label: 'Weather',
                  icon: WALK_ICON.weather,
                  on: wxOpen || !!layout.site?.on || !!settings.sunShadows2d,
                  onClick: () => (setWxOpen(!wxOpen), setSimOpen(false)),
                }] : []),
                slideItem(() => void takeSlide()),
                ...(SHOT_SIM ? [simItem(simOpen, !!sim, toggleSim)] : []),
                ...(openLogos ? [logosItem(Object.keys(logos.worn).length > 0, openLogos)] : []),
              ],
            },
          ];

  const solid = isSolid(palette.body, palette.cap);
  const swatch = (label: string, value: string, set: (v: string) => void) => (
    <label className="fs-color">
      <span className="fs-dot" style={{ background: value }} />
      {label}
      <input type="color" value={value} onChange={(e) => set(e.target.value)} aria-label={label + ' color'} />
    </label>
  );
  const sw = (label: string, on: boolean, set: (on: boolean) => void) => (
    <label className="dm-row fs-row">
      <span>{label}</span>
      <input type="checkbox" className="dm-switch" checked={on} onChange={(e) => set(e.target.checked)} />
    </label>
  );
  /** The underlay (field photo) controls: in ⋯ More on event pages, and in the Fields menu (Goldy, Dec 20), with the
   * World Cup 2026 map one tap away as an example. */
  const underlayMenu = (
    <div className="photo-menu">
      <h3>Underlay (field photo)</h3>
      {layout.backdrop && (
        <>
          <label className="menu-row">
            <span>Show photo under the field</span>
            <input type="checkbox" checked={!layout.backdrop.hidden} onChange={(e) => changeBackdrop({ hidden: !e.target.checked })} />
          </label>
          <label className="menu-row">
            <span>See-through {Math.round(layout.backdrop.fade * 100)}%</span>
            <input type="range" min={0} max={90} value={Math.round(layout.backdrop.fade * 100)} onChange={(e) => changeBackdrop({ fade: parseInt(e.target.value, 10) / 100 })} />
          </label>
        </>
      )}
      <div className="photo-btns">
        <button className="btn" onClick={() => void placePhoto(readMap(NXL_2026[0], 'grid'))}>World Cup 2026 (example)</button>
      <button className="btn" onClick={() => photoInput.current?.click()}>Upload photo</button>
        <button className="btn" onClick={() => setMenu('nxl')}>NXL layouts</button>
        <button className="btn" onClick={() => setMenu('saved')}>Saved fields</button>
      </div>
      {layout.backdrop && (
        <div className="photo-btns">
          <button className="btn" onClick={() => { changeBackdrop({ set: false, hidden: false }); setSelected(null); setMode('edit'); setMenu(null); }}>Line up photo</button>
          <button className="btn danger" onClick={() => { removePhoto(); }}>Remove</button>
        </div>
      )}
      <label className="menu-row">
        <span>{SOLO ? 'Delete the photo after saving' : 'Delete underlay after layout is saved'}</span>
        <input type="checkbox" checked={settings.keepPhotoAfterSave !== true} onChange={(e) => onSettings({ keepPhotoAfterSave: !e.target.checked })} />
      </label>
    </div>
  );
  /** Field settings (Goldy, Dec 20): snap, bunker color (Solid or Split), and codes. In Fields' one menu and ⋯ More. */
  const fieldSettings = (
    <div className="fs">
      {sw('Snap bunker corners to lines', settings.snap, (snap) => onSettings({ snap }))}
      <small className="fs-h">Bunker color</small>
      <div className="fs-seg" role="group" aria-label="Bunker color">
        <button className={'fs-chip' + (solid ? ' on' : '')} onClick={() => !solid && onSettings({ bodyColor: SOLID_GRAY, capColor: SOLID_GRAY })}>Solid</button>
        <button className={'fs-chip' + (solid ? '' : ' on')} onClick={() => solid && onSettings({ bodyColor: NXL_RED, capColor: NXL_BLUE })}>Split</button>
      </div>
      <div className="fs-colors">
        {solid
          ? swatch('Color', palette.body, (c) => onSettings({ bodyColor: c, capColor: c }))
          : (
            <>
              {swatch('Body', palette.body, (c) => onSettings({ bodyColor: c }))}
              {swatch('Tops', palette.cap, (c) => onSettings({ capColor: c }))}
            </>
          )}
      </div>
      {!solid && sw('Mirror colors on the other side', !!settings.mirrorColors, (mirrorColors) => onSettings({ mirrorColors }))}
      <small className="fs-note">Want one bunker in its own colors? Pick it, then use Color in the Bunkers card.</small>
      {sw('A color per bunker type (2D)', settings.colorByType, (colorByType) => onSettings({ colorByType }))}
      {sw('Bunker codes', settings.showCodes, (showCodes) => onSettings({ showCodes }))}
    </div>
  );

  // Quick notes: this field tells the box what's picked, and a tap on a bunker, line, or zone says what the note is about.
  const about = (kind: NoteAbout['kind'], id: string) => aboutOf(layout, library, kind, id);
  const onIt = cardId && !naming && !view3d ? about('bunker', cardId) : selected ? about(selected.kind === 'mark' ? 'shot' : selected.kind, selected.id) : undefined;
  const noteOn = noting && box.about ? aboutNow(layout, library, box.about) : undefined;
  hereRef.current = SOLO
    ? null
    : {
        place: { layout: layout.id },
        name: layout.name,
        notes,
        picked: onIt,
        put: (n) => {
          const l = layoutRef.current;
          if (!l) return Promise.resolve(false);
          const next = { ...l, notes: withNote(l.notes ?? [], n) };
          put(next);
          saver.later(next);
          sync.push(l.notes ?? [], next.notes);
          return saver.now() ?? Promise.resolve(false);
        },
        says: (a) => aboutText(layoutRef.current ?? layout, library, a),
        mineOnly: !!sandbox.copyFirst,
        onList: () => setMenu('notes'),
      };

  /** Dodgy's own buttons in the field menu, on any field: team notes and breakouts to play, plus an event's details. */
  const fieldActs: PageItem[] = [
    { key: 'notes', label: 'Notes' + (openNotes ? ` (${openNotes})` : ''), icon: DM_ICON.note, onClick: () => setMenu('notes'), page: true },
    ...(sandbox.onPlans && fieldMode === 'plan' ? [{ key: 'plans', label: 'Team plans', icon: DM_ICON.send, onClick: sandbox.onPlans }] : []),
    ...(playBreakouts ? [playBreakouts] : []),
    ...(eventField ? [{ key: 'event', label: 'Details', icon: DM_ICON.more, onClick: () => setMenu('event'), page: true }] : []),
  ];

  if (playing && BreakoutEditor)
    return (
      <Suspense fallback={<div className="loading">Loading…</div>}>
        <BreakoutEditor layoutId={layout.id} id={playing} library={library} look={!!sandbox.copyFirst} onBack={() => setPlaying(null)} />
      </Suspense>
    );

  return (
    <FieldMenuContext.Provider value={fieldMenu}>
    <div className="editor">
          <FieldMenu
            id={layout.id}
            name={layout.name}
            up={sandbox.up}
            fields={liveFields(sandbox.fields, layout.id, layout.bunkers.length)}
            onPick={sandbox.onPick}
            onNew={sandbox.onNew}
            onAll={sandbox.onAll}
            onRename={() => setPrompt({ kind: 'rename' })}
            onSend={() => setMenu('export')}
            view={fieldMake ? undefined : { is3d: !!view3d, onSwitch: () => setView3d(view3d ? null : ahead()) }}
            settings={fieldSettings}
            underlay={fieldMake ? underlayMenu : undefined}
            onRemove={fieldMake && sandbox.onRemove ? { label: removeWords(layout.name, sandbox.example).menu, ask: () => setPrompt({ kind: 'remove' }) } : undefined}
            mode={fieldMode}
            page={logosAt ? logosPage({ open: logosAt, go: setLogosAt, picks: logos.picks, kit: logos.kit, onPicks: logos.pick, pics: logos.pics, onOwn: logos.readOwn, bunkers: layout.bunkers, library }) : undefined}
            pageUndo={logoUndo}
            acts={SOLO ? undefined : fieldActs}
          />
          {!(view3d || fieldMake) && (
            <>
              <FieldModes mode={fieldMode} onMode={goFieldMode} onPlay={askPlay} />
              {/* Undo is always there on a field, gray when there's nothing to take back (Goldy, Dec 20). */}
              {!review && <UndoCircles undo={undoState} />}
              {review && selMark && <MarkCard m={selMark} flat layout={layout} library={library} gun={gunFor(shooterHeight(settings))} onShoot={shootLine(selMark)} onClose={() => setSelected(null)} />}
              {!review && selMark && mode === 'edit' && <MarkCard m={selMark} flat onShoot={shootLine(selMark)} layout={layout} library={library} gun={gunFor(shooterHeight(settings))} onChange={changeMark} onLock={(on) => lockMark(selMark.id, on)} onNew={() => startDraw(selMark.layer)} onDelete={() => deleteMark(selMark.id)} onName={selMark.layer === 'breakout' && !selMark.locked ? () => setPrompt({ kind: 'markName', id: selMark.id }) : undefined} onNote={SOLO ? undefined : () => openNote(about('shot', selMark.id))} />}
            </>
          )}

      <div className="editor-body">
        <main className="field-area">
          {(inWalk || flat) && <FieldCanvas
            ref={fieldRef}
            layout={layout}
            library={library}
            settings={settings}
            selected={noteOn ? { kind: noteOn.kind === 'shot' ? 'mark' : noteOn.kind, id: noteOn.id } : cardId && !naming ? { kind: 'bunker', id: cardId } : selected}
            mode={mode}
            sight={sight}
            sim={view3d || fieldMake ? null : sim}
            simBlockers={simBlockers}
            onSim={(s, final) => setSim(layoutId, s, final)}
            pubLabels={pubNames}
            tapBunkers={noting || (!review && naming)}
            dots={showDots && !SOLO ? noteDots(layout, library) : undefined}
            zonesEditable={!review && !naming}
            picking={noting}
            looking={review}
            sun={settings.sunShadows2d ? sunOf(settings.sun) : null}
            onSightMove={(x, y) => setSight({ x, y })}
            onHoldBunker={!SOLO && mode === 'edit' && !naming && !noting ? (id) => { setSelected(null); setCardId(id); } : undefined}
            onSelect={(sel) => {
              if (noting) {
                if (sel) setAbout(about(sel.kind === 'mark' ? 'shot' : sel.kind, sel.id));
                return;
              }
              // Holding a bunker opens its card (Goldy: hold, not tap, lowers mistakes); ✕ or a tap elsewhere closes it.
              setCardId(null);
              // A picked line stays picked through taps on the field, until Set or + New (Goldy, Dec 20).
              if (!sel && selMark && !review) return;
              // Just looking: a lane or a breakout can be picked to shoot it, and nothing else.
              if (review) return setSelected(SHOOT && sel?.kind === 'mark' && marksOf(layout).some((m) => m.id === sel.id && m.layer !== 'bounce') ? sel : null);
              setSelected(sel && sel.kind !== 'mark' && sel.kind !== 'zone' && !(naming && sel.kind === 'bunker') ? null : sel);
            }}
            onZoneMove={onZoneMove}
            onZoneDrawn={(points) => setPrompt({ kind: 'zoneName', points })}
            markLayer={markLayer}
            onMarkDrawn={onMarkDrawn}
            onDoubleTapEmpty={(x, y) => setView3d({ x, y })}
            onMarkMove={onMarkMove}
          />}

          {inWalk && !review && naming && (
            <div className="hint name-pick">
              {!SOLO && (
                <div className="seg-row" role="tablist" aria-label="Which names">
                  {([false, true] as const).map((on) => (
                    <button key={String(on)} role="tab" aria-selected={pubOn === on} className={'btn seg' + (pubOn === on ? ' on' : '')} onClick={() => setPubOn(on)}>{on ? 'Public' : 'Our codes'}</button>
                  ))}
                </div>
              )}
              <span>{pub ? 'Strangers see these. Tap a bunker to change one.' : 'Tap a bunker to name it.'}</span>
            </div>
          )}
          {/* Field Day has no games to tell of. */}
          {!SOLO && inWalk && cardId && !naming && <BunkerCard layout={layout} library={library} bunkerId={cardId} onClose={() => setCardId(null)} onNote={() => openNote(about('bunker', cardId))} />}

          {inWalk && !view3d && <WalkColumn where="2d" className="in-2d" sections={walkSections} />}
          {!(view3d || fieldMake) && <SlideTray />}

          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void pickPhoto(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          {inWalk && !review && pub && selBunker && selType && (
            <PublicName key={selBunker.id} layout={layout} b={selBunker} plain={pubNames?.get(selBunker.id)?.plain ?? selType.name} icon={<BunkerIcon t={selType} o={selBunker.orientation} size={36} byType={settings.colorByType} />} onName={(name) => put({ ...setPub(layout, selBunker.id, name), updatedAt: Date.now() })} onDone={finish} />
          )}
          {inWalk && !review && naming && !pub && selBunker && selType && (
            <NameCard key={selBunker.id} x={selBunker.x}>
              <div className="row gap-s wrap">
                <BunkerIcon t={selType} o={selBunker.orientation} size={36} byType={settings.colorByType} />
                <strong>{displayName(selBunker, selType)}</strong>
                {settings.mirror && selBunker.twinId && <span className="muted small">Its mirror twin keeps its own names.</span>}
                <button className="btn primary insp-done" onClick={finish}>Done</button>
              </div>
              <NameControls
                item={selBunker}
                autoFocus
                hint={`Name it (e.g. Snake 1) · ${selType.name}`}
                onChange={(patch) => nameEdit('bunkers', selBunker.id, patch)}
              />
              <NameSideChips side={settings.nameSide} onSide={(nameSide) => onSettings({ nameSide })} flip={settings.nameFlip} onFlip={(nameFlip) => onSettings({ nameFlip })} />
              <p className="muted small">{standsOnEnd() ? 'Side 1 is from the bottom end, side 2 from the top.' : 'Side 1 is the name from the left end, side 2 from the right. Names are a layer: turn them on or off in Layers.'}</p>
            </NameCard>
          )}

          {inWalk && !review && selZone && (
            <NameCard key={selZone.id} x={centroid(selZone.points)[0]}>
              <div className="row gap-s wrap zone-row">
                <strong className="zone-name">Zone</strong>
                {ZONE_COLORS.map((c) => (
                  <button
                    key={c}
                    className={'swatch' + (selZone.color === c ? ' on' : '')}
                    style={{ background: c }}
                    aria-label="Zone color"
                    onClick={() => commit((l) => ({ ...l, zones: l.zones.map((z) => (z.id === selZone.id ? { ...z, color: c } : z)) }))}
                  />
                ))}
                <span className="spacer" />
                <button
                  className="btn danger"
                  onClick={() => {
                    commit((l) => ({ ...l, zones: l.zones.filter((z) => z.id !== selZone.id) }));
                    setSelected(null);
                  }}
                >
                  Delete zone
                </button>
                <button className="btn primary" onClick={finish}>Done</button>
              </div>
              <NameControls item={selZone} onChange={(patch) => nameEdit('zones', selZone.id, patch)} />
              <p className="muted small">Drag the zone to move it, or drag the white dots to stretch it. Moves and shots logged inside it get its name.</p>
            </NameCard>
          )}

        </main>
      </div>

      {ghost && ghostType && (
        <div className="drag-ghost" style={{ left: ghost.x, top: ghost.y }}>
          <BunkerIcon t={ghostType} size={Math.max(36, ghostPx * 1.15)} />
        </div>
      )}

      {prompt?.kind === 'rename' && (
        <TextPrompt
          title="Rename layout"
          initial={layout.name}
          okLabel="Rename"
          onOk={(v) => {
            if (v.trim()) setLayout({ ...layout, name: v.trim(), updatedAt: Date.now() });
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'remove' && (
        <RemoveConfirm
          name={layout.name}
          example={sandbox.example}
          onOk={() => {
            saver.stop();
            sandbox.onRemove?.();
          }}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'zoneName' && (
        <TextPrompt
          title="Name this zone"
          placeholder="e.g. Gateway"
          okLabel="Add zone"
          onOk={(v) => {
            const z: Zone = { id: newId(), name: v.trim() || 'Zone', points: prompt.points, color: ZONE_COLORS[layout.zones.length % ZONE_COLORS.length] };
            commit((l) => ({ ...l, zones: [...l.zones, z] }));
            setPrompt(null);
          }}
          keep
          onClose={() => setPrompt(null)}
        />
      )}

      {prompt?.kind === 'myName' && (
        <TextPrompt
          title="Your name"
          placeholder="Shows on the lines you drew"
          okLabel="Send"
          onOk={(v) => {
            setPrompt(null);
            if (!v.trim()) return;
            onSettings({ myName: v.trim() });
            void sendLayers(v.trim());
          }}
          onClose={() => setPrompt(null)}
        />
      )}

      {prompt?.kind === 'markName' && (
        <TextPrompt
          title="Name this breakout"
          placeholder="e.g. Snake runner (optional)"
          okLabel="Save"
          initial={marksOf(layout).find((m) => m.id === prompt.id)?.name ?? ''}
          onOk={(v) => {
            put({ ...layout, marks: marksOf(layout).map((m) => (m.id === prompt.id ? { ...m, name: v.trim() || undefined } : m)), updatedAt: Date.now() });
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}

      {menu === 'event' && (
        <Sheet title="Tournament details" onClose={() => setMenu(null)}>
          <div className="form-grid">
            <label className="field-label">Tournament</label>
            <input className="text-input" placeholder="e.g. NXL World Cup" value={layout.event?.name ?? ''} onChange={(e) => setEvent({ name: e.target.value })} />
            <label className="field-label">Place</label>
            <input className="text-input" placeholder="e.g. Kissimmee, FL" value={layout.event?.place ?? ''} onChange={(e) => setEvent({ place: e.target.value })} />
            <label className="field-label">First day</label>
            <input className="text-input" type="date" value={layout.event?.start ?? ''} onChange={(e) => setEvent({ start: e.target.value })} />
            <label className="field-label">Last day</label>
            <input className="text-input" type="date" value={layout.event?.end ?? ''} onChange={(e) => setEvent({ end: e.target.value })} />
            <label className="field-label">Notes</label>
            <textarea className="text-input" rows={3} value={layout.event?.notes ?? ''} onChange={(e) => setEvent({ notes: e.target.value })} />
          </div>
          <div className="sheet-actions">
            <button className="btn primary" onClick={() => setMenu(null)}>Done</button>
          </div>
        </Sheet>
      )}

      {menu === 'export' && (
        <Sheet title="Save or send" onClose={() => setMenu(null)}>
          <div className="ss-list">
            <button
              className="ss-item primary"
              onClick={async () => {
                closeDodgyMenu();
                const r = await shareLayoutFile(layout, savedBreakouts);
                if (r !== 'cancelled') flash(r === 'shared' ? 'Saved or sent' : 'File saved');
              }}
            >
              <span className="ss-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M12 10v6M9 13l3 3 3-3" /></svg></span>
              <span className="ss-text"><b>{SEND.file}</b><small>{SEND.fileIs}</small></span>
            </button>
            <button
              className="ss-item"
              onClick={() => {
                closeDodgyMenu();
                void (slide3d.current ?? takeSlide)();
              }}
            >
              <span className="ss-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg></span>
              <span className="ss-text"><b>{SEND.slide}</b><small>A clean picture of the field from where you stand, no buttons</small></span>
            </button>
            <button
              className="ss-item"
              disabled={!SOLO && !slideCount}
              onClick={async () => {
                closeDodgyMenu();
                const r = await shareFiles([...slideFiles(), layoutFile(layout, savedBreakouts)], layout.name);
                if (r !== 'cancelled') flash(r === 'shared' ? SEND.packSent : SEND.packSaved);
              }}
            >
              <span className="ss-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg></span>
              <span className="ss-text"><b>{SEND.pack}</b><small>{slideCount ? SEND.packIs : SEND.packNone}</small></span>
              {slideCount > 0 && <span className="ss-count">{slideCount}</span>}
            </button>
            {SEND_LAYERS && <>
            <button className="ss-item" disabled={!marksOf(layout).length} onClick={() => (settings.myName?.trim() ? void sendLayers(settings.myName) : (setMenu(null), setPrompt({ kind: 'myName' })))}>
              <span className="ss-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" /></svg></span>
              <span className="ss-text"><b>Send the layers only</b><small>{marksOf(layout).length ? 'Lanes, bounces, and breakouts, with who drew each one' : 'Draw a lane, bounce, or breakout first'}</small></span>
            </button>
            <label className="ss-item">
              <input type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void addLayers(f); }} />
              <span className="ss-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>
              <span className="ss-text"><b>Add layers from a file</b><small>A coach's or teammate's lines, added on top of yours</small></span>
            </label>
            </>}
          </div>
          <details className="ss-more">
            <summary>More ways</summary>
            <div className="menu-list">
              <button className="btn" onClick={() => void exportPicture()}>Picture of the layout</button>
              <button className="btn" onClick={() => void copyCode()}>Copy layout code</button>
            </div>
          </details>
        </Sheet>
      )}

      {menu === 'notes' && NotesSheet && NoteFiles && (
        <Suspense fallback={null}>
          <NotesSheet
            onClose={() => setMenu(null)}
            files={
              <NoteFiles
                layout={layout}
                onNotes={(fn) => {
                  const before = layoutRef.current?.notes ?? [];
                  commit((l) => ({ ...l, notes: fn(l.notes ?? []) }));
                  sync.push(before, layoutRef.current?.notes ?? []);
                }}
                online={!!settings.online}
                team={settings.team}
                syncStatus={sync.status}
                onOnline={(online, team) => onSettings({ online, team })}
                flash={flash}
              />
            }
          />
        </Suspense>
      )}

      {menu === 'breakouts' && (
        <Sheet title="Breakouts" onClose={() => setMenu(null)}>
          <div className="menu-list">
            {hasDrawn && <button className="btn" onClick={() => { setMenu(null); closeDodgyMenu(); playDrawn(); }}>Drawn in Plan</button>}
            {savedBreakouts.map((b) => (
              <button key={b.id} className="btn" onClick={() => { setMenu(null); closeDodgyMenu(); setPlaying(b.id); }}>{b.name}</button>
            ))}
          </div>
        </Sheet>
      )}

      {menu === 'nxl' && (
        <Sheet title="NXL layouts" onClose={() => setMenu(null)}>
          <p className="muted small">Lands exactly on the field, already set.{SOLO ? '' : ' Add new ones in the Library.'}</p>
          <NxlLayouts onPickBuiltIn={(m, style) => void placePhoto(readMap(m, style))} onPickPic={(p) => void placePic(p)} />
        </Sheet>
      )}

      {menu === 'saved' && (
        <Sheet title="Saved fields" onClose={() => setMenu(null)}>
          <p className="muted small">{SOLO ? 'Photos you traced before.' : 'Photos uploaded and set under a layout, in Build or Fields.'} Each lands where it was set.</p>
          <SavedFields match={layout.name} onPick={(p) => void placePic(p)} />
        </Sheet>
      )}

      {game && <PlayGame layout={layout} library={library} settings={settings} onClose={leaveGame} lane={shooting} />}
      {(view3d || fieldMake) && !game && (
        <Suspense fallback={<div className="overlay-loading">Loading 3D…</div>}>
          <View3D
            key={(settings.viewStyle ?? 'lodgeday') + palette.body + palette.cap + (settings.mirrorColors ? ':mc' : '') + (fieldMake ? ':field' : '')}
            layout={layout}
            onSite={inWalk ? (site) => setLayout((l) => (l ? { ...l, site, updatedAt: Date.now() } : l)) : undefined}
            library={library}
            start={view3d ?? ahead()}
            edit={fieldEdit}
            undo={review ? undefined : undoState}
            pickedMark={selected?.kind === 'mark' ? selected.id : null}
            onPickMark={(id) => setSelected(id ? { kind: 'mark', id } : null)}
            onDeleteMark={deleteMark}
            onNameMark={(id) => setPrompt({ kind: 'markName', id })}
            // Walk and Play never move an event's bunkers, set or not.
            grab={!eventField && !sandbox.copyFirst && inWalk ? { onChange: onBunkerChange } : undefined}
            logos={openLogos && { kit: logos.kit, worn: logos.worn, pics: logos.pics, picked: logosAt?.at === 'bunker' ? logosAt.id : null, open: openLogos }}
            onTapBunker={logosAt ? (id) => setLogosAt({ at: 'bunker', id }) : noting ? (id) => setAbout(about('bunker', id)) : undefined}
            fieldBar={{ mode: fieldMode, onMode: goFieldMode, onPlay: askPlay }}
            settings={settings}
            onSettings={onSettings}
            spot={fromSlide}
            slideRef={slide3d}
            hereRef={here3d}
            back={back}
            review={review}
            build={!inWalk}
            onShoot={SHOOT && inWalk ? { from: shootFrom, line: shootLine, save: canDraw } : undefined}
            onAddMark={review || !inWalk ? undefined : (m) => commit((l) => ({ ...l, marks: [...(l.marks ?? []), m] }))}
            onUpdateMark={review || !inWalk ? undefined : changeMark}
            onFlatAdd={review || !inWalk ? undefined : { zone: () => { setView3d(null); startZone(); }, label: () => { setView3d(null); startNaming(); } }}
          >
            {fieldMake && !adjustingPhoto && trayCard}
            {fieldMake && adjustingPhoto && layout.backdrop && <PhotoLineUp bd={layout.backdrop} onChange={changeBackdrop} />}
          </View3D>
        </Suspense>
      )}

      {asking && (
        <Confirm
          title="Field in use"
          message={lockMessage(layout)}
          okLabel="Unlock to fix"
          onOk={() => {
            setAsking(false);
            setUnlocked(true);
            setSelected(null);
            setMode('edit');
            setNaming(false);
            setSight(null);
            setWxOpen(false);
            setWalkState(false);
            onMode?.('make');
          }}
          onClose={() => setAsking(false)}
        />
      )}
      <Toast text={unsaved ? NOT_SAVED : toast} />
    </div>
    </FieldMenuContext.Provider>
  );
}

/** A small check (Build's Grid, 45°, and Mirror under the bunker cards, Goldy, Dec 20). */
function Check({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button className={'tray-check' + (on ? ' checked' : '')} onClick={onClick} role="checkbox" aria-checked={on}>
      <span className="box">{on ? <Ic n="check" /> : ''}</span>
      {label}
    </button>
  );
}
