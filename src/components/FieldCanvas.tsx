import { flushSync } from 'react-dom';
import FitBar from './FitBar';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { familyIndex, look, tint } from '../lib/look';
import Konva from 'konva';
import { Arrow, Circle, Ellipse, Group, Image as KImage, Layer, Line, Rect, Shape, Stage, Text, Transformer } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { Backdrop, BunkerType, Layout, Mark, MarkLayer, PlacedBunker, Settings, SunSpot, Zone } from '../lib/types';
import { LAYERS, layerInfo, layerShown, marksOf, shows } from '../lib/marks';
import { FIELD_LENGTH, FIELD_WIDTH, GRID } from '../lib/types';
import { DRAW_SCALE, palette, softBox, footprint, wedgeBox, tiltShape, footprintRadius, modelOf, placedHeight, scaleOutline, sideProfile, slopeBand, typeById } from '../lib/library';
import { alignedCrossings, alignedEdges, clampToField, everyStep, magnetSnap, normRot, touchNeighbor, turnRule, turnTo } from '../lib/edit';
import { drawTurnHandle, hitTurnHandle, turnHandle } from './turnHandle';

Konva.hitOnDragEnabled = true;

export type Selection = { kind: 'bunker' | 'zone' | 'mark'; id: string } | null;

export interface FieldApi {
  clientToField: (cx: number, cy: number) => [number, number] | null;
  visibleCenter: () => [number, number];
  pxPerFt: () => number;
  fit: () => void;
  /** A picture of the whole field (bunkers, zones and shown layers), as a PNG data URL. */
  picture: (pxPerFt?: number) => string | null;
}

interface Props {
  layout: Layout;
  library: BunkerType[];
  settings: Settings;
  selected: Selection;
  mode: 'edit' | 'zone' | 'mark';
  /** Which field walk layer is being drawn in 'mark' mode. */
  markLayer?: MarkLayer;
  onMarkDrawn?: (layer: MarkLayer, points: number[]) => void;
  onSelect: (s: Selection) => void;
  onBunkerChange: (id: string, patch: Partial<PlacedBunker>, final: boolean) => void;
  onZoneMove: (id: string, points: number[], final: boolean) => void;
  onZoneDrawn: (points: number[]) => void;
  /** Which kind of zone a drawing makes. */
  zoneKind?: 'zone' | 'dead';
  onDoubleTapEmpty: (x: number, y: number) => void;
  /** Line of sight: where the viewer stands, or null when sight is off. */
  sight?: { x: number; y: number } | null;
  onSightMove?: (x: number, y: number) => void;
  /** A mark's points were dragged (selected mark, handles). */
  onMarkMove?: (id: string, points: number[], final: boolean) => void;
  /** Field walk: bunkers and zones can't be moved or changed (layers still can). */
  locked?: boolean;
  /** Build: no layers at all (no lanes, bounces, breakouts, bunker names, zones or dead zones). */
  build?: boolean;
  /** Plan: zones and dead zones are layers, so they can be changed while bunkers are locked. */
  zonesEditable?: boolean;
  /** Plan, naming bunkers: locked bunkers can still be tapped to pick one. */
  tapBunkers?: boolean;
  /** Sun shadows on the field, or null for none. */
  sun?: SunSpot | null;
  /** A field photo under the layout (shown instead of grass). */
  backdrop?: Backdrop | null;
  backdropImg?: HTMLImageElement | null;
  /** Photo is being placed: one finger moves it, two fingers zoom and turn it. Bunkers can't be touched. */
  adjustPhoto?: boolean;
  onBackdropChange?: (patch: Partial<Backdrop>, final: boolean) => void;
}

const MARGIN = 7; // feet of space around the field
const NO_SNAPS: number[] = [];
/** Hold the turn handle this long without moving, then drag to move the whole bunker (Goldy). */
const HOLD_MS = 300;
/** The turn handle is drawn as a turning arrow (and a move cross while moving). */
const styleAnchor = (a: Konva.Rect) => {
  if (a.hasName('rotater')) {
    a.sceneFunc(drawTurnHandle);
    a.hitFunc(hitTurnHandle);
  }
};

