import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Backdrop, BunkerType, EventInfo, Layout, Mark, MarkLayer, PlacedBunker, Settings, Zone } from '../lib/types';
import { FIELD_LENGTH } from '../lib/types';
import { deletePhoto, loadLayout, loadPhoto, newId, readPhotoFile, saveLayout, savePhoto } from '../lib/store';
import PhotoLineUp, { exactBackdrop, fittedBackdrop } from './PhotoPanel';
import { cropNxlMap, isNxlMap, picUrl, readMap, saveFieldPic, type FieldPic } from '../lib/fieldMaps';
import { NxlLayouts, SavedFields } from './FieldPics';
import { canFlipOver, ORIENTATION_LABEL, PALETTES, displayName, palette, footprintRadius, typeById } from '../lib/library';
import { duplicateBunker, freeSpot, makeBunker, nextStop, normRot, removeBunker, turnRule, updateBunker } from '../lib/edit';
import { dataUrlToFile, layoutFile, layoutToCode, safeFileName, shareFiles, shareLayoutFile } from '../lib/share';
import { LAYERS, formatDates, layerInfo, layerShown, marksOf, pathToMark, shows } from '../lib/marks';
import { framePicture } from '../lib/picture';
import FieldCanvas, { type FieldApi, type Selection } from './FieldCanvas';
import BunkerIcon from './BunkerIcon';
import { bunkerIcons, cachedBunkerIcons } from '../lib/iconCache';
import { Confirm, Sheet, TextPrompt, Toast } from './Sheet';
import SunPanel, { sunOf } from './SunPanel';
import DimSwitch from './DimSwitch';
import WalkColumn, { WALK_ICON } from './WalkColumn';
import FloatCard from './FloatCard';

/** Short names for the walk column's tiles. */
/** A new field picture starts this see-through (Goldy's preferred level), so there's one less step. */
const START_FADE = 0.69;
const SHORT: Record<string, string> = { bounce: 'Bounce', lane: 'Lanes', breakout: 'Breakouts' };
const SHORT_ONE: Record<string, string> = { bounce: '+ Bounce', lane: '+ Lane', breakout: '+ Breakout' };
import NotesSheet from './NotesSheet';
import { useTeamSync } from '../lib/useTeamSync';
import { heights2D } from '../lib/bounce';

const View3D = lazy(() => import('./View3D'));
import PageTools from './PageTools';
import HomeButton from './HomeButton';
import type { FieldEdit, FieldEditApi } from './View3D';
import { FieldChip, ModeChip, type FieldList } from '../sandbox/FieldChips';
import { fieldLocked, lockMessage } from '../lib/fieldLock';
import type { SandboxMode } from '../sandbox/store';

type Snapshot = Pick<Layout, 'bunkers' | 'zones' | 'marks'>;
const snap = (l: Layout): Snapshot => ({ bunkers: l.bunkers, zones: l.zones, marks: l.marks });
/** The folded Bunkers chip shows these three (Goldy: Can, Dorito, Mini wedge). */
const CHIP_BUNKERS = ['can', 'dorito', 'wedge'];
const SHOW_SWATCH = { zones: '#5cb8ff', dead: '#8e8e8e', names: '#ffffff' };
const ZONE_COLORS = ['#ffd24a', '#4ad7ff', '#ff6b9a', '#9bff6b', '#c49bff'];
const DEAD_COLORS = ['#2b2b2b', '#4a4a4a', '#6b6b6b', '#8e8e8e'];

interface Props {
  layoutId: string;
  library: BunkerType[];
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  onBack: () => void;
  /** What Back says (default "Layouts"; "Fields" when opened from Fields). */
  backLabel?: string;
  /** Open in the field walk (true) or the layout editor (false). Unset = walk if the layout has bunkers. */
  walk?: boolean;
  onSection?: (walk: boolean) => void;
  /** Review: view only (players). Layers can be shown or hidden, nothing can be changed. */
  review?: boolean;
  onReview?: (on: boolean) => void;
  /** The Field: stripped down to Make, Walk, and Plan, with two small chips in place of the top bar (no team notes or event). */
  sandbox?: FieldList;
}