const FieldCanvas = forwardRef<FieldApi, Props>(function FieldCanvas(props, ref) {
  // Steady handlers, so dragging one bunker doesn't redraw all the others.
  const propsRef = useRef(props);
  propsRef.current = props;
  const selectBunker = useCallback((id: string) => propsRef.current.onSelect({ kind: 'bunker', id }), []);
  const selectMark = useCallback((id: string) => propsRef.current.onSelect({ kind: 'mark', id }), []);
  const moveMark = useCallback((id: string, pts: number[], final: boolean) => propsRef.current.onMarkMove?.(id, pts, final), []);
  const touchBunker = useCallback((b: PlacedBunker, x: number, y: number) => touchNeighbor(b, x, y, propsRef.current.layout, propsRef.current.library), []);
  const changeBunker = useCallback((id: string, patch: Partial<PlacedBunker>, final: boolean) => propsRef.current.onBunkerChange(id, patch, final), []);
  const { layout, library, settings, selected, mode } = props;
  // Snap on: 30 degree steps (snake beams: free, settling on 15 degree lines). Snap off: exact. Set snake beams add a stop.
  const selTurn = useMemo(() => {
    const b = selected?.kind === 'bunker' ? layout.bunkers.find((x) => x.id === selected.id) : undefined;
    return turnRule(b?.typeId ?? '', settings.snap, layout.bunkers, b?.id);
  }, [selected, layout.bunkers, settings.snap]);
  const rotSnaps = useMemo(() => (selTurn.step ? everyStep(selTurn.step, selTurn.base) : NO_SNAPS), [selTurn]);
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const photoTrRef = useRef<Konva.Transformer>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [drawing, setDrawing] = useState<number[] | null>(null);
  const gesture = useRef<null | { kind: 'pinch' | 'twist' | 'photo'; startPhoto?: Backdrop; startDist: number; startAngle: number; startZoom: number; startPan: { x: number; y: number }; startMid: { x: number; y: number }; startRot: number; id?: string }>(null);
  const lastRot = useRef<number | null>(null);
  const lastPhoto = useRef<Partial<Backdrop> | null>(null);
  const pendingView = useRef<{ zoom: number; panX: number; panY: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fitScale = Math.min(size.w / (FIELD_LENGTH + MARGIN * 2), size.h / (FIELD_WIDTH + MARGIN * 2));
  const scale = fitScale * view.zoom;
  const originX = (size.w - FIELD_LENGTH * scale) / 2 + view.panX;
  const originY = (size.h - FIELD_WIDTH * scale) / 2 + view.panY;

  const toField = (px: number, py: number): [number, number] => [(px - originX) / scale, (py - originY) / scale];

  useImperativeHandle(ref, () => ({
    clientToField: (cx, cy) => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (!r || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
      return toField(cx - r.left, cy - r.top);
    },
    visibleCenter: () => {
      const [x, y] = toField(size.w / 2, size.h / 2);
      return clampToField(x, y);
    },
    pxPerFt: () => scale,
    fit: () => setView({ zoom: 1, panX: 0, panY: 0 }),
    picture: (pxPerFt = 16) => {
      const st = stageRef.current;
      if (!st) return null;
      // Hide the rotate handle while taking the picture.
      const tr = trRef.current;
      const had = tr?.nodes() ?? [];
      tr?.nodes([]);
      const m = 9;
      const url = st.toDataURL({
        x: originX - m * scale,
        y: originY - m * scale,
        width: (FIELD_LENGTH + m * 2) * scale,
        height: (FIELD_WIDTH + m * 2) * scale,
        pixelRatio: pxPerFt / scale,
        mimeType: 'image/png',
      });
      tr?.nodes(had);
      return url;
    },
  }));

  // Attach the rotate handle to the selected bunker.
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const selB = selected?.kind === 'bunker' ? layout.bunkers.find((b) => b.id === selected.id) : undefined;
    const node = selB && !selB.set && mode === 'edit' && !props.locked ? stage.findOne('#b-' + selB.id) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selected, mode, layout.bunkers, props.locked]);

  // Press and hold the turn handle, then drag: moves the whole bunker instead of turning it (a bigger target for fingers).
  const holdRef = useRef({ props, toField: (cx: number, cy: number): [number, number] => [cx, cy] });
  holdRef.current = {
    props,
    toField: (cx, cy) => {
      const r = wrapRef.current!.getBoundingClientRect();
      return toField(cx - r.left, cy - r.top);
    },
  };
  useEffect(() => {
    const tr = trRef.current;
    const handle = tr?.findOne<Konva.Rect>('.rotater');
    if (!tr || !handle) return;
    let timer = 0;
    let start: { cx: number; cy: number } | null = null;
    let move: { id: string; bx: number; by: number; fx: number; fy: number; x: number; y: number } | null = null;
    const redraw = () => tr.getLayer()?.batchDraw();
    const point = (e: PointerEvent | TouchEvent): [number, number] => ('touches' in e ? [e.touches[0]?.clientX ?? e.changedTouches[0].clientX, e.touches[0]?.clientY ?? e.changedTouches[0].clientY] : [e.clientX, e.clientY]);
    const onMove = (e: PointerEvent | TouchEvent) => {
      const [cx, cy] = point(e);
      if (start && !move) {
        // Moved before the hold finished: it's a turn, carry on turning.
        if (Math.hypot(cx - start.cx, cy - start.cy) > 6) cancel();
        return;
      }
      if (!move) return;
      e.preventDefault();
      const { props: p, toField: tf } = holdRef.current;
      const [fx, fy] = tf(cx, cy);
      const b = p.layout.bunkers.find((x) => x.id === move!.id);
      const t = b && p.library.find((x) => x.id === b.typeId);
      let x = move.bx + fx - move.fx;
      let y = move.by + fy - move.fy;
      if (b && p.settings.snap) [x, y] = magnetSnap(x, y, t, b.orientation, b.rot, b.flip, p.settings.snapStep);
      if (b && p.settings.snap) [x, y] = touchNeighbor(b, x, y, p.layout, p.library);
      [x, y] = clampToField(x, y);
      move.x = x;
      move.y = y;
      p.onBunkerChange(move.id, { x, y }, false);
    };
    const onUp = () => {
      if (move) holdRef.current.props.onBunkerChange(move.id, { x: move.x, y: move.y }, true);
      cancel();
    };
    const cancel = () => {
      window.clearTimeout(timer);
      start = null;
      move = null;
      if (turnHandle.moving) {
        turnHandle.moving = false;
        redraw();
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('touchend', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    const onDown = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
      const ev = e.evt as MouseEvent | TouchEvent;
      const [cx, cy] = 'touches' in ev ? [ev.touches[0].clientX, ev.touches[0].clientY] : [ev.clientX, ev.clientY];
      start = { cx, cy };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('touchmove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('touchend', onUp);
      window.addEventListener('pointercancel', onUp);
      timer = window.setTimeout(() => {
        const { props: p, toField: tf } = holdRef.current;
        const sel = p.selected?.kind === 'bunker' ? p.layout.bunkers.find((x) => x.id === p.selected!.id) : undefined;
        if (!sel || !start) return;
        // Stop the turn and hand the finger to moving.
        tr.stopTransform();
        const [fx, fy] = tf(start.cx, start.cy);
        move = { id: sel.id, bx: sel.x, by: sel.y, fx, fy, x: sel.x, y: sel.y };
        turnHandle.moving = true;
        redraw();
        navigator.vibrate?.(10);
      }, HOLD_MS);
    };
    handle.on('mousedown.hold touchstart.hold', onDown);
    return () => {
      handle.off('.hold');
      cancel();
    };
  }, []);

  // Lining up the field photo: handles on the photo (corners zoom it, the round one turns it).
  const adjustOn = !!props.adjustPhoto && !!props.backdrop && !!props.backdropImg && !props.backdrop.hidden;
  useEffect(() => {
    const tr = photoTrRef.current;
    const node = adjustOn ? stageRef.current?.findOne('.photo') : null;
    tr?.nodes(node ? [node] : []);
    tr?.getLayer()?.batchDraw();
  }, [adjustOn, props.backdropImg]);

  // ---- Two-finger gestures: twist rotates the selected bunker, otherwise pinch zooms. ----
  const touchInfo = (t: TouchList) => {
    const r = wrapRef.current!.getBoundingClientRect();
    const a = { x: t[0].clientX - r.left, y: t[0].clientY - r.top };
    const b = { x: t[1].clientX - r.left, y: t[1].clientY - r.top };
    return { dist: Math.hypot(b.x - a.x, b.y - a.y), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const onTouchMove = (e: KonvaEventObject<TouchEvent>) => {
    const t = e.evt.touches;
    if (t.length !== 2) return;
    e.evt.preventDefault();
    const stage = stageRef.current!;
    const info = touchInfo(t);
    if (!gesture.current) {
      stage.find('Group').forEach((n) => n.isDragging() && n.stopDrag());
      stage.find('.photo').forEach((n) => n.isDragging() && n.stopDrag());
      if (stage.isDragging()) stage.stopDrag();
      if (props.adjustPhoto && props.backdrop) {
        gesture.current = { kind: 'photo', startPhoto: props.backdrop, startDist: info.dist, startAngle: info.angle, startZoom: view.zoom, startPan: { x: view.panX, y: view.panY }, startMid: info.mid, startRot: 0 };
        return;
      }
      let sel = selected?.kind === 'bunker' && mode === 'edit' && !props.locked ? layout.bunkers.find((b) => b.id === selected.id && !b.set) : undefined;
      // Two fingers on or next to the selected bunker turn it; anywhere else they pinch-zoom the map.
      if (sel) {
        const t = typeById(library, sel.typeId);
        const [mx, my] = toField(info.mid.x, info.mid.y);
        const reach = (t ? footprintRadius(t, sel.orientation) : 3) + 4;
        if (Math.hypot(mx - sel.x, my - sel.y) > reach) sel = undefined;
      }
      gesture.current = {
        kind: sel ? 'twist' : 'pinch',
        startDist: info.dist,
        startAngle: info.angle,
        startZoom: view.zoom,
        startPan: { x: view.panX, y: view.panY },
        startMid: info.mid,
        startRot: sel?.rot ?? 0,
        id: sel?.id,
      };
      return;
    }
    const g = gesture.current;
    if (g.kind === 'photo' && g.startPhoto) {
      // Pinch zooms the photo, twist turns it, and the spot between the fingers stays under the fingers.
      const p0 = g.startPhoto;
      const k = Math.min(20, Math.max(0.05, info.dist / g.startDist));
      const da = info.angle - g.startAngle;
      const [m0x, m0y] = toField(g.startMid.x, g.startMid.y);
      const [m1x, m1y] = toField(info.mid.x, info.mid.y);
      const r = (da * Math.PI) / 180;
      const vx = (p0.x - m0x) * k;
      const vy = (p0.y - m0y) * k;
      const patch = {
        ftPerPx: p0.ftPerPx * k,
        rot: normAngle(p0.rot + da),
        x: m1x + vx * Math.cos(r) - vy * Math.sin(r),
        y: m1y + vx * Math.sin(r) + vy * Math.cos(r),
      };
      lastPhoto.current = patch;
      props.onBackdropChange?.(patch, false);
    } else if (g.kind === 'twist' && g.id) {
      let rot = g.startRot + (info.angle - g.startAngle);
      rot = turnTo(rot, selTurn);
      if (rot !== lastRot.current) {
        lastRot.current = rot;
        props.onBunkerChange(g.id, { rot }, false);
      }
    } else {
      const zoom = Math.min(8, Math.max(0.6, (g.startZoom * info.dist) / g.startDist));
      // Keep the point between the fingers under the fingers.
      const s0 = fitScale * g.startZoom;
      const s1 = fitScale * zoom;
      const ox0 = (size.w - FIELD_LENGTH * s0) / 2 + g.startPan.x;
      const oy0 = (size.h - FIELD_WIDTH * s0) / 2 + g.startPan.y;
      const fx = (g.startMid.x - ox0) / s0;
      const fy = (g.startMid.y - oy0) / s0;
      const ox1 = info.mid.x - fx * s1;
      const oy1 = info.mid.y - fy * s1;
      // Move the whole stage directly while the fingers are down (no React work per frame); the new view is
      // saved once, when the fingers lift.
      pendingView.current = { zoom, panX: ox1 - (size.w - FIELD_LENGTH * s1) / 2, panY: oy1 - (size.h - FIELD_WIDTH * s1) / 2 };
      const k = s1 / scale;
      stage.scale({ x: k, y: k });
      stage.position({ x: ox1 - originX * k, y: oy1 - originY * k });
      stage.batchDraw();
    }
  };

  /** Turns the stage's own move/zoom into the saved view, in the same frame, so nothing jumps. */
  const settleStage = (v: { zoom: number; panX: number; panY: number }) => {
    const st = stageRef.current;
    flushSync(() => setView(v));
    if (st) {
      st.scale({ x: 1, y: 1 });
      st.position({ x: 0, y: 0 });
      st.batchDraw();
    }
  };

  const onTouchEnd = (e: KonvaEventObject<TouchEvent>) => {
    if (e.evt.touches.length < 2 && gesture.current) {
      const g = gesture.current;
      gesture.current = null;
      if (g.kind === 'twist' && g.id && lastRot.current !== null) props.onBunkerChange(g.id, { rot: lastRot.current }, true);
      if (g.kind === 'photo' && lastPhoto.current) props.onBackdropChange?.(lastPhoto.current, true);
      if (g.kind === 'pinch' && pendingView.current) settleStage(pendingView.current);
      pendingView.current = null;
      lastRot.current = null;
      lastPhoto.current = null;
    }
  };

  // ---- Taps, double taps, panning, zone drawing ----
  const isEmptyTarget = (t: Konva.Node) => t === stageRef.current || t.name() === 'bg' || t.hasName('zone');

  const onDbl = (e: KonvaEventObject<MouseEvent | TouchEvent | PointerEvent>) => {
    if (mode !== 'edit' || !isEmptyTarget(e.target)) return;
    const p = stageRef.current!.getPointerPosition();
    if (!p) return;
    const [x, y] = toField(p.x, p.y);
    if (x < 0 || y < 0 || x > FIELD_LENGTH || y > FIELD_WIDTH) return;
    props.onDoubleTapEmpty(x, y);
  };

  const onStageTap = (e: KonvaEventObject<MouseEvent | TouchEvent | PointerEvent>) => {
    if (mode === 'edit' && (e.target === stageRef.current || e.target.name() === 'bg')) props.onSelect(null);
  };

  const pointerField = (): [number, number] | null => {
    const p = stageRef.current?.getPointerPosition();
    return p ? toField(p.x, p.y) : null;
  };

  const drawingMode = mode === 'zone' || mode === 'mark';
  const onDown = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!drawingMode) return;
    if ('touches' in e.evt && e.evt.touches.length > 1) {
      setDrawing(null);
      return;
    }
    const p = pointerField();
    if (p) setDrawing([...clampToField(p[0], p[1])]);
  };
  const onMove = (e: KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!drawingMode || !drawing) return;
    if ('touches' in e.evt && e.evt.touches.length > 1) {
      setDrawing(null);
      return;
    }
    const p = pointerField();
    if (!p) return;
    const [x, y] = clampToField(p[0], p[1]);
    const lx = drawing[drawing.length - 2];
    const ly = drawing[drawing.length - 1];
    if (Math.hypot(x - lx, y - ly) >= (mode === 'mark' ? 0.6 : 1.5)) setDrawing([...drawing, x, y]);
  };
  const onUp = () => {
    if (!drawingMode || !drawing) return;
    const pts = drawing;
    setDrawing(null);
    if (mode === 'mark' && props.markLayer) {
      if (pts.length >= 4) props.onMarkDrawn?.(props.markLayer, pts);
      return;
    }
    if (pts.length >= 10) props.onZoneDrawn(smoothZone(pts));
  };

  const onStageDragEnd = (e: KonvaEventObject<DragEvent>) => {
    if (e.target !== stageRef.current) return;
    const st = stageRef.current!;
    // The stage itself was dragged: turn that into a pan and put the stage back.
    if (st.scaleX() !== 1) return;
    settleStage({ ...view, panX: view.panX + st.x(), panY: view.panY + st.y() });
  };

  const paintKey = look.id + palette.body + palette.cap;
  const fieldGroupProps = { x: originX, y: originY, scaleX: scale, scaleY: scale };
  const twinOfSelected = selected?.kind === 'bunker' ? layout.bunkers.find((b) => b.id === selected.id)?.twinId : undefined;

  return (
    <div ref={wrapRef} className="field-wrap">
      <Stage
        ref={stageRef}
        width={size.w}
        height={size.h}
        draggable={mode === 'edit' && !props.adjustPhoto}
        onDragEnd={onStageDragEnd}
        onTouchMove={(e) => {
          onTouchMove(e);
          onMove(e);
        }}
        onTouchEnd={(e) => {
          onTouchEnd(e);
          onUp();
        }}
        onDblTap={onDbl}
        onDblClick={onDbl}
        onClick={onStageTap}
        onTap={onStageTap}
        onMouseDown={onDown}
        onTouchStart={onDown}
        onMouseMove={onMove}
        onMouseUp={onUp}
      >
        {/* Three canvases in all (fewer canvases = less memory and quicker frames on the iPad):
            the field with its bunkers, the walk layers with names, and a small top one for what's being touched. */}
        <Layer>
          <Group {...fieldGroupProps}>
            <Rect name="bg" x={-MARGIN} y={-MARGIN} width={FIELD_LENGTH + MARGIN * 2} height={FIELD_WIDTH + MARGIN * 2} fill={look.around2d} />
            <Rect name="bg" x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} fill={look.field2d} />
            {props.backdrop && props.backdropImg && !props.backdrop.hidden && (
              <Group clipX={-MARGIN} clipY={-MARGIN} clipWidth={FIELD_LENGTH + MARGIN * 2} clipHeight={FIELD_WIDTH + MARGIN * 2} listening={!!props.adjustPhoto}>
                <PhotoBackdrop bd={props.backdrop} img={props.backdropImg} adjust={!!props.adjustPhoto} onChange={props.onBackdropChange} />
              </Group>
            )}
            <FieldLines lookId={look.id} />
            {(['left', 'right'] as const).map((side) => (
              <StartBase key={side} side={side} t={typeById(library, 'startbase')!} />
            ))}
          </Group>
          <Group {...fieldGroupProps} listening={!props.adjustPhoto} opacity={props.adjustPhoto ? 0.55 : 1}>
            {layout.zones.filter((z) => !props.build && shows(settings, z.dead ? 'dead' : 'zones')).map((z) => (
              <ZoneShape
                key={z.id}
                zone={z}
                selected={selected?.kind === 'zone' && selected.id === z.id}
                editable={mode === 'edit' && (!props.locked || !!props.zonesEditable)}
                onSelect={() => props.onSelect({ kind: 'zone', id: z.id })}
                onMove={(pts, final) => props.onZoneMove(z.id, pts, final)}
              />
            ))}
          </Group>
          {props.sun && (
              <Group {...fieldGroupProps} clipX={-MARGIN} clipY={-MARGIN} clipWidth={FIELD_LENGTH + MARGIN * 2} clipHeight={FIELD_WIDTH + MARGIN * 2}>
              <SunShadows bunkers={layout.bunkers} library={library} sun={props.sun} />
            </Group>
          )}
          {props.sight && (
              <Group {...fieldGroupProps} clipX={0} clipY={0} clipWidth={FIELD_LENGTH} clipHeight={FIELD_WIDTH}>
              <SightShadows bunkers={layout.bunkers} library={library} viewer={props.sight} />
            </Group>
          )}
          {mode === 'edit' && (
            <Group {...fieldGroupProps} listening={false}>
              <CornerGlows bunkers={layout.bunkers} library={library} />
            </Group>
          )}
          {/* Set bunkers can't be dragged: only tapped (in Build). */}
          <Group {...fieldGroupProps} listening={!props.adjustPhoto && (mode === 'edit' || !!props.tapBunkers)} opacity={props.adjustPhoto ? 0.55 : 1}>
            {layout.bunkers.map((b) => {
              if (!b.set || props.locked) return null;
              const t = typeById(library, b.typeId);
              if (!t) return null;
              return (
                <BunkerShape
                  key={b.id}
                  b={b}
                  t={t}
                  colorByType={settings.colorByType}
                  snapStep={settings.snap ? settings.snapStep : 0}
                  paint={paintKey}
                  editable={false}
                  tappable={mode === 'edit'}
                  isSet
                  isTwin={false}
                  selected={selected?.kind === 'bunker' && selected.id === b.id}
                  onSelect={selectBunker}
                  onChange={changeBunker}
                />
              );
            })}
          </Group>
          <Group {...fieldGroupProps} listening={!props.adjustPhoto} opacity={props.adjustPhoto ? 0.55 : 1}>
            {layout.bunkers.map((b) => {
              if (b.set && !props.locked) return null;
              const t = typeById(library, b.typeId);
              if (!t) return null;
              return (
                <BunkerShape
                  key={b.id}
                  b={b}
                  t={t}
                  colorByType={settings.colorByType}
                  snapStep={settings.snap ? settings.snapStep : 0}
                  paint={paintKey}
                  editable={mode === 'edit' && !props.locked}
                  tappable={!!props.tapBunkers}
                  touch={touchBunker}
                  isTwin={b.id === twinOfSelected && settings.mirror}
                  selected={selected?.kind === 'bunker' && selected.id === b.id}
                  onSelect={selectBunker}
                  onChange={changeBunker}
                />
              );
            })}
          </Group>
          <Transformer
            ref={trRef}
            resizeEnabled={false}
            rotateEnabled
            enabledAnchors={NO_ANCHORS}
            rotationSnaps={rotSnaps}
            anchorStyleFunc={styleAnchor}
            rotateLineVisible={false}
            rotationSnapTolerance={7.5}
            anchorSize={36}
            anchorCornerRadius={18}
            anchorStroke="#ffffff"
            anchorFill="#f2552c"
            borderStroke="#5cb8ff"
            borderDash={BORDER_DASH}
            rotateAnchorOffset={30}
            padding={6}
            flipEnabled={false}
            onTransform={() => {
              const n = trRef.current?.nodes()[0];
              if (n && selected) {
                const rot = turnTo(n.rotation(), selTurn);
                n.rotation(rot);
                props.onBunkerChange(selected.id, { rot }, false);
              }
            }}
            onTransformEnd={() => {
              const n = trRef.current?.nodes()[0];
              if (n && selected) props.onBunkerChange(selected.id, { rot: turnTo(n.rotation(), selTurn) }, true);
            }}
          />
          <Transformer
            ref={photoTrRef}
            keepRatio
            rotateEnabled
            enabledAnchors={PHOTO_ANCHORS}
            anchorSize={30}
            anchorCornerRadius={15}
            anchorStroke="#1e88e5"
            anchorStrokeWidth={3}
            anchorFill="#ffffff"
            borderStroke="#5cb8ff"
            borderDash={BORDER_DASH}
            rotateAnchorOffset={40}
            flipEnabled={false}
            ignoreStroke
            onTransformEnd={() => {
              const n = photoTrRef.current?.nodes()[0];
              if (!n) return;
              const k = Math.abs(n.scaleX());
              n.scaleY(k);
              props.onBackdropChange?.({ x: n.x(), y: n.y(), ftPerPx: k, rot: n.rotation() }, true);
            }}
          />
        </Layer>
        <Layer listening={!props.adjustPhoto}>
          <Group {...fieldGroupProps}>
              {!props.build && marksOf(layout)
                .filter((m) => layerShown(settings, m.layer) && !(selected?.kind === 'mark' && selected.id === m.id))
                .map((m) => (
                  <MarkShape
                    key={m.id}
                    m={m}
                    selected={false}
                    editable={mode === 'edit'}
                    onSelect={selectMark}
                    onMove={moveMark}
                  />
                ))}
          </Group>
          <Group {...fieldGroupProps} listening={false}>
            {(props.build ? settings.showCodes : shows(settings, 'names')) && layout.bunkers.map((b) => {
              const t = typeById(library, b.typeId);
              if (!t) return null;
              // Build shows the short type codes. Plan and Review show only the Bunker names layer, right on the
              // bunker where the code was, and nothing when the layer is off or the bunker has no name (Goldy).
              const label = props.build ? (NO_BUILD_CODE.has(t.id) ? '' : t.code) : b.name?.trim();
              if (!label) return null;
              const fit = props.build ? labelFit(t, b, label) : null;
              const size = fit ? fit.size : 2.5;
              const rotation = fit?.turn ? (b.x > FIELD_LENGTH / 2 ? -90 : 90) : 0;
              if (props.build && t.shape === 'wall' && b.orientation === 'upright' && label.length === 2) {
                // Mini wall: one letter on each side of the hump (Goldy, Dec 12), read from the rear.
                // Each letter in the middle of its half's top, which sits up-left with the tilt.
                const gap = (WALL_HUMP[0] * t.length / 2 + t.length / 2) / 2;
                const lift = 0.13 * WALL_BASE * t.height;
                const ls = Math.min(2, t.width * 0.6);
                const a = ((b.rot - rotation) * Math.PI) / 180;
                // M on the reading left, W on the right.
                const dir = Math.cos(a) < -0.01 || (Math.abs(Math.cos(a)) <= 0.01 && Math.sin(a) > 0) ? -1 : 1;
                return (
                  <Group key={b.id} x={b.x - 0.35 * lift} y={b.y - 0.94 * lift} rotation={rotation}>
                    {[-1, 1].map((side, i) => (
                      <CenteredText key={i} text={label[i]} x={side * dir * gap * Math.cos(a)} y={side * dir * gap * Math.sin(a) - ls / 2} size={ls} color="#ffffff" bold outline />
                    ))}
                  </Group>
                );
              }
              return (
                <Group key={b.id} x={b.x} y={b.y} rotation={rotation}>
                  <CenteredText text={label} y={-size / 2} size={size} color="#ffffff" bold outline />
                </Group>
              );
            })}
            {layout.zones.filter((z) => !props.build && shows(settings, z.dead ? 'dead' : 'zones')).map((z) => {
              const [cx, cy] = centroid(z.points);
              return <CenteredText key={z.id} text={z.name} x={cx} y={cy - 1.5} size={3} color="#ffffffcc" bold shadow />;
            })}
          </Group>
        </Layer>
        {/* The selected mark, the line being drawn, and the sight player: only this small layer redraws while a finger moves them. */}
        <Layer listening={!props.adjustPhoto}>
          <Group {...fieldGroupProps}>
              {!props.build && marksOf(layout)
                .filter((m) => layerShown(settings, m.layer) && selected?.kind === 'mark' && selected.id === m.id)
                .map((m) => (
                  <MarkShape
                    key={m.id}
                    m={m}
                    selected
                    editable={mode === 'edit'}
                    onSelect={selectMark}
                    onMove={moveMark}
                  />
                ))}
            {drawing && drawing.length >= 4 && (
              <Line
                points={drawing}
                stroke={mode === 'mark' && props.markLayer ? layerInfo(props.markLayer).color : '#ffffff'}
                strokeWidth={0.5}
                dash={DASH_DRAW}
                lineCap="round"
                lineJoin="round"
                tension={0.3}
                listening={false}
              />
            )}
            {props.sight && (
              <Group
                x={props.sight.x}
                y={props.sight.y}
                draggable
                onDragMove={(e) => {
                  const [x, y] = clampToField(e.target.x(), e.target.y());
                  e.target.position({ x, y });
                  props.onSightMove?.(x, y);
                }}
                onDragEnd={(e) => {
                  const [x, y] = clampToField(e.target.x(), e.target.y());
                  props.onSightMove?.(x, y);
                }}
              >
                <SightPlayer />
              </Group>
            )}
          </Group>
        </Layer>
      </Stage>
      <FitBar
        onZoom={(k) => {
          // Zoom in or out around the middle of what's on screen.
          const [cx, cy] = toField(size.w / 2, size.h / 2);
          const zoom = Math.min(8, Math.max(0.6, view.zoom * k));
          const s1 = fitScale * zoom;
          setView({ zoom, panX: s1 * (FIELD_LENGTH / 2 - cx), panY: s1 * (FIELD_WIDTH / 2 - cy) });
        }}
        onFit={() => setView({ zoom: 1, panX: 0, panY: 0 })}
        fitted={view.zoom === 1 && view.panX === 0 && view.panY === 0}
      />
      {mode === 'zone' && <div className="hint">Draw around an area with one finger to make a {props.zoneKind === 'dead' ? 'dead zone' : 'zone'}.</div>}
      {mode === 'mark' && props.markLayer && (
        <div className="hint" style={{ borderColor: layerInfo(props.markLayer).color }}>
          {layerInfo(props.markLayer).name}: {layerInfo(props.markLayer).how}
        </div>
      )}
    </div>
  );
});

export default FieldCanvas;

const normAngle = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

/** The field photo. While being placed, one finger drags it. */
function PhotoBackdrop({ bd, img, adjust, onChange }: { bd: Backdrop; img: HTMLImageElement; adjust: boolean; onChange?: (patch: Partial<Backdrop>, final: boolean) => void }) {
  return (
    <KImage
      name="photo"
      image={img}
      x={bd.x}
      y={bd.y}
      width={bd.w}
      height={bd.h}
      offsetX={bd.w / 2}
      offsetY={bd.h / 2}
      scaleX={bd.ftPerPx}
      scaleY={bd.ftPerPx}
      rotation={bd.rot}
      opacity={1 - bd.fade}
      draggable={adjust}
      onDragMove={(e) => onChange?.({ x: e.target.x(), y: e.target.y() }, false)}
      onDragEnd={(e) => onChange?.({ x: e.target.x(), y: e.target.y() }, true)}
    />
  );
}

/** Bunkers shorter than this don't block sight (snake beams, low cakes). */
const SIGHT_MIN_HEIGHT = 3;

/** A bunker's outline on the field, in field feet (flip, turn and position applied). */
function worldOutline(b: PlacedBunker, t: BunkerType): number[] {
  const f = footprint(t, b.orientation);
  let local: number[];
  if (f.kind === 'circle') {
    local = [];
    for (let i = 0; i < 16; i++) local.push(Math.cos((i / 16) * Math.PI * 2) * f.r, Math.sin((i / 16) * Math.PI * 2) * f.r);
  } else local = f.pts;
  const a = (b.rot * Math.PI) / 180;
  const c = Math.cos(a);
  const sn = Math.sin(a);
  const out: number[] = [];
  for (let i = 0; i < local.length; i += 2) {
    const px = local[i];
    const py = b.flip ? -local[i + 1] : local[i + 1];
    out.push(b.x + px * c - py * sn, b.y + px * sn + py * c);
  }
  return out;
}