export default function Editor({ layoutId, library, settings, onSettings, onBack, backLabel = 'Layouts', walk: walkProp, onSection, review = false, onReview, sandbox }: Props) {
  const [layout, setLayout] = useState<Layout | null>(null);
  // Two sections: the editor builds the layout; the field walk locks the bunkers and has the walk tools.
  const [walk, setWalkState] = useState<boolean | null>(walkProp ?? null);
  const [sunOpen, setSunOpen] = useState(false);
  /** Fields step 2: an event's saved field is locked; "Unlock to fix" opens Build for this visit only. */
  const [unlocked, setUnlocked] = useState(false);
  /** The event layout's top bar: Build's 3D editor sits just under it. */
  const topRef = useRef<HTMLElement>(null);
  const [topBottom, setTopBottom] = useState(0);
  useEffect(() => {
    const el = topRef.current;
    if (!el) return;
    const fit = () => setTopBottom(el.getBoundingClientRect().bottom);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  });
  const [asking, setAsking] = useState(false);
  // Plan: naming bunkers (bunker names are a layer, like lanes and breakouts).
  const [naming, setNaming] = useState(false);
  const [selected, setSelected] = useState<Selection>(null);
  // The rare giant wedge Flip 180° stays hidden behind ⋯ until asked for, per bunker selection.
  const [showFlip, setShowFlip] = useState(false);
  useEffect(() => setShowFlip(false), [selected]);
  const [mode, setMode] = useState<'edit' | 'zone' | 'mark'>('edit');
  const [zoneKind, setZoneKind] = useState<'zone' | 'dead'>('zone');
  const [sight, setSight] = useState<{ x: number; y: number } | null>(null);
  const [markLayer, setMarkLayer] = useState<MarkLayer>('lane');
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<null | { kind: 'rename' } | { kind: 'zoneName'; points: number[] } | { kind: 'renameZone'; id: string } | { kind: 'markName'; id: string }>(null);
  const [menu, setMenu] = useState<null | 'more' | 'share' | 'layers' | 'event' | 'export' | 'note' | 'notes' | 'nxl' | 'saved'>(null);
  const notes = layout?.notes ?? [];
  const openNotes = notes.filter((n) => !n.done).length;
  const [view3d, setView3d] = useState<null | { x: number; y: number }>(null);
  const [ghost, setGhost] = useState<null | { typeId: string; x: number; y: number }>(null);
  const [icons, setIcons] = useState<Record<string, string>>(() => cachedBunkerIcons(library) ?? {});
  const fieldRef = useRef<FieldApi>(null);
  /** The field's 3D view: where the middle of the screen and a finger land on the field. */
  const api3d = useRef<FieldEditApi | null>(null);
  const fieldMakeRef = useRef(false);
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

  useEffect(() => {
    void loadLayout(layoutId).then((l) => {
      setLayout(l ?? null);
      if (!l) return;
      // A locked field asked to open in Build opens in Plan, with the unlock question on top.
      const locked = fieldLocked(l) && !sandbox;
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

  // Auto-save quietly on every change, so nothing is lost if Safari closes.
  useEffect(() => {
    if (!layout) return;
    const h = window.setTimeout(() => void saveLayout(layout), 300);
    return () => window.clearTimeout(h);
  }, [layout]);

  const flash = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  };

  // The newest layout, so changes made in quick succession never work on stale data.
  const layoutRef = useRef<Layout | null>(null);
  layoutRef.current = layout;
  const put = (l: Layout) => {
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

  /** Apply a change and remember the previous state for Undo. */
  const commit = useCallback((fn: (l: Layout) => Layout, before?: Snapshot) => {
    const l = layoutRef.current;
    if (!l) return;
    const next = fn(l);
    if (next === l && !before) return;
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
    const prev = past[past.length - 1];
    setFuture((f) => [snap(layout), ...f]);
    setPast((p) => p.slice(0, -1));
    setLayout({ ...layout, ...prev, updatedAt: Date.now() });
    setSelected(null);
  };
  const redo = () => {
    if (!layout || future.length === 0) return;
    const nxt = future[0];
    setPast((p) => [...p, snap(layout)]);
    setFuture((f) => f.slice(1));
    setLayout({ ...layout, ...nxt, updatedAt: Date.now() });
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
    // The field: lying down whenever a bunker can lie down (Goldy, Dec 13: upright ones are seldom used).
    const made = makeBunker(fieldMakeRef.current && type.orientations.includes('lying') ? { ...type, orientations: ['lying', ...type.orientations.filter((o) => o !== 'lying')] } : type, x, y, settings);
    commit((l) => ({ ...l, bunkers: [...l.bunkers, ...made] }));
    setSelected({ kind: 'bunker', id: made[0].id });
    setMode('edit');
  };

  // ---- Tray: tap to add in the middle of the view, or drag a bunker onto the field ----
  const trayDrag = useRef<null | { typeId: string; sx: number; sy: number; active: boolean; id: number }>(null);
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
        const p = api3d.current ? api3d.current.toField(e.clientX, e.clientY) : fieldRef.current?.clientToField(e.clientX, e.clientY);
        if (p && p[0] >= 0 && p[0] <= FIELD_LENGTH) addBunker(type, p[0], p[1]);
      } else {
        const c = api3d.current?.center() ?? fieldRef.current?.visibleCenter() ?? [FIELD_LENGTH / 4, 60];
        const cur = layoutRef.current;
        const [fx, fy] = cur ? freeSpot(cur, library, type, c[0], c[1], settings.snap ? settings.snapStep : 5) : c;
        addBunker(type, fx, fy);
      }
    };
    const cancel = (e: PointerEvent) => {
      if (trayDrag.current?.id === e.pointerId && !trayDrag.current.active) trayDrag.current = null;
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
    if (layer === 'breakout') setPrompt({ kind: 'markName', id: m.id });
  };

  const onMarkMove = (id: string, points: number[], final: boolean) => {
    const fn = (l: Layout) => ({
      ...l,
      marks: marksOf(l).map((m) => {
        if (m.id !== id) return m;
        const moved = { ...m, points };
        const heights = heights2D(moved, l, library);
        return heights ? { ...moved, heights } : moved;
      }),
    });
    if (final) finishLive(fn);
    else live(fn);
  };

  const startDraw = (id: MarkLayer) => {
    if (!layerShown(settings, id)) onSettings({ layers: { ...settings.layers, [id]: true } });
    setMarkLayer(id);
    setMode('mark');
    setSelected(null);
    setMenu(null);
  };

  // Zones and dead zones are Plan layers too.
  const startZone = (kind: 'zone' | 'dead') => {
    const key = kind === 'dead' ? 'dead' : 'zones';
    if (!shows(settings, key)) onSettings({ show: { ...settings.show, [key]: true } });
    setNaming(false);
    setZoneKind(kind);
    setMode('zone');
    setSelected(null);
    setMenu(null);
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
    await new Promise((r) => setTimeout(r, 50));
    const url = fieldRef.current?.picture(16);
    if (!url) return null;
    const framed = await framePicture(url, layout.event?.name || layout.name, [formatDates(layout.event?.start, layout.event?.end), layout.event?.place].filter(Boolean).join(' · '));
    return dataUrlToFile(framed, safeFileName(layout.name) + '-layout.png');
  };

  const exportPicture = async () => {
    setMenu(null);
    const f = await layoutPicture();
    if (!f) return flash('Could not make the picture');
    const r = await shareFiles([f], layout.name);
    if (r !== 'cancelled') flash(r === 'shared' ? 'Shared' : 'Picture saved');
  };

  const exportEverything = async () => {
    setMenu(null);
    const pic = await layoutPicture();
    const files = [layoutFile(layout), ...(pic ? [pic] : [])];
    const r = await shareFiles(files, layout.name);
    if (r !== 'cancelled') flash(r === 'shared' ? 'Shared' : 'Files saved');
  };

  const setEvent = (patch: Partial<EventInfo>) => put({ ...layout, event: { ...layout.event, ...patch }, updatedAt: Date.now() });
  const trayTypes = library.filter((t) => t.id !== 'startbase');

  const save = async (msg = 'Saved on this iPad') => {
    let l: Layout = { ...layout, savedAt: Date.now() };
    // "Delete underlay after layout is saved" (on unless turned off): the photo is only for tracing.
    const old = l.backdrop;
    if (old && settings.keepPhotoAfterSave !== true) {
      const { backdrop: _gone, ...rest } = l;
      l = rest;
      void deletePhoto(old.photo);
    }
    put(l);
    await saveLayout(l);
    flash(old && !l.backdrop ? msg + ' · photo removed' : msg);
  };

  const goSection = (toWalk: boolean) => {
    // Into Build on a locked field: ask first (Unlock to fix).
    if (!toWalk && !unlocked && layout && !sandbox && fieldLocked(layout)) {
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
      void save(sandbox ? 'Saved' : 'Saved · bunkers are locked while you walk');
    } else {
      setSight(null);
      setSunOpen(false);
    }
    setWalkState(toWalk);
    onSection?.(toWalk);
  };
  const inWalk = walk === true;
  /**
   * Building a field: no 2D at all, bunkers are built right in bird's-eye and walking 3D (Goldy, Dec 13 for free
   * fields; Dec 15 "Yes, 3D everywhere" for event layouts too).
   */
  const fieldMake = !inWalk;
  fieldMakeRef.current = fieldMake;
  /** The Field's Make, Walk, and Plan (the right chip). Walking out of Make stays in 3D (Goldy: never leave 3D). */
  const fieldMode: SandboxMode = !inWalk ? 'make' : review ? 'walk' : 'plan';
  const goFieldMode = (m: SandboxMode) => {
    if (m === 'make') {
      if (inWalk) goSection(false);
      onReview?.(false);
      return;
    }
    if (!inWalk) {
      setView3d({ x: 12, y: 60 });
      goSection(true);
    }
    setSelected(null);
    if (m === 'walk') {
      setMode('edit');
      setNaming(false);
    }
    onReview?.(m === 'walk');
  };
  if (!fieldMake) api3d.current = null;

  const copyCode = async () => {
    const code = layoutToCode(layout);
    try {
      await navigator.clipboard.writeText(code);
      flash('Layout code copied');
    } catch {
      flash('Could not copy. Try Share as file.');
    }
    setMenu(null);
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
  const placePhoto = async (read: Promise<{ url: string; w: number; h: number }>) => {
    try {
      let { url, w, h } = await read;
      const nxl = isNxlMap(w, h);
      if (nxl) ({ url, w, h } = await cropNxlMap(url, w));
      const id = newId();
      await savePhoto(id, url);
      const l = layoutRef.current;
      if (!l) return;
      const old = l.backdrop;
      // A new photo keeps the old see-through amount.
      const bd = nxl ? exactBackdrop(id, w, h) : fittedBackdrop(id, w, h);
      put({ ...l, backdrop: { ...bd, fade: old?.fade ?? START_FADE }, updatedAt: Date.now() });
      if (old) void deletePhoto(old.photo);
      setSelected(null);
      setMode('edit');
      setMenu(null);
      if (nxl) flash('NXL layout placed on the field');
    } catch {
      flash('Could not open that picture');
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
    const bd = p.kind === 'nxl' || !p.fit ? exactBackdrop(id, p.w, p.h) : { photo: id, w: p.w, h: p.h, ...p.fit, fade: 0, set: true };
    put({ ...l, backdrop: { ...bd, fade: old?.fade ?? START_FADE }, updatedAt: Date.now() });
    if (old) void deletePhoto(old.photo);
    setSelected(null);
    setMode('edit');
    setMenu(null);
    flash(p.kind === 'nxl' ? 'NXL layout placed on the field' : 'Saved field placed where it was set');
  };
  const pickPhoto = (file: File | undefined) => file && placePhoto(readPhotoFile(file));
  const removePhoto = () => {
    const l = layoutRef.current;
    if (!l?.backdrop) return;
    const old = l.backdrop.photo;
    const { backdrop: _gone, ...rest } = l;
    put({ ...rest, updatedAt: Date.now() });
    void deletePhoto(old);
    flash('Photo removed');
  };
  // Build: bunkers marked as right ("set"). Start boxes don't count.
  const countable = layout.bunkers.filter((b) => typeById(library, b.typeId)?.shape !== 'startbase');
  const setCount = countable.filter((b) => b.set).length;
  const allSet = countable.length > 0 && setCount === countable.length;
  const setBunker = (id: string, on: boolean) => {
    onBunkerChange(id, { set: on || undefined }, true);
    if (on) {
      const l = layoutRef.current;
      const left = l ? l.bunkers.filter((b) => !b.set && typeById(library, b.typeId)?.shape !== 'startbase').length : 1;
      setSelected(null);
      flash(left === 0 ? 'Every bunker is set · the layout is done' : `Set · ${left} to go`);
    }
  };
  const adjustingPhoto = !inWalk && !!layout.backdrop && !layout.backdrop.set && !layout.backdrop.hidden;

  const ghostType = ghost ? typeById(library, ghost.typeId) : undefined;
  const ghostPx = ghostType ? footprintRadius(ghostType, 'upright') * 2 * (fieldRef.current?.pxPerFt() ?? 5) : 0;

  const dupBunker = (id: string) => {
    const b = layout.bunkers.find((x) => x.id === id);
    const t = b && typeById(library, b.typeId);
    if (!t) return;
    const r = duplicateBunker(layout, id, settings, t);
    commit(() => r.layout);
    if (r.newId) setSelected({ kind: 'bunker', id: r.newId });
  };
  const dropBunker = (id: string) => {
    commit((l) => removeBunker(l, id, settings.mirror));
    setSelected(null);
  };
  const fieldEdit: FieldEdit | undefined = fieldMake
    ? {
        snap: settings.snap,
        selected: selected?.kind === 'bunker' ? selected.id : null,
        onSelect: (id) => setSelected(id ? { kind: 'bunker', id } : null),
        onChange: onBunkerChange,
        onRemove: dropBunker,
        onSet: setBunker,
        onMore: () => setMenu('more'),
        undo: { can: past.length > 0, canRedo: future.length > 0, undo, redo },
        photo: layout.backdrop ? { bd: layout.backdrop, img: photoImg, adjust: adjustingPhoto, onChange: changeBackdrop } : undefined,
        api: api3d,
      }
    : undefined;

  const trayCard = (
    <FloatCard
      id="bunkers"
      title="Bunkers"
      className="fc-bunkers"
      zoneClass={fieldMake ? 'z-3d' : 'z-field'}
      start={{ open: !document.documentElement.classList.contains('phone'), fx: 1, fy: 0 }}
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
      <div className="tray-tools">
        <Toggle on={settings.snap} label="Snap" onClick={() => onSettings({ snap: !settings.snap })} />
        <Toggle on={settings.mirror} label="Mirror" onClick={() => onSettings({ mirror: !settings.mirror })} />
      </div>
    </FloatCard>
  );

  return (
    <div className="editor">
      {sandbox ? (
        <>
          <PageTools page="sandbox" noTheme />
          <FieldChip id={layout.id} name={layout.name} list={sandbox} onRename={() => setPrompt({ kind: 'rename' })} />
          {!(view3d || fieldMake) && (
            <ModeChip mode={fieldMode} onMode={goFieldMode} onMore={() => setMenu('more')}>
              {!review && (
                <>
                  <button className="btn icon" onClick={undo} disabled={past.length === 0} aria-label="Undo">↶</button>
                  <button className="btn icon" onClick={redo} disabled={future.length === 0} aria-label="Redo">↷</button>
                </>
              )}
            </ModeChip>
          )}
        </>
      ) : (
      <header ref={topRef} className={"topbar" + (inWalk ? " walk-top" : "")}>
        <HomeButton />
        <button className="btn" onClick={onBack}>‹ {backLabel}</button>
        <div className="row gap-s title-wrap">
          <span className={'section-tag' + (review ? ' review' : inWalk ? ' walk' : '')}>{review ? 'Review' : inWalk ? 'Plan' : 'Build'}</span>
          <button className="title-btn" onClick={() => !review && setPrompt({ kind: 'rename' })} title="Rename">
            {layout.name}
          </button>
          {inWalk && !review && (
            <button className={'btn notes-chip' + (openNotes ? ' has' : '')} onClick={() => setMenu('notes')}>📝 Notes {openNotes > 0 && <b>{openNotes}</b>}</button>
          )}
        </div>
        <div className="row gap-s top-actions">
          {!review && (
            <>
              <button className="btn undo-big" onClick={undo} disabled={past.length === 0} aria-label="Undo">
                <span className="undo-arrow">↶</span> Undo
              </button>
              <button className="btn icon" onClick={redo} disabled={future.length === 0} aria-label="Redo">↷</button>
            </>
          )}
          {review ? (
            <>
              <button className="btn note-btn" onClick={() => setMenu('notes')}>📝 Notes {openNotes > 0 && <b>{openNotes}</b>}</button>
              <button className="btn primary" onClick={() => { setSelected(null); onReview?.(false); }}>✎ Plan (edit)</button>
            </>
          ) : inWalk ? (
            <>
              <button className="btn" onClick={() => goSection(false)}>{!sandbox && fieldLocked(layout) ? '🔒 Unlock to fix' : '✎ Edit layout'}</button>
              <button className="btn" onClick={() => { setSelected(null); setMode('edit'); setNaming(false); onReview?.(true); }}>👁 Review</button>
            </>
          ) : (
            <>
              {countable.length > 0 && (
                <span className={'set-chip' + (allSet ? ' done' : '')}>{allSet ? '✓ All set' : `${setCount} of ${countable.length} set`}</span>
              )}
              <button className={'btn primary walk-btn' + (allSet ? ' all-set' : '')} onClick={() => goSection(true)}>Save &amp; plan ›</button>
            </>
          )}
          {inWalk && <DimSwitch is3d={false} onChange={(to3d) => to3d && setView3d({ x: 12, y: 60 })} />}
          <button className="btn icon" onClick={() => setMenu('more')} aria-label="More">⋯</button>
          <PageTools page={review ? 'review-walk' : inWalk ? 'plan-walk' : 'build-editor'} />
        </div>
      </header>
      )}

      <div className="editor-body">
        <main className="field-area">
          {!fieldMake && <FieldCanvas
            ref={fieldRef}
            layout={layout}
            library={library}
            settings={settings}
            selected={selected}
            mode={mode}
            zoneKind={zoneKind}
            sight={inWalk ? sight : null}
            locked={inWalk}
            build={!inWalk}
            tapBunkers={inWalk && !review && naming}
            zonesEditable={inWalk && !review && !naming}
            sun={inWalk && settings.sunShadows2d ? sunOf(settings.sun) : null}
            backdrop={inWalk ? null : layout.backdrop}
            backdropImg={photoImg}
            adjustPhoto={adjustingPhoto}
            onBackdropChange={(patch) => changeBackdrop(patch)}
            onSightMove={(x, y) => setSight({ x, y })}
            onSelect={(sel) => setSelected(review || (inWalk && sel && sel.kind !== 'mark' && sel.kind !== 'zone' && !(naming && sel.kind === 'bunker')) ? null : sel)}
            onBunkerChange={onBunkerChange}
            onZoneMove={onZoneMove}
            onZoneDrawn={(points) => setPrompt({ kind: 'zoneName', points })}
            markLayer={markLayer}
            onMarkDrawn={onMarkDrawn}
            onDoubleTapEmpty={(x, y) => setView3d({ x, y })}
            onMarkMove={onMarkMove}
          />}

          {!inWalk && !fieldMake && trayCard}

          {inWalk && (
            <WalkColumn
              where="2d"
              className="in-2d"
              sections={[
                {
                  title: 'Show',
                  items: [
                    ...LAYERS.map((x) => {
                      const on = layerShown(settings, x.id);
                      return { key: x.id, label: SHORT[x.id], icon: WALK_ICON.dot(x.color), color: x.color, on, onClick: () => showLayer(x.id, !on) };
                    }),
                    ...([
                      ['zones', 'Zones', WALK_ICON.zone],
                      ['dead', 'Dead zones', WALK_ICON.dead],
                      ['names', 'Names', WALK_ICON.names],
                    ] as const).map(([k, label, icon]) => {
                      const on = shows(settings, k);
                      return { key: k, label, icon, color: k === 'zones' ? '#5cb8ff' : k === 'dead' ? '#8e8e8e' : undefined, on, onClick: () => onSettings({ show: { ...settings.show, [k]: !on } }) };
                    }),
                  ],
                },
                {
                  title: mode !== 'edit' || naming ? (naming ? 'Tap a bunker to name it' : 'Drawing') : 'Draw',
                  items: review
                    ? []
                    : mode !== 'edit' || naming
                      ? [{ key: 'done', label: 'Done', icon: WALK_ICON.done, on: true, onClick: () => { setMode('edit'); setNaming(false); setSelected(null); } }]
                      : [
                          ...LAYERS.map((x) => ({ key: 'add-' + x.id, label: SHORT_ONE[x.id], icon: WALK_ICON.plus(x.color), onClick: () => startDraw(x.id) })),
                          { key: 'add-zone', label: '+ Zone', icon: WALK_ICON.plus(SHOW_SWATCH.zones), onClick: () => startZone('zone') },
                          { key: 'add-dead', label: '+ Dead zone', icon: WALK_ICON.plus(SHOW_SWATCH.dead), onClick: () => startZone('dead') },
                          { key: 'add-names', label: '+ Names', icon: WALK_ICON.plus('#6b7280'), onClick: startNaming },
                        ],
                },
                {
                  title: 'View',
                  items: [
                    { key: 'sight', label: 'Sightlines', icon: WALK_ICON.sight, on: !!sight, onClick: () => setSight(sight ? null : { x: 22, y: 60 }) },
                    { key: 'sun', label: 'Sun', icon: WALK_ICON.sun, on: sunOpen || !!settings.sunShadows2d, onClick: () => setSunOpen(!sunOpen) },
                    { key: 'picture', label: 'Picture', icon: WALK_ICON.picture, onClick: () => void exportPicture() },
                  ],
                },
              ]}
            />
          )}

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
          {adjustingPhoto && layout.backdrop && <PhotoLineUp bd={layout.backdrop} onChange={changeBackdrop} />}

          {inWalk && sunOpen && (
            <SunPanel
              spot={settings.sun}
              onChange={(sun) => onSettings({ sun, sunShadows2d: true })}
              onClose={() => setSunOpen(false)}
              show2d={!!settings.sunShadows2d}
              onShow2d={(on) => onSettings({ sunShadows2d: on })}
            />
          )}

          {!inWalk && !fieldMake && selBunker && selType && selBunker.set && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <BunkerIcon t={selType} o={selBunker.orientation} size={36} byType={settings.colorByType} />
                <strong>{selType.name}</strong>
                <span className="set-chip done">✓ Set</span>
                <span className="spacer" />
                <button className="btn" onClick={() => setBunker(selBunker.id, false)}>Unset to change it</button>
              </div>
              <p className="muted small">
                This bunker is set, so it can't be moved or turned by accident.
                {settings.mirror && selBunker.twinId ? ' Its mirror twin is set too.' : ''}
              </p>
            </div>
          )}

          {!inWalk && !fieldMake && selBunker && selType && !selBunker.set && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <BunkerIcon t={selType} o={selBunker.orientation} size={36} byType={settings.colorByType} />
                <strong>{selType.name}</strong>
                {/* Rare (Goldy): a lying giant wedge can be flipped over. Tucked behind ⋯ so it's not normally seen. */}
                {canFlipOver(selType, selBunker.orientation) && (
                  showFlip ? (
                    <button className={'btn seg' + (selBunker.over ? ' on' : '')} onClick={() => onBunkerChange(selBunker.id, { over: !selBunker.over }, true)}>Flip 180°</button>
                  ) : (
                    <button className="btn" aria-label="More options" onClick={() => setShowFlip(true)}>⋯</button>
                  )
                )}
                <span className="spacer" />
                <button className="btn set-btn" onClick={() => setBunker(selBunker.id, true)}>✓ Set</button>
                {selType.orientations.length > 1 &&
                  selType.orientations.map((o) => (
                    <button key={o} className={'btn seg' + (selBunker.orientation === o ? ' on' : '')} onClick={() => onBunkerChange(selBunker.id, { orientation: o }, true)}>
                      {ORIENTATION_LABEL[o]}
                    </button>
                  ))}
              </div>
              <div className="row gap-s wrap">
                {(() => {
                  // Snap on: arrows turn 30 degrees (snake beams: to the next 15 degree line or set beam's angle).
                  // Snap off or a snake beam: ± turns 1 degree for exact angles.
                  const rule = turnRule(selBunker.typeId, settings.snap, layout.bunkers, selBunker.id);
                  const turn = (rot: number) => onBunkerChange(selBunker.id, { rot }, true);
                  const fine = rule.step === 0;
                  const big = rule.step ? `${rule.step}°` : '';
                  return (
                    <>
                      <button className="btn" aria-label="Turn back to the last stop" onClick={() => turn(nextStop(selBunker.rot, -1, rule))}>⟲ {big}</button>
                      {fine && <button className="btn" aria-label="Turn back 1 degree" onClick={() => turn(normRot(selBunker.rot - 1))}>−1°</button>}
                      <span className="rot-readout">{Math.round(selBunker.rot * 10) / 10}°</span>
                      {fine && <button className="btn" aria-label="Turn on 1 degree" onClick={() => turn(normRot(selBunker.rot + 1))}>+1°</button>}
                      <button className="btn" aria-label="Turn on to the next stop" onClick={() => turn(nextStop(selBunker.rot, 1, rule))}>⟳ {big}</button>
                    </>
                  );
                })()}
                <button className="btn" onClick={() => onBunkerChange(selBunker.id, { rot: normRot(selBunker.rot + 90) }, true)}>90°</button>
                <span className="spacer" />
                <button className="btn" onClick={() => dupBunker(selBunker.id)}>
                  Duplicate
                </button>
                <button className="btn danger" onClick={() => dropBunker(selBunker.id)}>
                  Delete{settings.mirror && selBunker.twinId ? ' both' : ''}
                </button>
              </div>
              <p className="muted small">
                {selType.name} · drag to move · twist two fingers or use the round handle to turn
                {settings.mirror && selBunker.twinId ? ' · its mirror twin is outlined in yellow' : ''}
              </p>
            </div>
          )}

          {inWalk && !review && naming && selBunker && selType && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <BunkerIcon t={selType} o={selBunker.orientation} size={36} byType={settings.colorByType} />
                <input
                  className="text-input slim"
                  placeholder={`Name it (e.g. Viper) · ${selType.name}`}
                  key={selBunker.id}
                  value={selBunker.name ?? ''}
                  autoFocus
                  onChange={(e) => {
                    const name = e.target.value;
                    put({ ...layout, bunkers: layout.bunkers.map((b) => (b.id === selBunker.id ? { ...b, name } : b)), updatedAt: Date.now() });
                  }}
                />
                {settings.mirror && selBunker.twinId && <span className="muted small">Its mirror twin keeps its own name.</span>}
              </div>
              <p className="muted small">{displayName(selBunker, selType)} · bunker names are a layer: turn them on or off in Layers.</p>
            </div>
          )}

          {inWalk && !review && selZone && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <strong className="zone-name">{selZone.name}</strong>
                <button className="btn" onClick={() => setPrompt({ kind: 'renameZone', id: selZone.id })}>Rename</button>
                {(selZone.dead ? DEAD_COLORS : ZONE_COLORS).map((c) => (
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
              </div>
              <p className="muted small">{selZone.dead ? 'Dead zone. ' : ''}Drag the zone to move it, or drag the white dots to stretch it. Moves and shots logged inside it get its name.</p>
            </div>
          )}

          {selMark && (
            <div className="inspector">
              <div className="row gap-s wrap">
                <span className="swatch on" style={{ background: layerInfo(selMark.layer).color }} />
                <strong>{layerInfo(selMark.layer).one}</strong>
                <input
                  className="text-input slim"
                  placeholder="Name it (optional)"
                  value={selMark.name ?? ''}
                  onChange={(e) => {
                    const name = e.target.value;
                    put({ ...layout, marks: marksOf(layout).map((m) => (m.id === selMark.id ? { ...m, name } : m)), updatedAt: Date.now() });
                  }}
                />
                <span className="spacer" />
                <button
                  className="btn danger"
                  onClick={() => {
                    commit((l) => ({ ...l, marks: marksOf(l).filter((m) => m.id !== selMark.id) }));
                    setSelected(null);
                  }}
                >
                  Delete
                </button>
              </div>
              <p className="muted small">Hide the {layerInfo(selMark.layer).name.toLowerCase()} layer to keep it from being changed.</p>
            </div>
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
      {prompt?.kind === 'zoneName' && (
        <TextPrompt
          title={zoneKind === 'dead' ? 'Name this dead zone' : 'Name this zone'}
          placeholder={zoneKind === 'dead' ? 'e.g. No-go corner' : 'e.g. Gateway'}
          okLabel={zoneKind === 'dead' ? 'Add dead zone' : 'Add zone'}
          onOk={(v) => {
            const dead = zoneKind === 'dead';
            const z: Zone = dead
              ? { id: newId(), name: v.trim() || 'Dead zone', points: prompt.points, color: DEAD_COLORS[0], dead: true }
              : { id: newId(), name: v.trim() || 'Zone', points: prompt.points, color: ZONE_COLORS[layout.zones.length % ZONE_COLORS.length] };
            commit((l) => ({ ...l, zones: [...l.zones, z] }));
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === 'renameZone' && (
        <TextPrompt
          title="Rename zone"
          initial={layout.zones.find((z) => z.id === prompt.id)?.name}
          okLabel="Rename"
          onOk={(v) => {
            commit((l) => ({ ...l, zones: l.zones.map((z) => (z.id === prompt.id ? { ...z, name: v.trim() || z.name } : z)) }));
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}

      {prompt?.kind === 'markName' && (
        <TextPrompt
          title="Name this breakout"
          placeholder="e.g. Snake runner (optional)"
          okLabel="Save"
          onOk={(v) => {
            if (v.trim()) put({ ...layout, marks: marksOf(layout).map((m) => (m.id === prompt.id ? { ...m, name: v.trim() } : m)), updatedAt: Date.now() });
            setPrompt(null);
          }}
          onClose={() => setPrompt(null)}
        />
      )}

      {menu === 'layers' && (
        <Sheet title="Plan layers" onClose={() => setMenu(null)}>
          <p className="muted small">Each layer is hidden until you turn it on, and can only be changed while it is on. Everyone on staff sees the same layers.</p>
          <div className="menu-list">
            {LAYERS.map((x) => {
              const on = layerShown(settings, x.id);
              const n = marksOf(layout).filter((m) => m.layer === x.id).length;
              return (
                <div key={x.id} className="menu-row layer-row">
                  <span className="swatch on" style={{ background: x.color }} />
                  <span className="layer-name">
                    {x.name} <span className="muted small">({n})</span>
                  </span>
                  <Toggle on={on} label={on ? 'Shown' : 'Hidden'} onClick={() => showLayer(x.id, !on)} />
                  <button
                    className="btn primary"
                    disabled={!on}
                    onClick={() => startDraw(x.id)}
                  >
                    Draw
                  </button>
                </div>
              );
            })}
          </div>
          <div className="menu-list">
            {(
              [
                ['zones', 'Zones', SHOW_SWATCH.zones],
                ['dead', 'Dead zones', SHOW_SWATCH.dead],
                ['names', 'Bunker names', SHOW_SWATCH.names],
              ] as const
            ).map(([k, name, color]) => {
              const on = shows(settings, k);
              return (
                <div key={k} className="menu-row layer-row">
                  <span className="swatch on" style={{ background: color }} />
                  <span className="layer-name">{name}</span>
                  <Toggle on={on} label={on ? 'Shown' : 'Hidden'} onClick={() => onSettings({ show: { ...settings.show, [k]: !on } })} />
                  <button className="btn primary" disabled={!on} onClick={() => (k === 'names' ? startNaming() : startZone(k === 'dead' ? 'dead' : 'zone'))}>
                    {k === 'names' ? 'Name' : 'Draw'}
                  </button>
                </div>
              );
            })}
          </div>
          <p className="muted small">Tip: you can also mark these while walking the field in 3D.</p>
        </Sheet>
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
        <Sheet title="Save or send this layout" onClose={() => setMenu(null)}>
          <div className="menu-list">
            <button className="btn" onClick={() => void exportPicture()}>Picture of the layout</button>
            <button
              className="btn"
              onClick={async () => {
                setMenu(null);
                const r = await shareLayoutFile(layout);
                if (r !== 'cancelled') flash(r === 'shared' ? 'Shared' : 'File saved');
              }}
            >
              Layout file (opens in Dodgy)
            </button>
            <button className="btn primary" onClick={() => void exportEverything()}>Everything: layout file and picture</button>
            <button className="btn" onClick={() => void copyCode()}>Copy layout code</button>
          </div>
          <p className="muted small">The picture shows the shown layers and zones. For a 3D picture, open 3D and tap Picture.</p>
        </Sheet>
      )}


      {(menu === 'note' || menu === 'notes') && (
        <NotesSheet
          layout={layout}
          me={settings.me}
          onMe={(me) => onSettings({ me })}
          onNotes={(fn) => {
            const before = layoutRef.current?.notes ?? [];
            commit((l) => ({ ...l, notes: fn(l.notes ?? []) }));
            sync.push(before, layoutRef.current?.notes ?? []);
          }}
          online={!!settings.online}
          team={settings.team}
          syncStatus={sync.status}
          onOnline={(online, team) => onSettings({ online, team })}
          onClose={() => setMenu(null)}
          flash={flash}
        />
      )}

      {menu === 'nxl' && (
        <Sheet title="NXL layouts" onClose={() => setMenu(null)}>
          <p className="muted small">Lands exactly on the field, already set. Add new ones in the Library.</p>
          <NxlLayouts onPickBuiltIn={(m, style) => void placePhoto(readMap(m, style))} onPickPic={(p) => void placePic(p)} />
        </Sheet>
      )}

      {menu === 'saved' && (
        <Sheet title="Saved fields" onClose={() => setMenu(null)}>
          <p className="muted small">Photos uploaded and set under a layout, in Build or Fields. Each lands where it was set.</p>
          <SavedFields match={layout.name} onPick={(p) => void placePic(p)} />
        </Sheet>
      )}

      {menu === 'more' && (
        <Sheet title="More" onClose={() => setMenu(null)}>
          <div className="menu-list">
            {!inWalk && <button className="btn primary" onClick={() => { setMenu(null); void save(); }}>Save now (stay in the editor)</button>}
            {!sandbox && <button className="btn" onClick={() => setMenu('event')}>Tournament details…</button>}
            {sandbox && !view3d && !fieldMake && <button className="btn" onClick={() => { setMenu(null); setView3d({ x: 12, y: 60 }); }}>Switch to 3D</button>}
            <button className="btn" onClick={() => setMenu('export')}>Save or send (picture, file, code)…</button>
            <button className="btn" onClick={() => { fieldRef.current?.fit(); setMenu(null); }}>Fit field to screen</button>
            <label className="menu-row">
              <span>Snap magnet pulls to</span>
              <select value={settings.snapStep} onChange={(e) => onSettings({ snapStep: parseFloat(e.target.value) })}>
                <option value={10}>Grid lines (every 10 ft)</option>
                <option value={5}>Grid lines and halfway (every 5 ft)</option>
                <option value={2.5}>Every 2.5 ft</option>
                <option value={1}>Every foot</option>
              </select>
            </label>
            <div className="menu-row">
              <span>Bunker colors</span>
              <select
                value={PALETTES.findIndex((p) => p.body === palette.body && p.cap === palette.cap)}
                onChange={(e) => {
                  const p = PALETTES[parseInt(e.target.value, 10)];
                  if (p) onSettings({ bodyColor: p.body, capColor: p.cap });
                }}
              >
                {PALETTES.map((p, i) => (
                  <option key={p.name} value={i}>{p.name}</option>
                ))}
                <option value={-1} disabled>Custom</option>
              </select>
            </div>
            <div className="menu-row">
              <span>Body</span>
              <input type="color" value={palette.body} onChange={(e) => onSettings({ bodyColor: e.target.value })} aria-label="Body color" />
              <span>Tops and ends</span>
              <input type="color" value={palette.cap} onChange={(e) => onSettings({ capColor: e.target.value })} aria-label="Top and end color" />
            </div>
            <label className="menu-row">
              <span>Color each bunker type differently (2D)</span>
              <input type="checkbox" checked={settings.colorByType} onChange={(e) => onSettings({ colorByType: e.target.checked })} />
            </label>
            <label className="menu-row">
              <span>Show bunker codes</span>
              <input type="checkbox" checked={settings.showCodes} onChange={(e) => onSettings({ showCodes: e.target.checked })} />
            </label>
            {!inWalk && (
              <div className="photo-menu">
                <h3>🖼 Field photo</h3>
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
                  <button className="btn" onClick={() => photoInput.current?.click()}>⬆ Upload photo</button>
                  <button className="btn" onClick={() => setMenu('nxl')}>🗺 NXL layouts</button>
                  <button className="btn" onClick={() => setMenu('saved')}>📁 Saved fields</button>
                </div>
                {layout.backdrop && (
                  <div className="photo-btns">
                    <button className="btn" onClick={() => { changeBackdrop({ set: false, hidden: false }); setSelected(null); setMode('edit'); setMenu(null); }}>Line up photo</button>
                    <button className="btn danger" onClick={() => { removePhoto(); }}>Remove</button>
                  </div>
                )}
                <label className="menu-row">
                  <span>Delete underlay after layout is saved</span>
                  <input type="checkbox" checked={settings.keepPhotoAfterSave !== true} onChange={(e) => onSettings({ keepPhotoAfterSave: !e.target.checked })} />
                </label>
              </div>
            )}
            <p className="muted small">
              Last saved: {layout.savedAt ? new Date(layout.savedAt).toLocaleString() : 'not yet'}. Changes also save on their own as you work.
            </p>
          </div>
        </Sheet>
      )}

      {(view3d || fieldMake) && (
        <Suspense fallback={<div className="overlay-loading">Loading 3D…</div>}>
          <View3D
            key={(settings.viewStyle ?? 'standard') + (fieldMake ? ':field' : '')}
            layout={layout}
            library={library}
            start={view3d ?? { x: 12, y: 60 }}
            edit={fieldEdit}
            grab={sandbox && inWalk ? { onChange: onBunkerChange } : undefined}
            fieldBar={sandbox ? { mode: fieldMode, onMode: goFieldMode, onMore: () => setMenu('more') } : undefined}
            // An event layout's Build keeps its own top bar (Back, Undo, set count, Save & plan); 3D sits under it.
            top={!sandbox && fieldMake ? topBottom : undefined}
            settings={settings}
            onSettings={onSettings}
            onClose={() => setView3d(null)}
            review={review}
            build={!inWalk}
            sandbox={!!sandbox}
            onReview={(on) => onReview?.(on)}
            onNote={() => setMenu('notes')}
            noteCount={openNotes}
            onAddMark={review || !inWalk ? undefined : (m) => commit((l) => ({ ...l, marks: [...(l.marks ?? []), m] }))}
            onUpdateMark={review || !inWalk ? undefined : (m, final) => {
              const fn = (l: Layout) => ({ ...l, marks: marksOf(l).map((x) => (x.id === m.id ? m : x)) });
              if (final) finishLive(fn);
              else live(fn);
            }}
          >
            {fieldMake && !adjustingPhoto && trayCard}
            {fieldMake && adjustingPhoto && layout.backdrop && <PhotoLineUp bd={layout.backdrop} onChange={changeBackdrop} />}
          </View3D>
        </Suspense>
      )}

      {asking && (
        <Confirm
          title="🔒 Field in use"
          message={lockMessage(layout)}
          okLabel="Unlock to fix"
          onOk={() => {
            setAsking(false);
            setUnlocked(true);
            setSelected(null);
            setMode('edit');
            setNaming(false);
            setSight(null);
            setSunOpen(false);
            setWalkState(false);
            onSection?.(false);
          }}
          onClose={() => setAsking(false)}
        />
      )}
      <Toast text={toast} />
    </div>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button className={'btn toggle' + (on ? ' on' : '')} onClick={onClick} aria-pressed={on}>
      <span className="dot" />
      {label}
    </button>
  );
}