/** Dark areas the viewer can't see, cast away from the viewer by every tall bunker. */
/** Shadows cast by the sun: each bunker's outline swept along the shadow direction by its height. */
const APEX_SHAPES = ['triangle', 'pyramid'];
/** Shallow-equal props, so shadows are only worked out again when the bunkers, sun or viewer actually change. */
function sameShadowProps(a: Record<string, unknown>, b: Record<string, unknown>) {
  for (const k of Object.keys(a)) {
    const x = a[k];
    const y = b[k];
    if (x === y) continue;
    if (x && y && typeof x === 'object' && !Array.isArray(x) && JSON.stringify(x) === JSON.stringify(y)) continue;
    return false;
  }
  return true;
}

const SunShadows = memo(function SunShadows({ bunkers, library, sun }: { bunkers: PlacedBunker[]; library: BunkerType[]; sun: SunSpot }) {
  const el = (Math.max(3, Math.min(90, sun.el)) * Math.PI) / 180;
  const az = (sun.az * Math.PI) / 180;
  const per = Math.min(14, 1 / Math.tan(el)); // shadow length per foot of height
  const dx = -Math.sin(az) * per;
  const dy = -Math.cos(az) * per;
  const polys: number[][] = [];
  const push = (pts: number[]) => {
    let area = 0;
    const n = pts.length / 2;
    for (let k = 0; k < n; k++) area += pts[k * 2] * pts[((k + 1) % n) * 2 + 1] - pts[((k + 1) % n) * 2] * pts[k * 2 + 1];
    if (Math.abs(area) < 0.01) return;
    if (area > 0) polys.push(pts);
    else {
      const r: number[] = [];
      for (let k = n - 1; k >= 0; k--) r.push(pts[k * 2], pts[k * 2 + 1]);
      polys.push(r);
    }
  };
  for (const b of bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    const h = placedHeight(t, b.orientation);
    const ox = dx * h;
    const oy = dy * h;
    const o = worldOutline(b, t);
    const n = o.length / 2;
    push(o);
    if (APEX_SHAPES.includes(t.shape) && b.orientation === 'upright') {
      // Pointed top: the shadow narrows to the tip.
      let cx = 0, cy = 0;
      for (let i = 0; i < n; i++) (cx += o[i * 2]), (cy += o[i * 2 + 1]);
      const tx = cx / n + ox, ty = cy / n + oy;
      for (let i = 0; i < n; i++) push([o[i * 2], o[i * 2 + 1], o[((i + 1) % n) * 2], o[((i + 1) % n) * 2 + 1], tx, ty]);
      continue;
    }
    const top: number[] = [];
    for (let i = 0; i < n; i++) top.push(o[i * 2] + ox, o[i * 2 + 1] + oy);
    push(top);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      push([o[i * 2], o[i * 2 + 1], o[j * 2], o[j * 2 + 1], o[j * 2] + ox, o[j * 2 + 1] + oy, o[i * 2] + ox, o[i * 2 + 1] + oy]);
    }
  }
  return (
    <Shape
      listening={false}
      fill="#000000"
      opacity={0.32}
      sceneFunc={(ctx, shape) => {
        ctx.beginPath();
        for (const q of polys) {
          ctx.moveTo(q[0], q[1]);
          for (let k = 2; k < q.length; k += 2) ctx.lineTo(q[k], q[k + 1]);
          ctx.closePath();
        }
        ctx.fillShape(shape);
      }}
    />
  );
}, sameShadowProps);

const SightShadows = memo(function SightShadows({ bunkers, library, viewer }: { bunkers: PlacedBunker[]; library: BunkerType[]; viewer: { x: number; y: number } }) {
  const FAR = 400;
  // The view comes from a body-wide spot, not a single point (Goldy): shadows are cast from the middle and from four
  // points 1.5 ft out. Ground hidden from all of them is fully dark; ground only some of them can see is lighter.
  const SPREAD = 1.5;
  const eyes = [viewer, { x: viewer.x - SPREAD, y: viewer.y }, { x: viewer.x + SPREAD, y: viewer.y }, { x: viewer.x, y: viewer.y - SPREAD }, { x: viewer.x, y: viewer.y + SPREAD }];
  const sets = eyes.map((v) => castFrom(v));
  function castFrom(viewer: { x: number; y: number }) {
  const quads: number[][] = [];
  for (const b of bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || placedHeight(t, b.orientation) < SIGHT_MIN_HEIGHT) continue;
    const o = worldOutline(b, t);
    const n = o.length / 2;
    // Viewer standing inside a bunker's outline: skip it.
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = o[i * 2], yi = o[i * 2 + 1], xj = o[j * 2], yj = o[j * 2 + 1];
      if (yi > viewer.y !== yj > viewer.y && viewer.x < ((xj - xi) * (viewer.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) continue;
    for (let i = 0; i < n; i++) {
      const ax = o[i * 2], ay = o[i * 2 + 1];
      const bx = o[((i + 1) % n) * 2], by = o[((i + 1) % n) * 2 + 1];
      const da = Math.hypot(ax - viewer.x, ay - viewer.y) || 1;
      const db = Math.hypot(bx - viewer.x, by - viewer.y) || 1;
      const q = [ax, ay, bx, by, bx + ((bx - viewer.x) / db) * FAR, by + ((by - viewer.y) / db) * FAR, ax + ((ax - viewer.x) / da) * FAR, ay + ((ay - viewer.y) / da) * FAR];
      // Same winding for every piece, so one fill covers their union evenly.
      let area = 0;
      for (let k = 0; k < 4; k++) area += q[k * 2] * q[((k + 1) % 4) * 2 + 1] - q[((k + 1) % 4) * 2] * q[k * 2 + 1];
      // Edges pointing straight at the viewer cast nothing (and would leave a hairline).
      if (Math.abs(area) < 1) continue;
      if (area < 0) quads.push([q[6], q[7], q[4], q[5], q[2], q[3], q[0], q[1]]);
      else quads.push(q);
    }
  }
  return quads;
  }
  // Clear contrast in every theme (Goldy) without hiding the bunkers: on dark fields what the player can see is lightly
  // brightened; hidden ground is darker, a little less so on the light field.
  const f = look.field2d;
  const light = (parseInt(f.slice(1, 3), 16) * 0.3 + parseInt(f.slice(3, 5), 16) * 0.59 + parseInt(f.slice(5, 7), 16) * 0.11) / 255 > 0.6;
  return (
    <>
    {!light && <Rect x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} fill="#ffffff" opacity={0.12} listening={false} />}
    {sets.map((quads, si) => (
    <Shape
      key={si}
      listening={false}
      fill="#000000"
      // Each layer's share, so where all five overlap the shade adds up to the same darkness as before.
      opacity={1 - Math.pow(1 - (light ? 0.34 : 0.5), 1 / sets.length)}
      sceneFunc={(ctx, shape) => {
        ctx.beginPath();
        for (const q of quads) {
          ctx.moveTo(q[0], q[1]);
          for (let k = 2; k < 8; k += 2) ctx.lineTo(q[k], q[k + 1]);
          ctx.closePath();
        }
        ctx.fillShape(shape);
      }}
    />
    ))}
    </>
  );
}, sameShadowProps);

// ---------------------------------------------------------------------------

// Memo'd on the theme: the grid never changes while you draw or drag.
const FieldLines = memo(function FieldLines(_: { lookId: string }) {
  const lines = [];
  for (let x = GRID; x < FIELD_LENGTH; x += GRID) {
    lines.push(<Line key={'x' + x} points={[x, 0, x, FIELD_WIDTH]} stroke={look.grid2d} strokeWidth={0.18} listening={false} />);
  }
  for (let y = GRID; y < FIELD_WIDTH; y += GRID) {
    lines.push(<Line key={'y' + y} points={[0, y, FIELD_LENGTH, y]} stroke={look.grid2d} strokeWidth={0.18} listening={false} />);
  }
  const labels = [];
  // Numbered like the NXL layout diagrams: feet from the left back line along the top, and down the side.
  for (let x = GRID; x < FIELD_LENGTH; x += GRID) {
    labels.push(<CenteredText key={'lx' + x} text={String(x)} x={x} y={-4.6} size={2.4} color={look.label2d + "a0"} />);
  }
  for (let y = GRID; y < FIELD_WIDTH; y += GRID) {
    labels.push(<CenteredText key={'ly' + y} text={String(y)} x={-3.6} y={y - 1.2} size={2.2} color={look.label2d + "a0"} />);
  }
  const mid = FIELD_LENGTH / 2;
  return (
    <Group listening={false}>
      {lines}
      {/* The center line at 75 ft (the 50), which falls in the middle of a grid square. */}
      <Line points={[mid, 0, mid, FIELD_WIDTH]} stroke="#ffffffd0" strokeWidth={0.45} dash={[2, 1.2]} />
      <CenteredText text="75" x={mid} y={-4.8} size={2.8} color={look.label2d} bold />
      <Rect x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} stroke={look.line2d} strokeWidth={0.5} />
      {labels}
    </Group>
  );
});

const StartBase = memo(function StartBase({ side, t }: { side: 'left' | 'right'; t: BunkerType }) {
  // Guess from the rulebook: 2 x 1.2 m, centered on the back line, long side along it, sitting just inside.
  const x = side === 'left' ? t.width / 2 : FIELD_LENGTH - t.width / 2;
  return (
    <Group x={x} y={FIELD_WIDTH / 2} rotation={90} listening={false}>
      <Rect x={-t.length / 2} y={-t.width / 2} width={t.length} height={t.width} fill="#f4f4f4" stroke="#222" strokeWidth={0.2} cornerRadius={0.3} />
      <Circle x={0} y={0} radius={0.7} fill="#f2552c" />
    </Group>
  );
});

const BunkerShape = memo(function BunkerShape({
  b,
  t,
  colorByType,
  snapStep,
  editable,
  tappable = false,
  isSet = false,
  isTwin,
  selected,
  onSelect: selectId,
  onChange: changeId,
  touch,
}: {
  b: PlacedBunker;
  t: BunkerType;
  colorByType: boolean;
  /** Snap step in feet, or 0 when snap is off. */
  snapStep: number;
  /** Theme and bunker colors: only here so a theme change redraws the bunkers (layer toggles don't). */
  paint: string;
  editable: boolean;
  tappable?: boolean;
  isSet?: boolean;
  isTwin: boolean;
  selected?: boolean;
  onSelect: (id: string) => void;
  onChange: (id: string, patch: Partial<PlacedBunker>, final: boolean) => void;
  /** Snap: lets a snake beam slide over to touch a close neighbor. Stable callback. */
  touch?: (b: PlacedBunker, x: number, y: number) => [number, number];
}) {
  const onSelect = () => selectId(b.id);
  const onChange = (patch: Partial<PlacedBunker>, final: boolean) => changeId(b.id, patch, final);
  const f = footprint(t, b.orientation);
  const toon = look.cartoon && !colorByType && t.shape !== 'startbase';
  const fill = colorByType ? t.color : t.shape === 'startbase' ? '#f4f4f4' : toon ? look.family[familyIndex(t.shape)] : palette.body;
  const cap = toon ? tint(fill, 0.45) : palette.cap;
  const stroke = isTwin ? '#ffd24a' : look.bunkerStroke2d;
  const strokeWidth = isTwin ? 0.45 : toon ? 0.42 : 0.22;
  // Cartoon themes: a little sticker shadow under each bunker.
  const shadow = toon ? { shadowColor: look.ink, shadowOffsetX: 0.35, shadowOffsetY: 0.45, shadowOpacity: 0.35, shadowBlur: 0 } : {};

  const handleDrag = (e: KonvaEventObject<DragEvent>, final: boolean) => {
    const n = e.target;
    let x = n.x();
    let y = n.y();
    if (snapStep) [x, y] = magnetSnap(x, y, t, b.orientation, b.rot, b.flip, snapStep);
    if (snapStep && touch) [x, y] = touch(b, x, y);
    [x, y] = clampToField(x, y);
    n.position({ x, y });
    onChange({ x, y }, final);
  };

  return (
    <Group
      id={'b-' + b.id}
      x={b.x}
      y={b.y}
      rotation={b.rot}
      scaleY={b.flip ? -1 : 1}
      draggable={editable}
      listening={editable || tappable}
      onDragStart={onSelect}
      onDragMove={(e) => handleDrag(e, false)}
      onDragEnd={(e) => handleDrag(e, true)}
      onTap={onSelect}
      onClick={onSelect}
    >
      <Group scaleX={DRAW_SCALE[t.id] ?? 1} scaleY={DRAW_SCALE[t.id] ?? 1}>
      {isSet && <SelectGlow f={f} color={SET_GREEN} />}
      {selected && <SelectGlow f={f} />}
      {f.kind === 'circle' ? (
        <Circle radius={f.r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} hitStrokeWidth={3} {...shadow} />
      ) : t.shape === 'triangle' && b.orientation === 'upright' ? (
        <SoftDorito pts={f.pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} shadow={shadow} />
      ) : (
        <Line points={f.pts} closed fill={fill} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" hitStrokeWidth={3} opacity={t.shape === 'cylinder' && b.orientation === 'lying' ? 0 : 1} {...shadow} />
      )}
      {!colorByType && <TopCap t={t} b={b} cap={cap} />}
      {toon && <Shine f={f} />}
      <DirectionMark t={t} b={b} fill={fill} cap={colorByType ? undefined : cap} stroke={stroke} strokeWidth={strokeWidth} />
      {selected && <SelectEdge f={f} />}
      </Group>
      {/* Bigger invisible grab area so bunkers are easy to pick up with a finger (about 1.5 ft past small ones). */}
      <Circle radius={Math.max(3.5, Math.min(footprintRadius(t, b.orientation) + 1.5, 6))} fill="transparent" />
    </Group>
  );
});

/** Blue top seen from above, like the NXL diagrams. */
/** Cartoon shine: a soft white highlight near one corner. */
function Shine({ f }: { f: ReturnType<typeof footprint> }) {
  if (f.kind === 'circle') return <Circle x={-f.r * 0.4} y={-f.r * 0.4} radius={f.r * 0.22} fill="#ffffff" opacity={0.55} listening={false} />;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < f.pts.length; i += 2) {
    x0 = Math.min(x0, f.pts[i]);
    x1 = Math.max(x1, f.pts[i]);
    y0 = Math.min(y0, f.pts[i + 1]);
    y1 = Math.max(y1, f.pts[i + 1]);
  }
  const r = Math.min(x1 - x0, y1 - y0) * 0.14;
  return <Ellipse x={x0 * 0.55} y={y0 * 0.55} radiusX={r * 1.4} radiusY={r * 0.8} rotation={-30} fill="#ffffff" opacity={0.5} listening={false} />;
}

function TopCap({ t, b, cap }: { t: BunkerType; b: PlacedBunker; cap: string }) {
  if (b.orientation !== 'upright' || t.plain) return null;
  const f = footprint(t, 'upright');
  const m = modelOf(t);
  // Doritos draw their own shaded sides (SoftDorito).
  if (t.shape === 'triangle') return null;
  if (m && m.top.length >= 6 && t.shape === 'pyramid') {
    // The real top seen from above.
    return <Line points={scaleOutline(m.top, t.length, t.width)} closed fill={cap} lineJoin="round" listening={false} />;
  }
  if (t.shape === 'beam') return null;
  if (t.shape === 'pyramid') {
    const sz = t.topSize ?? t.length / 2;
    return <Rect x={-sz / 2} y={-sz / 2} width={sz} height={sz} fill={cap} cornerRadius={0.3} listening={false} />;
  }
  const k = 0.68;
  if (f.kind === 'circle') return <Circle radius={f.r * k} fill={cap} listening={false} />;
  if (t.shape === 'wing' || t.shape === 'giantwedge') return null;
  return <Line points={f.pts.map((v) => v * k)} closed fill={cap} lineJoin="round" listening={false} />;
}

/**
 * A still green glow under each bunker corner that sits exactly on a grid crossing (Goldy, Dec 12): the
 * tilted 2D drawing hides the exact corner, so this shows it's lined up. Drawn under the bunkers, no animation.
 */
const CornerGlows = memo(function CornerGlows({ bunkers, library }: { bunkers: PlacedBunker[]; library: BunkerType[] }) {
  const spots = new Map<string, [number, number]>();
  const edges = new Map<string, [number, number, number, number]>();
  for (const b of bunkers) {
    const t = typeById(library, b.typeId);
    if (!t) continue;
    for (const p of alignedCrossings(t, b, GRID)) spots.set(p.join(','), p);
    for (const e of alignedEdges(t, b, GRID)) edges.set(e.join(','), e);
  }
  // The side lights up only when neither of its corners is on a crossing (Goldy, Dec 12).
  const near = (x: number, y: number) => [...spots.values()].some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 0.1);
  for (const [k, [x1, y1, x2, y2]] of edges) if (near(x1, y1) || near(x2, y2)) edges.delete(k);
  // Goldy's pick: a medium soft glow (about 4 ft across) with a long, gradual fade. Straight edges on a
  // grid line get pick D: a thin line with a soft glow, drawn under the bunker like the corner glows.
  return (
    <>
      {[...edges.entries()].map(([k, [x1, y1, x2, y2]]) => {
        const len = Math.hypot(x2 - x1, y2 - y1);
        const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
        return (
          <Group key={'e' + k} x={x1} y={y1} rotation={ang}>
            {/* Slices fade toward both ends, so the glow never reaches past the edge (Goldy, Dec 12). */}
            {EDGE_SLICES.map((f, i) => (
              <Rect
                key={i}
                x={(len * i) / EDGE_SLICES.length}
                y={-EDGE_W / 2}
                width={len / EDGE_SLICES.length + 0.01}
                height={EDGE_W}
                opacity={f}
                fillLinearGradientStartPoint={{ x: 0, y: 0 }}
                fillLinearGradientEndPoint={{ x: 0, y: EDGE_W }}
                fillLinearGradientColorStops={EDGE_STOPS}
              />
            ))}
            <Line
              points={[0, 0, len, 0]}
              strokeWidth={EDGE_CORE}
              strokeLinearGradientStartPoint={{ x: 0, y: 0 }}
              strokeLinearGradientEndPoint={{ x: len, y: 0 }}
              strokeLinearGradientColorStops={EDGE_CORE_STOPS}
            />
          </Group>
        );
      })}
      {[...spots.values()].map(([x, y]) => (
        <Circle
          key={x + ',' + y}
          x={x}
          y={y}
          radius={GLOW_R}
          fillRadialGradientStartRadius={0}
          fillRadialGradientEndRadius={GLOW_R}
          fillRadialGradientColorStops={GLOW_STOPS}
        />
      ))}
    </>
  );
});
const GLOW_R = 2;
const EDGE_W = 2;
const EDGE_CORE = 0.12;
/** Opacity per slice along an edge line: full in the middle, fading out over the outer quarter at each end. */
const EDGE_SLICES = Array.from({ length: 32 }, (_, i) => {
  const t = (i + 0.5) / 32;
  return Math.min(1, Math.min(t, 1 - t) / 0.25);
});
const EDGE_CORE_STOPS = [0, '#3cf07c00', 0.25, '#3cf07cff', 0.75, '#3cf07cff', 1, '#3cf07c00'];
const EDGE_STOPS = [0, '#2ee06a00', 0.12, '#2ee06a14', 0.25, '#2ee06a40', 0.38, '#2ee06a8c', 0.5, '#2ee06ad9', 0.62, '#2ee06a8c', 0.75, '#2ee06a40', 0.88, '#2ee06a14', 1, '#2ee06a00'];
const GLOW_STOPS = [0, '#2ee06aff', 0.2, '#2ee06ad9', 0.45, '#2ee06a8c', 0.7, '#2ee06a40', 0.88, '#2ee06a14', 1, '#2ee06a00'];

/** A darker version of a color (k = 0.7 keeps 70% of each channel). */
function shadeHex(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join('');
}

function lighten(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('');
}

/** Hull of points (x, y pairs), for the outline of a shape seen at a slight tilt. */
function hull2(pts: number[]): number[] {
  const p: [number, number][] = [];
  for (let i = 0; i < pts.length; i += 2) p.push([pts[i], pts[i + 1]]);
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  const up: [number, number][] = [];
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)).flat();
}

/**
 * A wedge drawn with a slight tilt (Goldy, Dec 12): the ground outline stays exactly where it is (its corners
 * are what line up on the grid), and the top is drawn a little shifted, by how high each part is, so the
 * slope's edges show like a faint 3D view. The shift is always toward the top of the screen.
 */
function WedgeTilt({ t, b, band, fill, stroke, strokeWidth, flatOnly, topFill, outline }: { outline?: number[]; topFill?: string; t: BunkerType; b: PlacedBunker; band: { x0: number; x1: number; down: number; high: number; low: number }; fill: string; stroke: string; strokeWidth: number; flatOnly?: boolean }) {
  const box = wedgeBox(t, b.orientation);
  const f = outline ? { kind: 'poly' as const, pts: outline } : box;
  if (f.kind !== 'poly') return null;
  // Goldy's pick (M then R): a slight tilt, straight flat faces, the top a little lighter and the slope darker.
  const k = 0.13;
  // Screen direction up and a bit left, turned into the bunker's own frame.
  const a = (-b.rot * Math.PI) / 180;
  const sx = -0.35, sy = -0.94;
  const ox = sx * Math.cos(a) - sy * Math.sin(a);
  const oy = (sx * Math.sin(a) + sy * Math.cos(a)) * (b.flip ? -1 : 1);
  const ridge = band.down < 0 ? band.x1 : band.x0;
  const lowEnd = band.down < 0 ? band.x0 : band.x1;
  const h = (x: number) => {
    const u = (x - ridge) / (lowEnd - ridge);
    return u <= 0 ? band.high : band.high + (band.low - band.high) * Math.min(1, u);
  };
  // Outline points with extra points where it crosses the ridge, so the top bends there.
  const pts: number[] = [];
  const n = f.pts.length / 2;
  for (let i = 0; i < n; i++) {
    const x0 = f.pts[i * 2], y0 = f.pts[i * 2 + 1];
    const x1 = f.pts[((i + 1) % n) * 2], y1 = f.pts[((i + 1) % n) * 2 + 1];
    pts.push(x0, y0);
    if ((x0 - ridge) * (x1 - ridge) < 0) pts.push(ridge, y0 + ((ridge - x0) / (x1 - x0)) * (y1 - y0));
  }
  const top = pts.map((v, i) => (i % 2 === 0 ? v + ox * k * h(pts[i]) : v + oy * k * h(pts[i - 1])));
  const side = hull2([...f.pts, ...top]);
  // The slope part of the top, and the ridge across it.
  const slope: number[] = [];
  for (let i = 0; i < pts.length; i += 2) if ((pts[i] - ridge) * band.down >= -1e-6) slope.push(top[i], top[i + 1]);
  const ry = pts.filter((_, i) => i % 2 === 1 && Math.abs(pts[i - 1] - ridge) < 1e-6);
  const ridgeLine = ry.length >= 2 ? [ridge + ox * k * band.high, Math.min(...ry) + oy * k * band.high, ridge + ox * k * band.high, Math.max(...ry) + oy * k * band.high] : null;
  return (
    <Group listening={false}>
      <Line points={side} closed fill={shadeHex(fill, 0.7)} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" />
      <Line points={top} closed fill={topFill ?? lighten(fill, 0.12)} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" />
      {!flatOnly && slope.length >= 6 && <Line points={hull2(slope)} closed fill="#00000038" />}
      {!flatOnly && ridgeLine && <Line points={ridgeLine} stroke={stroke} strokeWidth={strokeWidth} lineCap="round" />}
    </Group>
  );
}

/** The 3D model's mini wall: a long block about 4/5 as tall as the hump across its middle (Dec 12). */
const WALL_BASE = 0.8;
const WALL_HUMP: [number, number] = [0.24, 0.84];
/** How far (ft) the mini wall's sides bow out, so they read as soft vinyl rather than ruled lines (Goldy). */
const WALL_PUFF = 0.1;

/**
 * The mini wall with the slight 3D tilt (Goldy, Dec 12): the long low block, then the raised hump
 * across its middle with its own short side and a blue top.
 */
function WallTilt({ t, b, fill, cap, stroke, strokeWidth }: { t: BunkerType; b: PlacedBunker; fill: string; cap: string; stroke: string; strokeWidth: number }) {
  const base = WALL_BASE * t.height;
  const f = wedgeBox(t, b.orientation);
  let x0 = Infinity, x1 = -Infinity;
  if (f.kind === 'poly') for (let i = 0; i < f.pts.length; i += 2) { x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]); }
  const k = 0.13;
  const a = (-b.rot * Math.PI) / 180;
  const sx = -0.35, sy = -0.94;
  const ox = (sx * Math.cos(a) - sy * Math.sin(a)) * k;
  const oy = (sx * Math.sin(a) + sy * Math.cos(a)) * (b.flip ? -1 : 1) * k;
  const hl = (WALL_HUMP[0] * t.length) / 2, hw = (WALL_HUMP[1] * t.width) / 2;
  const hump = softBox([-hl, -hw, hl, -hw, hl, hw, -hl, hw], 0.3, WALL_PUFF);
  const body = f.kind === 'poly' ? softBox(f.pts, 0.45, WALL_PUFF) : f;
  if (hump.kind !== 'poly' || body.kind !== 'poly') return null;
  const at = (h: number) => hump.pts.map((v, i) => v + (i % 2 === 0 ? ox : oy) * h);
  const low = at(base), high = at(t.height);
  return (
    <Group listening={false}>
      <WedgeTilt t={t} b={b} band={{ x0, x1, down: 1, high: base, low: base }} outline={body.pts} flatOnly fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      <Line points={hull2([...low, ...high])} closed fill={shadeHex(fill, 0.7)} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" />
      {/* Rounded top: lit in the middle, falling off to the edges (static gradient, no blur). */}
      <Line
        points={high}
        closed
        fillRadialGradientStartPoint={{ x: ox * t.height - hl * 0.15, y: oy * t.height - hw * 0.15 }}
        fillRadialGradientEndPoint={{ x: ox * t.height, y: oy * t.height }}
        fillRadialGradientStartRadius={0}
        fillRadialGradientEndRadius={Math.max(hl, hw) * 1.15}
        fillRadialGradientColorStops={[0, lighten(cap, 0.35), 0.5, cap, 1, shadeHex(cap, 0.62)]}
        stroke={stroke}
        strokeWidth={strokeWidth}
        lineJoin="round"
      />
    </Group>
  );
}

/** Shows which end is tall on wedges and the giant wedge, and marks a giant brick on end. */
/** A can on its side drawn as a tube (Goldy's pick K, Dec 12): its real outline, shaded across so it reads round. */
function CanTube({ t, b, fill, stroke, strokeWidth }: { t: BunkerType; b: PlacedBunker; fill: string; stroke: string; strokeWidth: number }) {
  const f = footprint(t, b.orientation);
  if (f.kind !== 'poly') return null;
  let x0 = Infinity, x1 = -Infinity;
  for (let i = 0; i < f.pts.length; i += 2) { x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]); }
  const stops = [0, shadeHex(fill, 0.62), 0.22, fill, 0.42, lighten(fill, 0.35), 0.6, fill, 1, shadeHex(fill, 0.62)];
  return (
    <Line points={f.pts} closed listening={false} fillLinearGradientStartPoint={{ x: x0, y: 0 }} fillLinearGradientEndPoint={{ x: x1, y: 0 }} fillLinearGradientColorStops={stops} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" />
  );
}

function DirectionMark({ t, b, fill, cap, stroke, strokeWidth }: { t: BunkerType; b: PlacedBunker; fill: string; cap?: string; stroke: string; strokeWidth: number }) {
  if (b.orientation === 'onEnd') return <Circle radius={1} fill="#ffffff66" listening={false} />;
  const band = slopeBand(t, b.orientation, b.over);
  if (band) return <WedgeTilt t={t} b={b} band={band} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  if (t.shape === 'cylinder' && b.orientation === 'lying') return <CanTube t={t} b={b} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  if (t.shape === 'wall' && b.orientation === 'upright') return <WallTilt t={t} b={b} fill={fill} cap={cap ?? fill} stroke={stroke} strokeWidth={strokeWidth} />;
  if (tiltShape(t, b.orientation)) {
    // A plain block: the whole top is flat at its height.
    const f = footprint(t, b.orientation);
    let x0 = Infinity, x1 = -Infinity;
    if (f.kind === 'poly') for (let i = 0; i < f.pts.length; i += 2) { x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]); }
    const h = placedHeight(t, b.orientation);
    return <WedgeTilt t={t} b={b} band={{ x0, x1, down: 1, high: h, low: h }} flatOnly topFill={b.orientation === 'upright' && !t.plain ? cap : undefined} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  }
  if (b.orientation === 'lying') return null;
  const m = modelOf(t);
  if (m && t.shape === 'pyramid') return null;
  if (t.shape === 'wing' || t.shape === 'giantwedge') {
    const prof = sideProfile(t);
    // Darker band over the full-height part of the top.
    const tops = prof.filter(([, h]) => Math.abs(h - t.height) < 0.01).map(([x]) => x);
    if (tops.length < 2) return null;
    const x0 = Math.min(...tops);
    const x1 = Math.max(...tops);
    return <Rect x={x0} y={-t.width / 2} width={x1 - x0} height={t.width} fill="#00000040" listening={false} />;
  }
  if (t.shape === 'pyramid' && t.topSize) {
    const s = t.topSize;
    return <Rect x={-s / 2} y={-s / 2} width={s} height={s} stroke="#ffffff55" strokeWidth={0.15} listening={false} />;
  }
  return null;
}

/** Base corners of a pointed bunker: outline points that stick out furthest from the peak. */
function cornerPoints(pts: number[], px: number, py: number): Array<[number, number]> {
  const n = pts.length / 2;
  const d = (i: number) => Math.hypot(pts[((i + n) % n) * 2] - px, pts[((i + n) % n) * 2 + 1] - py);
  const out: Array<[number, number]> = [];
  const w = Math.max(2, Math.round(n / 8));
  for (let i = 0; i < n; i++) {
    let best = true;
    for (let k = 1; k <= w && best; k++) if (d(i - k) > d(i) || d(i + k) >= d(i)) best = false;
    if (best) out.push([pts[i * 2], pts[i * 2 + 1]]);
  }
  return out;
}

/** Soft blue glow around the edges of a selected bunker. */
const SELECT_BLUE = '#5cb8ff';
/** Build: a bunker marked as right glows green. */
const SET_GREEN = '#3ddc84';
const DEAD_GRAY = '#9a9a9a';
const DASH_TRACK = [1, 1];
const DASH_DRAW = [1.5, 1];
const NO_ANCHORS: string[] = [];
const BORDER_DASH = [4, 3];
const PHOTO_ANCHORS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
/** Selected bunker: a soft, blurry blue halo hugging the shape, with a thin light edge (Goldy's pick, look 1). */
function SelectGlow({ f, color = SELECT_BLUE }: { f: ReturnType<typeof footprint>; color?: string }) {
  // Still rings, widest and faintest first (no canvas blur: its cost grows with zoom).
  const rings = [
    { w: 3.6, a: '22' },
    { w: 2.4, a: '40' },
    { w: 1.1, a: '8c' },
  ];
  return (
    <>
      {rings.map((r, i) =>
        f.kind === 'circle' ? (
          <Circle key={i} radius={f.r} strokeWidth={r.w} stroke={color + r.a} listening={false} perfectDrawEnabled={false} />
        ) : (
          <Line key={i} points={f.pts} closed strokeWidth={r.w} stroke={color + r.a} lineJoin="round" listening={false} perfectDrawEnabled={false} />
        ),
      )}
    </>
  );
}

/** Light edge drawn over the selected bunker, so the shape's outline stays crisp inside the glow. */
function SelectEdge({ f }: { f: ReturnType<typeof footprint> }) {
  return f.kind === 'circle' ? (
    <Circle radius={f.r + 0.12} stroke="#bfe9ff" strokeWidth={0.14} listening={false} />
  ) : (
    <Line points={f.pts} closed stroke="#bfe9ff" strokeWidth={0.14} lineJoin="round" listening={false} />
  );
}

/** Dorito from above: an even triangle with soft (puffy) corners and three shaded sides rising to the tip. */
function SoftDorito({ pts, fill, stroke, strokeWidth, shadow }: { pts: number[]; fill: string; stroke: string; strokeWidth: number; shadow: object }) {
  const side = Math.hypot(pts[2] - pts[0], pts[3] - pts[1]);
  const r = side * 0.12;
  const path = (ctx: Konva.Context) => {
    const n = 3;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const px = pts[i * 2], py = pts[i * 2 + 1];
      const ax = pts[((i + n - 1) % n) * 2], ay = pts[((i + n - 1) % n) * 2 + 1];
      const bx = pts[((i + 1) % n) * 2], by = pts[((i + 1) % n) * 2 + 1];
      const la = Math.hypot(ax - px, ay - py), lb = Math.hypot(bx - px, by - py);
      const p1 = [px + ((ax - px) / la) * r, py + ((ay - py) / la) * r];
      const p2 = [px + ((bx - px) / lb) * r, py + ((by - py) / lb) * r];
      if (i === 0) ctx.moveTo(p1[0], p1[1]);
      else ctx.lineTo(p1[0], p1[1]);
      ctx.quadraticCurveTo(px, py, p2[0], p2[1]);
    }
    ctx.closePath();
  };
  const shades = [tint(fill, 0.28), fill, darken(fill, 0.22)];
  return (
    <>
      <Shape
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        hitStrokeWidth={3}
        {...shadow}
        sceneFunc={(ctx, shape) => {
          path(ctx);
          ctx.fillStrokeShape(shape);
        }}
      />
      <Shape
        listening={false}
        sceneFunc={(ctx) => {
          // Three sides, each from the tip (middle) out to one edge, clipped to the soft outline.
          ctx.save();
          path(ctx);
          ctx.clip();
          for (let i = 0; i < 3; i++) {
            const j = (i + 1) % 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(pts[i * 2] * 1.3, pts[i * 2 + 1] * 1.3);
            ctx.lineTo(pts[j * 2] * 1.3, pts[j * 2 + 1] * 1.3);
            ctx.closePath();
            ctx.fillStyle = shades[i];
            ctx.fill();
          }
          ctx.restore();
          path(ctx);
          ctx.strokeStyle = stroke;
          ctx.lineWidth = strokeWidth;
          ctx.stroke();
        }}
      />
    </>
  );
}

/** Darker version of a color. */
function darken(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - amount)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function ZoneShape({ zone, selected, editable, onSelect, onMove }: { zone: Zone; selected: boolean; editable: boolean; onSelect: () => void; onMove: (pts: number[], final: boolean) => void }) {
  const moved = (e: KonvaEventObject<DragEvent>, final: boolean) => {
    const n = e.target;
    const dx = n.x();
    const dy = n.y();
    const pts = zone.points.map((v, i) => v + (i % 2 === 0 ? dx : dy));
    n.position({ x: 0, y: 0 });
    onMove(pts, final);
  };
  const stretch = (i: number, e: KonvaEventObject<DragEvent>, final: boolean) => {
    e.cancelBubble = true;
    const [x, y] = clampToField(e.target.x(), e.target.y());
    const pts = zone.points.slice();
    pts[i * 2] = Math.round(x * 10) / 10;
    pts[i * 2 + 1] = Math.round(y * 10) / 10;
    onMove(pts, final);
  };
  return (
    <Group>
      <Group draggable={editable && selected} listening={editable} onDragMove={(e) => moved(e, false)} onDragEnd={(e) => moved(e, true)} onTap={onSelect} onClick={onSelect}>
        {/* Soft border: a wide faint stroke under a thinner dashed one. Dead zones are darker. */}
        {/* Soft glowing border: blue for zones, gray for dead zones (Goldy). Brighter when selected. */}
        <Line points={zone.points} closed tension={0.45} stroke={(zone.dead ? DEAD_GRAY : SELECT_BLUE) + (selected ? '30' : '1c')} strokeWidth={selected ? 4.2 : 3.4} lineJoin="round" listening={false} perfectDrawEnabled={false} />
        <Line name="zone" points={zone.points} closed tension={0.45} fill={zone.color + (zone.dead ? '70' : '30')} stroke={(zone.dead ? DEAD_GRAY : SELECT_BLUE) + (selected ? '70' : '38')} strokeWidth={selected ? 2.6 : 2} lineJoin="round" perfectDrawEnabled={false} />
        <Line name="zone" points={zone.points} closed tension={0.45} stroke={zone.dead ? '#d0d0d0' : '#bfe9ff'} strokeWidth={selected ? 0.4 : 0.25} lineJoin="round" />
      </Group>
      {/* Stretch handles: drag a dot to pull that part of the zone. */}
      {editable &&
        selected &&
        Array.from({ length: zone.points.length / 2 }, (_, i) => (
          <Circle
            key={i}
            x={zone.points[i * 2]}
            y={zone.points[i * 2 + 1]}
            radius={1.3}
            fill="#ffffff"
            stroke={zone.dead ? '#222' : zone.color}
            strokeWidth={0.45}
            hitStrokeWidth={2.5}
            draggable
            onDragMove={(e) => stretch(i, e, false)}
            onDragEnd={(e) => stretch(i, e, true)}
          />
        ))}
    </Group>
  );
}

/** Bunkers Build shows without a type code: their shapes say what they are (Goldy, Dec 12). */
const NO_BUILD_CODE = new Set(['clover', 'snake']);

/**
 * Build's type code fits fully inside the bunker (Goldy, Dec 12): at most 2 ft tall, shrunk to the
 * bunker's size, and turned to read along a bunker that runs up and down the screen, read from
 * the bunker's rear (the player behind it, facing the other team).
 */
function labelFit(t: BunkerType, b: PlacedBunker, text: string): { size: number; turn: boolean } {
  const f = footprint(t, b.orientation);
  let w = 2 * footprintRadius(t, b.orientation);
  let h = w;
  if (f.kind === 'poly') {
    const a = (b.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < f.pts.length; i += 2) {
      const x = f.pts[i] * c - f.pts[i + 1] * s, y = f.pts[i] * s + f.pts[i + 1] * c;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    w = x1 - x0; h = y1 - y0;
  }
  const turn = h > w * 1.3;
  const along = turn ? h : w, across = turn ? w : h;
  // Bold capitals with their outline run about 0.75 of the font size wide each.
  const size = Math.min(2, across * 0.6, (along * 0.85) / (0.75 * text.length));
  return { size, turn };
}

function CenteredText({ text, x = 0, y = 0, size, color, bold, shadow, outline }: { text: string; x?: number; y?: number; size: number; color: string; bold?: boolean; shadow?: boolean; outline?: boolean }) {
  const w = 40;
  return (
    <Text
      x={x - w / 2}
      y={y}
      width={w}
      align="center"
      text={text}
      fontSize={size}
      fontStyle={bold ? 'bold' : 'normal'}
      fontFamily="-apple-system, system-ui, Helvetica, Arial, sans-serif"
      fill={color}
      stroke={outline ? '#000000' : shadow ? '#000000aa' : undefined}
      strokeWidth={outline ? size * 0.16 : shadow ? size * 0.12 : 0}
      fillAfterStrokeEnabled
      lineJoin="round"
      listening={false}
      perfectDrawEnabled={false}
    />
  );
}

function centroid(pts: number[]): [number, number] {
  let x = 0;
  let y = 0;
  const n = pts.length / 2;
  for (let i = 0; i < pts.length; i += 2) {
    x += pts[i];
    y += pts[i + 1];
  }
  return [x / n, y / n];
}

/** Thin out a freehand outline so it is light and smooth. */
/**
 * Cleans up a finger-drawn zone: evens out the wobble, then keeps a handful of evenly spaced
 * points. Drawn with a smooth curve through them, and each point becomes a stretch handle.
 */
function smoothZone(raw: number[]): number[] {
  const n = raw.length / 2;
  // Moving average around the loop.
  const sm: number[] = [];
  const w = Math.max(1, Math.min(6, Math.floor(n / 8)));
  for (let i = 0; i < n; i++) {
    let sx = 0;
    let sy = 0;
    for (let k = -w; k <= w; k++) {
      const j = (i + k + n) % n;
      sx += raw[j * 2];
      sy += raw[j * 2 + 1];
    }
    sm.push(sx / (2 * w + 1), sy / (2 * w + 1));
  }
  // Even spacing along the closed outline.
  const seg: number[] = [];
  let per = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const d = Math.hypot(sm[j * 2] - sm[i * 2], sm[j * 2 + 1] - sm[i * 2 + 1]);
    seg.push(d);
    per += d;
  }
  const count = Math.max(6, Math.min(14, Math.round(per / 12)));
  const out: number[] = [];
  let i = 0;
  let acc = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * per;
    while (acc + seg[i] < target && i < n - 1) {
      acc += seg[i];
      i++;
    }
    const j = (i + 1) % n;
    const f = seg[i] > 0 ? (target - acc) / seg[i] : 0;
    out.push(sm[i * 2] + (sm[j * 2] - sm[i * 2]) * f, sm[i * 2 + 1] + (sm[j * 2 + 1] - sm[i * 2 + 1]) * f);
  }
  return out.map((v) => Math.round(v * 10) / 10);
}

export function simplify(pts: number[]): number[] {
  const out: number[] = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    const lx = out[out.length - 2];
    const ly = out[out.length - 1];
    if (Math.hypot(pts[i] - lx, pts[i + 1] - ly) >= 3) out.push(pts[i], pts[i + 1]);
  }
  const step = Math.ceil(out.length / 2 / 40);
  if (step <= 1) return out;
  const thin: number[] = [];
  for (let i = 0; i < out.length; i += 2 * step) thin.push(out[i], out[i + 1]);
  return thin;
}


/** One field walk mark: lanes and bounce shots are arrows, breakouts are smooth paths. */
// Memo'd: drawing a new mark or dragging one point doesn't redraw all the others.
const MarkShape = memo(function MarkShape({ m, selected, editable, onSelect: selectId, onMove: moveId }: { m: Mark; selected: boolean; editable: boolean; onSelect: (id: string) => void; onMove: (id: string, pts: number[], final: boolean) => void }) {
  const onSelect = () => selectId(m.id);
  const onMove = (pts: number[], final: boolean) => moveId(m.id, pts, final);
  const info = layerInfo(m.layer);
  const w = selected ? 0.75 : 0.5;
  const common = {
    stroke: info.color,
    fill: info.color,
    strokeWidth: w,
    pointerLength: 2.2,
    pointerWidth: 2.2,
    lineCap: 'round' as const,
    lineJoin: 'round' as const,
    hitStrokeWidth: 4,
    listening: editable,
    onTap: onSelect,
    onClick: onSelect,
    perfectDrawEnabled: false,
  };
  // No canvas blur (its cost grows with zoom and froze the iPad): a soft dark edge under each arrow,
  // and a still blue halo under the selected one.
  const under = (pts: number[], width: number, tension = 0) => (
    <>
      {selected && <Line points={pts} tension={tension} stroke={SELECT_BLUE + '55'} strokeWidth={width + 2.6} lineCap="round" lineJoin="round" listening={false} perfectDrawEnabled={false} />}
      {selected && <Line points={pts} tension={tension} stroke={SELECT_BLUE + '99'} strokeWidth={width + 1.2} lineCap="round" lineJoin="round" listening={false} perfectDrawEnabled={false} />}
      {!selected && <Line points={pts} tension={tension} stroke="#00000055" strokeWidth={width + 0.45} lineCap="round" lineJoin="round" listening={false} perfectDrawEnabled={false} />}
    </>
  );
  const n = m.points.length;
  const p = m.points;
  // A lane is a lob: a thick arrow with a gentle bow over a faint straight ground track, so it reads as an arc
  // (Goldy liked the arch, just a bit less than it was).
  let lob: number[] | null = null;
  if (m.layer === 'lane' && n === 4) {
    const dx = p[2] - p[0], dy = p[3] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(4, len * 0.08);
    // Bow toward the top of the screen (like seeing the arc from the side).
    let nx = -dy / len, ny = dx / len;
    if (ny > 0) (nx = -nx), (ny = -ny);
    const cx = (p[0] + p[2]) / 2 + nx * bow * 2, cy = (p[1] + p[3]) / 2 + ny * bow * 2;
    lob = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      lob.push((1 - t) * (1 - t) * p[0] + 2 * (1 - t) * t * cx + t * t * p[2], (1 - t) * (1 - t) * p[1] + 2 * (1 - t) * t * cy + t * t * p[3]);
    }
  }
  const drag = (i: number, e: KonvaEventObject<DragEvent>, final: boolean) => {
    e.cancelBubble = true;
    const [x, y] = clampToField(e.target.x(), e.target.y());
    const pts = m.points.slice();
    pts[i * 2] = Math.round(x * 10) / 10;
    pts[i * 2 + 1] = Math.round(y * 10) / 10;
    onMove?.(pts, final);
  };
  return (
    <Group>
      {lob ? (
        <>
          <Line points={p} stroke={info.color + '8c'} strokeWidth={0.25} dash={DASH_TRACK} listening={false} perfectDrawEnabled={false} />
          {under(lob, selected ? 1.4 : 1.1)}
          <Arrow {...common} points={lob} strokeWidth={selected ? 1.4 : 1.1} pointerLength={3} pointerWidth={3.2} />
        </>
      ) : m.layer === 'breakout' ? (
        <>
          {under(p, w, 0.4)}
          <Arrow {...common} points={p} tension={0.4} />
        </>
      ) : (
        <>
          {under(p, w)}
          <Arrow {...common} points={p} />
        </>
      )}
      <Circle x={p[0]} y={p[1]} radius={0.9} fill={info.color} stroke="#00000080" strokeWidth={0.15} listening={false} />
      {m.layer === 'bounce' && n > 4 && <Circle x={p[2]} y={p[3]} radius={0.7} fill="#ffffff" stroke={info.color} strokeWidth={0.3} listening={false} />}
      {m.name && <CenteredText text={m.name} x={p[0]} y={p[1] - 3.4} size={2.2} color={info.color} bold shadow />}
      {/* Selected: drag any point to move it. */}
      {editable &&
        selected &&
        Array.from({ length: n / 2 }, (_, i) => (
          <Circle
            key={i}
            x={p[i * 2]}
            y={p[i * 2 + 1]}
            radius={1.2}
            fill="#ffffff"
            stroke={info.color}
            strokeWidth={0.45}
            hitStrokeWidth={3}
            draggable
            onDragMove={(e) => drag(i, e, false)}
            onDragEnd={(e) => drag(i, e, true)}
          />
        ))}
    </Group>
  );
});

/** Line of sight viewer: a little cartoon paintball player seen from above (Goldy asked for a player, not a target). */
function SightPlayer() {
  return (
    <Group scaleX={1.6} scaleY={1.6}>
      {/* Bigger invisible grab area. */}
      <Circle radius={4.5} fill="transparent" />
      {/* Shadow */}
      <Ellipse x={0.35} y={0.5} radiusX={2.7} radiusY={2.3} fill="#000000" opacity={0.25} listening={false} />
      {/* Shoulders / jersey */}
      <Ellipse radiusX={2.6} radiusY={1.9} fill="#2b86e6" stroke="#0a0a0a" strokeWidth={0.3} />
      <Line points={[-2.4, 0.2, 2.4, 0.2]} stroke="#ffffff" strokeWidth={0.35} listening={false} />
      {/* Marker held out front */}
      <Line points={[0.4, -0.3, 0.4, -4]} stroke="#1a1a1a" strokeWidth={0.6} lineCap="round" listening={false} />
      <Circle x={0.4} y={-1.6} radius={0.75} fill="#f2552c" stroke="#0a0a0a" strokeWidth={0.2} listening={false} />
      {/* Head with mask and goggles */}
      <Circle radius={1.35} fill="#ffd24a" stroke="#0a0a0a" strokeWidth={0.3} />
      <Line points={[-1.05, -0.45, 1.05, -0.45]} stroke="#0a0a0a" strokeWidth={0.55} lineCap="round" listening={false} />
      <Circle x={-0.45} y={-0.5} radius={0.22} fill="#7fdcff" listening={false} />
      <Circle x={0.45} y={-0.5} radius={0.22} fill="#7fdcff" listening={false} />
    </Group>
  );
}

