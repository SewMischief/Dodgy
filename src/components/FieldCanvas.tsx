import { uiFont } from '../lib/font';
import { flushSync } from 'react-dom';
import FitBar from './FitBar';
import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { familyIndex, look, tint } from '../lib/look';
import Konva from 'konva';
import { Arrow, Circle, Ellipse, Group, Image as KImage, Layer, Line, Rect, Shape, Stage, Text } from 'react-konva';
import { CONE_EDGE, CONE_MID, SLOW_NOTE, WIND_COLOR, heatMap, laneLook, shooters, slowText } from '../lib/laneLook';
import { laneAz, windLane, windNote, type MatchWind } from '../weather/windLane';
import { laneFlight, slowAt } from '../physics/lanes';
import { Balls } from './ShotLine';
import { markHeights } from '../lib/marks';
import { RIM, aimShot, simShots, widthAt, type ShotSim } from '../physics/shotSim';
import { pathFrom } from '../lib/shotSim2d';
import type { SightBlocker } from '../lib/sight';
import SimHandles from './SimHandles';
import { labelParts, type NameSide, type Named } from '../lib/nameLabels';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { BunkerType, Layout, Mark, MarkLayer, PlacedBunker, Settings, SunSpot, Zone } from '../lib/types';
import { layerInfo, layerShown, marksOf, shows } from '../lib/marks';
import { FIELD_LENGTH, FIELD_WIDTH, GRID } from '../lib/types';
import { colorsOf, DRAW_SCALE, palette, placedOutline, softBox, footprint, wedgeBox, tiltShape, footprintRadius, modelOf, placedHeight, scaleOutline, sideProfile, slopeBand, typeById } from '../lib/library';
import { startBoxes, type BoxSpot } from '../lib/startBoxes';
import { clampToField } from '../lib/edit';
import { makeHold } from '../lib/hold';
import { byShown } from '../lib/layerShare';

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
  onZoneMove: (id: string, points: number[], final: boolean) => void;
  onZoneDrawn: (points: number[]) => void;
  onDoubleTapEmpty: (x: number, y: number) => void;
  /** Line of sight: where the viewer stands, or null when sight is off. */
  sight?: { x: number; y: number } | null;
  onSightMove?: (x: number, y: number) => void;
  /** The shot simulator's shot, or null for none, and moving its ends. */
  sim?: ShotSim | null;
  /** What the bunkers block for that shot, once it's worked out. */
  simBlockers?: SightBlocker[] | null;
  onSim?: (s: ShotSim, final: boolean) => void;
  /** A mark's points were dragged (selected mark, handles). */
  onMarkMove?: (id: string, points: number[], final: boolean) => void;
  /** Plan: zones are layers, so they can be changed while bunkers are locked. */
  zonesEditable?: boolean;
  /** A tap only says what a note is about: every bunker, line, and zone can be tapped, and nothing moves or draws. */
  picking?: boolean;
  /** Just looking: a line can be tapped to shoot it, but nothing moves. */
  looking?: boolean;
  /** Plan, naming bunkers: locked bunkers can still be tapped to pick one. */
  tapBunkers?: boolean;
  /** Bunker labels to show in place of our codes: the public names, blue where one was picked. */
  pubLabels?: Map<string, { text: string; picked: boolean }>;
  /** Plan and Review: holding a bunker opens its card (a tap does nothing, to lower mistakes). */
  onHoldBunker?: (id: string) => void;
  /** Spots with a note on them. */
  dots?: Array<{ id: string; x: number; y: number }>;
  /** Sun shadows on the field, or null for none. */
  sun?: SunSpot | null;
}

const MARGIN = 7; // feet of space around the field
/** The same on end, as in Breakouts: a phone needs all the width it has. */
const END_MARGIN = 2;
/** Whether the field stands on end here: an upright phone (the same screens as .plan-field's padding in styles.css). */
export const standsOnEnd = () => document.documentElement.matches('.phone:not(.tablet)') && matchMedia('(orientation: portrait)').matches;
/** Out of the flow, so the room under a field on end can't make the page scroll. */
const ON_GLASS = { position: 'absolute' } as const;
/** Pixels per foot of the Sightlines shade picture. */
const SHADE_PX = 6;

const FieldCanvas = forwardRef<FieldApi, Props>(function FieldCanvas(props, ref) {
  // Steady handlers, so dragging one bunker doesn't redraw all the others.
  const propsRef = useRef(props);
  propsRef.current = props;
  const selectBunker = useCallback((id: string) => propsRef.current.onSelect({ kind: 'bunker', id }), []);
  const selectMark = useCallback((id: string) => propsRef.current.onSelect({ kind: 'mark', id }), []);
  const holdBunker = useCallback((id: string) => propsRef.current.onHoldBunker?.(id), []);
  const moveMark = useCallback((id: string, pts: number[], final: boolean) => propsRef.current.onMarkMove?.(id, pts, final), []);
  const { layout, library, settings, selected, picking, looking } = props;
  const boxType = typeById(library, 'startbase')!;
  const boxes = useMemo(() => startBoxes(layout, boxType.width), [layout.startBoxes, boxType.width]); // eslint-disable-line react-hooks/exhaustive-deps
  const mode = picking ? 'edit' : props.mode;
  const lanes0 = laneLook(settings, layout.site);
  // Same wind, same object, so the marks (memo) don't all redraw on every render.
  const windKey = lanes0.wind ? JSON.stringify(lanes0.wind) : '';
  const wind = useMemo(() => lanes0.wind, [windKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const lanes = { ...lanes0, wind };
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [size, setSize] = useState({ w: 800, h: 600, head: 0, foot: 0 });
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [flat, setFlat] = useState(false);
  const [drawing, setDrawing] = useState<number[] | null>(null);
  const gesture = useRef<null | { startDist: number; startZoom: number; startPan: { x: number; y: number }; startMid: { x: number; y: number } }>(null);
  const pendingView = useRef<{ zoom: number; panX: number; panY: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let note: Element | null = null;
    const measure = () => {
      // Its bottom padding is the room for the tools under a field on end (.plan-field in styles.css). A note's box opens
      // over the top and grows as you type, so the field stays under it and every bunker can still be tapped.
      const foot = parseFloat(getComputedStyle(el).paddingBottom) || 0;
      const box = foot ? document.querySelector('.nt-box') : null;
      if (box !== note) {
        if (note) ro.unobserve(note);
        if (box) ro.observe(box);
        note = box;
      }
      setSize({ w: el.clientWidth, h: el.clientHeight, head: box ? box.getBoundingClientRect().bottom - el.getBoundingClientRect().top : 0, foot });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, []);

  // On an upright phone the field stands on end, our side at the bottom, as in Breakouts: about a third bigger
  // (Goldy's pick CH-A, Dec 29). Pictures and slides still show it lying down.
  const turn = size.foot > 0 && !flat;
  const clearH = Math.max(100, size.h - size.head - size.foot);
  const fitScale = turn
    ? Math.min(size.w / (FIELD_WIDTH + END_MARGIN * 2), clearH / (FIELD_LENGTH + END_MARGIN * 2))
    : Math.min(size.w / (FIELD_LENGTH + MARGIN * 2), size.h / (FIELD_WIDTH + MARGIN * 2));
  /** Where the field's (0, 0) corner sits with the field in the middle: top left, or bottom left on end. */
  const corner = (s: number): [number, number] => (turn ? [(size.w - FIELD_WIDTH * s) / 2, size.head + (clearH + FIELD_LENGTH * s) / 2] : [(size.w - FIELD_LENGTH * s) / 2, (size.h - FIELD_WIDTH * s) / 2]);
  const scale = fitScale * view.zoom;
  const [cornerX, cornerY] = corner(scale);
  const originX = cornerX + view.panX;
  const originY = cornerY + view.panY;

  const toField = (px: number, py: number): [number, number] => (turn ? [(originY - py) / scale, (px - originX) / scale] : [(px - originX) / scale, (py - originY) / scale]);
  const toGlass = (x: number, y: number): [number, number] => (turn ? [originX + y * scale, originY - x * scale] : [originX + x * scale, originY + y * scale]);

  // The shot simulator's handles, over the field: they follow the stage while a finger moves or zooms it.
  const simProj = useRef<(x: number, y: number, h: number) => [number, number] | null>(() => null);
  simProj.current = (x, y) => {
    const st = stageRef.current, r = wrapRef.current?.getBoundingClientRect();
    const [gx, gy] = toGlass(x, y);
    return st && r ? [r.left + st.x() + gx * st.scaleX(), r.top + st.y() + gy * st.scaleY()] : null;
  };
  const simGround = useRef<(cx: number, cy: number) => [number, number] | null>(() => null);
  simGround.current = (cx, cy) => {
    const r = wrapRef.current?.getBoundingClientRect();
    return r ? toField(cx - r.left, cy - r.top) : null;
  };
  const simSync = useRef<() => void>(() => {});
  const simOn = !!props.sim && mode === 'edit';
  useEffect(() => {
    const st = stageRef.current;
    if (!simOn || !st) return;
    const follow = () => simSync.current();
    st.on('xChange.sim yChange.sim scaleXChange.sim', follow);
    return () => void st.off('.sim');
  }, [simOn]);

  const shoot = useRef<(pxPerFt: number) => string | null>(() => null);
  shoot.current = (pxPerFt) => {
    const st = stageRef.current;
    if (!st) return null;
    const m = 9;
    return st.toDataURL({
      x: originX - m * scale,
      y: originY - m * scale,
      width: (FIELD_LENGTH + m * 2) * scale,
      height: (FIELD_WIDTH + m * 2) * scale,
      pixelRatio: pxPerFt / scale,
      mimeType: 'image/png',
    });
  };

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
      if (!turn) return shoot.current(pxPerFt);
      flushSync(() => setFlat(true));
      const url = shoot.current(pxPerFt);
      flushSync(() => setFlat(false));
      return url;
    },
  }));


  // ---- Two-finger gestures: pinch zooms. ----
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
      if (stage.isDragging()) stage.stopDrag();
      gesture.current = { startDist: info.dist, startZoom: view.zoom, startPan: { x: view.panX, y: view.panY }, startMid: info.mid };
      return;
    }
    {
      const g = gesture.current;
      const zoom = Math.min(8, Math.max(0.6, (g.startZoom * info.dist) / g.startDist));
      // Keep the point between the fingers under the fingers.
      const s0 = fitScale * g.startZoom;
      const s1 = fitScale * zoom;
      const [cx0, cy0] = corner(s0);
      const [cx1, cy1] = corner(s1);
      const ox1 = info.mid.x - ((g.startMid.x - cx0 - g.startPan.x) / s0) * s1;
      const oy1 = info.mid.y - ((g.startMid.y - cy0 - g.startPan.y) / s0) * s1;
      // Move the whole stage directly while the fingers are down (no React work per frame); the new view is
      // saved once, when the fingers lift.
      pendingView.current = { zoom, panX: ox1 - cx1, panY: oy1 - cy1 };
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
      gesture.current = null;
      if (pendingView.current) settleStage(pendingView.current);
      pendingView.current = null;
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

  const paintKey = look.id + palette.body + palette.cap + palette.mirror;
  const fieldGroupProps = { x: originX, y: originY, scaleX: scale, scaleY: scale, rotation: turn ? -90 : 0 };

  return (
    <div ref={wrapRef} className="field-wrap plan-field">
      <Stage
        ref={stageRef}
        style={ON_GLASS}
        width={size.w}
        height={size.h}
        draggable={mode === 'edit'}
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
            <FieldLines lookId={look.id} turn={turn} />
            {(['left', 'right'] as const).map((side) => (
              <StartBase key={side} at={boxes[side]} t={boxType} />
            ))}
          </Group>
          <Group {...fieldGroupProps}>
            {layout.zones.filter((z) => shows(settings, 'zones')).map((z) => (
              <ZoneShape
                key={z.id}
                zone={z}
                selected={selected?.kind === 'zone' && selected.id === z.id}
                editable={mode === 'edit' && (!!props.zonesEditable || !!picking)}
                pinned={picking}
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
          {lanes.heat && layerShown(settings, 'lane') && <HeatImage marks={marksOf(layout).filter((m) => byShown(m, settings.hideBy))} bounce={lanes.bounce} paint={lanes.paint} groupProps={fieldGroupProps} />}
          {/* Bunkers are locked here (they're built in 3D); Plan can tap one to name it. */}
          <Group {...fieldGroupProps} listening={!!props.tapBunkers || !!props.onHoldBunker}>
            {layout.bunkers.map((b) => {
              const t = typeById(library, b.typeId);
              if (!t) return null;
              return (
                <BunkerShape
                  key={b.id}
                  b={b}
                  t={t}
                  colorByType={settings.colorByType}
                  paint={paintKey}
                  turn={turn}
                  tappable={!!props.tapBunkers}
                  selected={selected?.kind === 'bunker' && selected.id === b.id}
                  onSelect={selectBunker}
                  onHold={props.onHoldBunker ? holdBunker : undefined}
                />
              );
            })}
          </Group>
        </Layer>
        <Layer>
          <Group {...fieldGroupProps}>
              {marksOf(layout)
                .filter((m) => layerShown(settings, m.layer) && byShown(m, settings.hideBy) && !(selected?.kind === 'mark' && selected.id === m.id))
                .map((m) => (
                  <MarkShape
                    key={m.id}
                    m={m}
                    cones={lanes.cones}
                    bounce={lanes.bounce}
                    wind={lanes.wind}
                    paint={lanes.paint}
                    gun={lanes.gun}
                    turn={turn}
                    selected={false}
                    editable={mode === 'edit'}
                    pinned={picking || looking}
                    onSelect={selectMark}
                    onMove={moveMark}
                  />
                ))}
          </Group>
          <Group {...fieldGroupProps} listening={false}>
            {/* Plan and Review show the Bunker names layer, right on the bunker, and nothing when it's off (Goldy). */}
            {/* Each name can differ per team's end and be nudged and turned (src/lib/nameLabels.ts). */}
            {shows(settings, 'names') && layout.bunkers.map((b) => {
              if (!typeById(library, b.typeId)) return null;
              const pub = props.pubLabels?.get(b.id);
              if (props.pubLabels) return pub ? <NameLabel key={b.id} item={{ name: pub.text }} x={b.x} y={b.y} size={2.5} turn={turn} color={pub.picked ? '#7dd3fc' : undefined} /> : null;
              return <NameLabel key={b.id} item={b} x={b.x} y={b.y} size={2.5} side={settings.nameSide} flip={settings.nameFlip} turn={turn} />;
            })}
            {!props.pubLabels && layout.zones.filter((z) => shows(settings, 'zones')).map((z) => {
              const [cx, cy] = centroid(z.points);
              return <NameLabel key={z.id} item={z} x={cx} y={cy} size={3} side={settings.nameSide} flip={settings.nameFlip} turn={turn} zone />;
            })}
          </Group>
        </Layer>
        {/* The selected mark, the line being drawn, and the sight player: only this small layer redraws while a finger moves them. */}
        <Layer>
          <Group {...fieldGroupProps}>
              {marksOf(layout)
                .filter((m) => layerShown(settings, m.layer) && byShown(m, settings.hideBy) && selected?.kind === 'mark' && selected.id === m.id)
                .map((m) => (
                  <MarkShape
                    key={m.id}
                    m={m}
                    cones={lanes.cones}
                    bounce={lanes.bounce}
                    wind={lanes.wind}
                    paint={lanes.paint}
                    gun={lanes.gun}
                    turn={turn}
                    selected
                    editable={mode === 'edit'}
                    pinned={picking || looking}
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
            {props.dots?.map((d) => (
              // The same size on screen however far it's zoomed in, just off the middle so the thing still shows.
              <Circle key={d.id} x={d.x + 9 / scale} y={d.y + (turn ? 9 : -9) / scale} radius={5.5 / scale} fill="#f5c518" stroke="#1c1917" strokeWidth={1.5 / scale} listening={false} />
            ))}
            {props.sim && props.simBlockers && !picking && <SimShape turn={turn} touch={Math.max(4, 22 / scale)} sim={props.sim} paint={lanes.paint} blockers={props.simBlockers} onMove={(s, final) => props.onSim?.(s, final)} />}
            {props.sight && (
              <Group
                x={props.sight.x}
                y={props.sight.y}
                draggable={!picking}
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
                <Group rotation={turn ? 90 : 0}><SightPlayer /></Group>
              </Group>
            )}
          </Group>
        </Layer>
      </Stage>
      {props.sim && mode === 'edit' && (
        <SimHandles sim={props.sim} proj={simProj} ground={simGround} sync={simSync} host={wrapRef} onMove={(s, final) => props.onSim?.(s, final)} />
      )}
      <FitBar
        onZoom={(k) => {
          // Zoom in or out around the middle of what's on screen.
          const zoom = Math.min(8, Math.max(0.6, view.zoom * k));
          setView({ zoom, panX: (view.panX * zoom) / view.zoom, panY: (view.panY * zoom) / view.zoom });
        }}
        onFit={() => setView({ zoom: 1, panX: 0, panY: 0 })}
        fitted={view.zoom === 1 && view.panX === 0 && view.panY === 0}
      />
      {mode === 'zone' && <div className="hint">Draw around an area with one finger to make a zone.</div>}
      {mode === 'mark' && props.markLayer && (
        <div className="hint" style={{ borderColor: layerInfo(props.markLayer).color }}>
          {layerInfo(props.markLayer).name}: {layerInfo(props.markLayer).how}
        </div>
      )}
    </div>
  );
});

export default FieldCanvas;

/** The shot simulator from above: red edges 95 of 100 balls stay inside, the white middle shot, and its two ends to drag. */
function SimShape({ turn, touch, sim, paint, blockers, onMove }: { turn: boolean; /** Finger room around each end, ft. */ touch: number; sim: ShotSim; paint: number; blockers: SightBlocker[]; onMove: (s: ShotSim, final: boolean) => void }) {
  const a = aimShot(sim, paint);
  const shots = simShots(a);
  const line = (p: Parameters<typeof pathFrom>[0]) => pathFrom(p, sim, a.dir, blockers);
  const right = line(shots.rim[0]), left = line(shots.rim[RIM / 2]);
  const back: number[] = [];
  for (let i = left.length - 2; i >= 0; i -= 2) back.push(left[i], left[i + 1]);
  const mid = line(shots.center);
  // Stopped by a bunker well before the target: say so instead of a width that never gets there.
  const blocked = Math.hypot(mid[mid.length - 2] - sim.x, mid[mid.length - 1] - sim.y) < a.dist - 3;
  const wide = widthAt(shots, a.dist);
  const drag = (end: 'start' | 'target') => {
    const go = (e: KonvaEventObject<DragEvent>, final: boolean) => {
      // The end's own drag, not the field's.
      e.cancelBubble = true;
      const [x, y] = clampToField(e.target.x(), e.target.y()).map((v) => Math.round(v * 10) / 10);
      e.target.position({ x, y });
      onMove(end === 'start' ? { ...sim, x, y } : { ...sim, tx: x, ty: y }, final);
    };
    return { draggable: true, onDragMove: (e: KonvaEventObject<DragEvent>) => go(e, false), onDragEnd: (e: KonvaEventObject<DragEvent>) => go(e, true) };
  };
  return (
    <>
      <Line points={[...right, ...back]} closed fill={CONE_EDGE} opacity={0.35} listening={false} />
      <Line points={right} stroke={CONE_EDGE} strokeWidth={0.3} listening={false} />
      <Line points={left} stroke={CONE_EDGE} strokeWidth={0.3} listening={false} />
      <Line points={mid} stroke={CONE_MID} strokeWidth={0.35} listening={false} />
      <Group x={sim.x} y={sim.y} {...drag('start')}>
        <Circle radius={touch} fill="#000" opacity={0} />
        <Circle radius={1.6} fill="#23262b" stroke="#ffffff" strokeWidth={0.6} />
      </Group>
      <Group x={sim.tx} y={sim.ty} {...drag('target')}>
        <Circle radius={touch} fill="#000" opacity={0} />
        <Circle radius={1.6} fill="#ffffff" stroke={CONE_EDGE} strokeWidth={0.7} />
        <Circle radius={0.5} fill={CONE_EDGE} />
        <Group rotation={turn ? 90 : 0}>
          <Text text={a.reaches ? `${Math.round(a.dist)} ft${blocked ? ': blocked' : wide ? `: ${wide.toFixed(1)} ft wide` : ''}` : 'Out of reach'} x={-12} y={2.8} width={24} align="center" fontSize={2.5} fontStyle="bold" fontFamily={uiFont()} fill="#fff" stroke="#111" strokeWidth={0.7} fillAfterStrokeEnabled listening={false} />
        </Group>
      </Group>
    </>
  );
}

/** Bunkers shorter than this don't block sight (snake beams, low cakes). */
const SIGHT_MIN_HEIGHT = 3;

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
    const o = placedOutline(b, t);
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
  // Far enough to leave the field from any spot on it (the diagonal is ~192 ft). It was 400 ft, which made every
  // shadow piece twice as long as needed for the canvas to fill (review R6, Dec 16).
  const FAR = 200;
  // The view comes from a body-wide spot, not a single point (Goldy): shadows are cast from the middle and from four
  // points 1.5 ft out. Ground hidden from all of them is fully dark; ground only some of them can see is lighter.
  const SPREAD = 1.5;
  const eyes = [viewer, { x: viewer.x - SPREAD, y: viewer.y }, { x: viewer.x + SPREAD, y: viewer.y }, { x: viewer.x, y: viewer.y - SPREAD }, { x: viewer.x, y: viewer.y + SPREAD }];
  const sets = useMemo(() => eyes.map((v) => castFrom(v)), [bunkers, library, viewer.x, viewer.y]); // eslint-disable-line react-hooks/exhaustive-deps
  function castFrom(viewer: { x: number; y: number }) {
  const quads: number[][] = [];
  for (const b of bunkers) {
    const t = typeById(library, b.typeId);
    if (!t || placedHeight(t, b.orientation) < SIGHT_MIN_HEIGHT) continue;
    const o = placedOutline(b, t);
    const n = o.length / 2;
    // Viewer standing inside a bunker's outline: skip it.
    let inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = o[i * 2], yi = o[i * 2 + 1], xj = o[j * 2], yj = o[j * 2 + 1];
      if (yi > viewer.y !== yj > viewer.y && viewer.x < ((xj - xi) * (viewer.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) continue;
    // Which way the outline winds, so each edge knows its outside.
    let wind = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) wind += o[j * 2] * o[i * 2 + 1] - o[i * 2] * o[j * 2 + 1];
    for (let i = 0; i < n; i++) {
      const ax = o[i * 2], ay = o[i * 2 + 1];
      const bx = o[((i + 1) % n) * 2], by = o[((i + 1) % n) * 2 + 1];
      // Edges facing the viewer cast shade that the back edges and the bunker itself already cover: skip them
      // (half the pieces, same picture; review R6, Dec 16).
      if (((bx - ax) * (viewer.y - ay) - (by - ay) * (viewer.x - ax)) * wind > 0) continue;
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
  // The five shade layers are painted once into a small picture (6 px per foot) and that picture is drawn on the
  // field, instead of filling hundreds of overlapping shadow pieces at full screen size on every redraw
  // (review R6, Dec 16: turning Sightlines on took 0.6 to 0.7 s on a 4x slower CPU).
  const pic = useMemo(() => {
    const W = FIELD_LENGTH + MARGIN * 2;
    const H = FIELD_WIDTH + MARGIN * 2;
    const c = document.createElement('canvas');
    c.width = Math.round(W * SHADE_PX);
    c.height = Math.round(H * SHADE_PX);
    const g = c.getContext('2d');
    if (!g) return c;
    g.setTransform(SHADE_PX, 0, 0, SHADE_PX, MARGIN * SHADE_PX, MARGIN * SHADE_PX);
    // Each layer's share, so where all five overlap the shade adds up to the same darkness as before.
    g.globalAlpha = 1 - Math.pow(1 - (light ? 0.34 : 0.5), 1 / sets.length);
    g.fillStyle = '#000000';
    for (const quads of sets) {
      g.beginPath();
      for (const q of quads) {
        g.moveTo(q[0], q[1]);
        for (let k = 2; k < 8; k += 2) g.lineTo(q[k], q[k + 1]);
        g.closePath();
      }
      g.fill();
    }
    return c;
  }, [sets, light]);
  return (
    <>
    {!light && <Rect x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} fill="#ffffff" opacity={0.12} listening={false} />}
    <KImage image={pic} x={-MARGIN} y={-MARGIN} width={FIELD_LENGTH + MARGIN * 2} height={FIELD_WIDTH + MARGIN * 2} listening={false} perfectDrawEnabled={false} />
    </>
  );
}, sameShadowProps);

// ---------------------------------------------------------------------------

// Memo'd on the theme: the grid never changes while you draw or drag.
const FieldLines = memo(function FieldLines({ turn }: { lookId: string; turn: boolean }) {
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
      <Line points={[mid, 0, mid, FIELD_WIDTH]} stroke="#ffffffd0" strokeWidth={0.45} dash={[0.01, 1.2]} lineCap="round" />
      {/* The long center line at 60 ft, the same as the 50 (Goldy, Dec 20). */}
      <Line points={[0, FIELD_WIDTH / 2, FIELD_LENGTH, FIELD_WIDTH / 2]} stroke="#ffffffd0" strokeWidth={0.45} dash={[0.01, 1.2]} lineCap="round" />
      {/* On end there's no room beside the field for the numbers. */}
      {!turn && <CenteredText text="75" x={mid} y={-4.8} size={2.8} color={look.label2d} bold />}
      <Rect x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} stroke={look.line2d} strokeWidth={0.5} />
      {!turn && labels}
    </Group>
  );
});

const StartBase = memo(function StartBase({ at, t }: { at: BoxSpot; t: BunkerType }) {
  // Guess from the rulebook: 2 x 1.2 m, long side along the back line.
  return (
    <Group x={at.x} y={at.y} rotation={90} listening={false}>
      <Rect x={-t.length / 2} y={-t.width / 2} width={t.length} height={t.width} fill="#f4f4f4" stroke="#222" strokeWidth={0.2} cornerRadius={0.3} />
      <Circle x={0} y={0} radius={0.7} fill="#f2552c" />
    </Group>
  );
});

const BunkerShape = memo(function BunkerShape({
  b,
  t,
  colorByType,
  turn,
  tappable = false,
  selected,
  onSelect: selectId,
  onHold,
}: {
  b: PlacedBunker;
  t: BunkerType;
  colorByType: boolean;
  /** Theme and bunker colors: only here so a theme change redraws the bunkers (layer toggles don't). */
  paint: string;
  turn: boolean;
  tappable?: boolean;
  selected?: boolean;
  onSelect: (id: string) => void;
  onHold?: (id: string) => void;
}) {
  const onSelect = () => selectId(b.id);
  const hold = useMemo(() => (onHold ? makeHold(() => onHold(b.id)) : undefined), [onHold, b.id]);
  useEffect(() => () => hold?.cancel(), [hold]);
  const holdProps = hold
    ? {
        onPointerDown: (e: Konva.KonvaEventObject<PointerEvent>) => hold.down(e.evt.clientX, e.evt.clientY),
        onPointerMove: (e: Konva.KonvaEventObject<PointerEvent>) => hold.move(e.evt.clientX, e.evt.clientY),
        onPointerUp: hold.cancel,
        onPointerLeave: hold.cancel,
        onPointerCancel: hold.cancel,
      }
    : {};
  const f = footprint(t, b.orientation);
  const toon = look.cartoon && !colorByType && t.shape !== 'startbase';
  const own = colorsOf(b);
  const fill = colorByType ? t.color : t.shape === 'startbase' ? '#f4f4f4' : toon ? look.family[familyIndex(t.shape)] : own.body;
  const cap = toon ? tint(fill, 0.45) : own.cap;
  const stroke = look.bunkerStroke2d;
  const strokeWidth = toon ? 0.42 : 0.22;
  // Cartoon themes: a little sticker shadow under each bunker.
  const shadow = toon ? { shadowColor: look.ink, shadowOffsetX: 0.35, shadowOffsetY: 0.45, shadowOpacity: 0.35, shadowBlur: 0 } : {};

  return (
    <Group
      id={'b-' + b.id}
      x={b.x}
      y={b.y}
      rotation={b.rot}
      scaleY={b.flip ? -1 : 1}
      listening={tappable || !!hold}
      onTap={tappable ? onSelect : undefined}
      onClick={tappable ? onSelect : undefined}
      {...holdProps}
    >
      <Group scaleX={DRAW_SCALE[t.id] ?? 1} scaleY={DRAW_SCALE[t.id] ?? 1}>
      {selected && <SelectGlow f={f} />}
      {f.kind === 'circle' ? (
        <Circle radius={f.r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} hitStrokeWidth={3} {...shadow} />
      ) : t.shape === 'triangle' && b.orientation === 'upright' ? (
        <SoftDorito pts={f.pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} shadow={shadow} />
      ) : (
        <Line points={f.pts} closed fill={fill} stroke={stroke} strokeWidth={strokeWidth} lineJoin="round" hitStrokeWidth={3} {...shadow} />
      )}
      {!colorByType && <TopCap t={t} b={b} cap={cap} />}
      {toon && <Shine f={f} />}
      <DirectionMark t={t} b={b} turn={turn} fill={fill} cap={colorByType ? undefined : cap} stroke={stroke} strokeWidth={strokeWidth} />
      {selected && <SelectEdge f={f} />}
      </Group>
      {/* Bigger invisible tap area so bunkers are easy to pick with a finger (about 1.5 ft past small ones). */}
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
function WedgeTilt({ t, b, turn, band, fill, stroke, strokeWidth, flatOnly, topFill, outline }: { outline?: number[]; topFill?: string; t: BunkerType; b: PlacedBunker; turn: boolean; band: { x0: number; x1: number; down: number; high: number; low: number }; fill: string; stroke: string; strokeWidth: number; flatOnly?: boolean }) {
  const box = wedgeBox(t, b.orientation);
  const f = outline ? { kind: 'poly' as const, pts: outline } : box;
  if (f.kind !== 'poly') return null;
  // Goldy's pick (M then R): a slight tilt, straight flat faces, the top a little lighter and the slope darker.
  const k = 0.13;
  // Screen direction up and a bit left, turned into the bunker's own frame.
  const a = ((-b.rot + (turn ? 90 : 0)) * Math.PI) / 180;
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
function WallTilt({ t, b, turn, fill, cap, stroke, strokeWidth }: { t: BunkerType; b: PlacedBunker; turn: boolean; fill: string; cap: string; stroke: string; strokeWidth: number }) {
  const base = WALL_BASE * t.height;
  const f = wedgeBox(t, b.orientation);
  let x0 = Infinity, x1 = -Infinity;
  if (f.kind === 'poly') for (let i = 0; i < f.pts.length; i += 2) { x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]); }
  const k = 0.13;
  const a = ((-b.rot + (turn ? 90 : 0)) * Math.PI) / 180;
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
      <WedgeTilt t={t} b={b} turn={turn} band={{ x0, x1, down: 1, high: base, low: base }} outline={body.pts} flatOnly fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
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
function DirectionMark({ t, b, turn, fill, cap, stroke, strokeWidth }: { t: BunkerType; b: PlacedBunker; turn: boolean; fill: string; cap?: string; stroke: string; strokeWidth: number }) {
  if (b.orientation === 'onEnd') return <Circle radius={1} fill="#ffffff66" listening={false} />;
  const band = slopeBand(t, b.orientation, b.over);
  if (band) return <WedgeTilt t={t} b={b} turn={turn} band={band} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
  if (t.shape === 'wall' && b.orientation === 'upright') return <WallTilt t={t} b={b} turn={turn} fill={fill} cap={cap ?? fill} stroke={stroke} strokeWidth={strokeWidth} />;
  if (tiltShape(t, b.orientation)) {
    // A plain block: the whole top is flat at its height.
    const f = footprint(t, b.orientation);
    let x0 = Infinity, x1 = -Infinity;
    if (f.kind === 'poly') for (let i = 0; i < f.pts.length; i += 2) { x0 = Math.min(x0, f.pts[i]); x1 = Math.max(x1, f.pts[i]); }
    const h = placedHeight(t, b.orientation);
    return <WedgeTilt t={t} b={b} turn={turn} band={{ x0, x1, down: 1, high: h, low: h }} flatOnly topFill={b.orientation === 'upright' && !t.plain ? cap : undefined} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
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

/** Soft blue glow around the edges of a selected bunker. */
const SELECT_BLUE = '#5cb8ff';
const DASH_TRACK = [1, 1];
const DASH_DRAW = [1.5, 1];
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

function ZoneShape({ zone, selected, editable, pinned, onSelect, onMove }: { zone: Zone; selected: boolean; editable: boolean; pinned?: boolean; onSelect: () => void; onMove: (pts: number[], final: boolean) => void }) {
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
      <Group draggable={editable && selected && !pinned} listening={editable} onDragMove={(e) => moved(e, false)} onDragEnd={(e) => moved(e, true)} onTap={onSelect} onClick={onSelect}>
        {/* Soft glowing blue border (Goldy). Brighter when selected. */}
        <Line points={zone.points} closed tension={0.45} stroke={SELECT_BLUE + (selected ? '30' : '1c')} strokeWidth={selected ? 4.2 : 3.4} lineJoin="round" listening={false} perfectDrawEnabled={false} />
        <Line name="zone" points={zone.points} closed tension={0.45} fill={zone.color + '30'} stroke={SELECT_BLUE + (selected ? '70' : '38')} strokeWidth={selected ? 2.6 : 2} lineJoin="round" perfectDrawEnabled={false} />
        <Line name="zone" points={zone.points} closed tension={0.45} stroke="#bfe9ff" strokeWidth={selected ? 0.4 : 0.25} lineJoin="round" />
      </Group>
      {/* Stretch handles: drag a dot to pull that part of the zone. */}
      {editable &&
        selected &&
        !pinned &&
        Array.from({ length: zone.points.length / 2 }, (_, i) => (
          <Circle
            key={i}
            x={zone.points[i * 2]}
            y={zone.points[i * 2 + 1]}
            radius={1.3}
            fill="#ffffff"
            stroke={zone.color}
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

/** A bunker's or zone's name: nudged and turned as set, one end's or both, flipped to face the ends if asked. */
function NameLabel({ item, x, y, size, side, flip, turn, zone, color = '#ffffff' }: { item: Named; x: number; y: number; size: number; side?: NameSide; flip?: boolean; turn: boolean; zone?: boolean; color?: string }) {
  const parts = labelParts(item, side, flip);
  if (!parts.length) return null;
  const at = item.nameAt;
  return (
    <Upright turn={turn} x={x} y={y}>
    <Group x={at?.dx ?? 0} y={at?.dy ?? 0} rotation={at?.rot ?? 0}>
      {parts.map((p, i) => {
        const lines = p.text.split('\n').length;
        return (
          // Flip already turns each end's name to that end, so on end the field's own turn is all they need.
          <Group key={i} x={turn ? 0 : p.dx} y={turn ? -p.dx : 0} rotation={turn && flip ? p.rot - 90 : p.rot}>
            {zone ? (
              <CenteredText text={p.text} y={(-size / 2) * lines} size={size} color="#ffffffcc" bold shadow />
            ) : (
              <CenteredText text={p.text} y={(-size / 2) * lines} size={size} color={color} bold outline />
            )}
          </Group>
        );
      })}
    </Group>
    </Upright>
  );
}

/** Words that read upright on the glass, hung from a spot on the field: on end they turn back around it. `room` keeps them that far (ft) inside the sides. */
function Upright({ turn, x, y, room, children }: { turn: boolean; x: number; y: number; room?: number; children: ReactNode }) {
  const hold = (v: number, size: number) => (room ? Math.min(size - room, Math.max(room, v)) : v);
  return <Group x={turn ? x : hold(x, FIELD_LENGTH)} y={turn ? hold(y, FIELD_WIDTH) : y} rotation={turn ? 90 : 0} listening={false}>{children}</Group>;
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
      fontFamily={uiFont()}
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

export function centroid(pts: number[]): [number, number] {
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


/** A lane seen from above with its spread: the white line split where it drops under 100 fps, and the red edges. */
function laneShape2d(p: number[], side: number[], slowAt: number | null) {
  const dx = p[2] - p[0], dy = p[3] - p[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const n = side.length - 1;
  const left: number[] = [], right: number[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, x = p[0] + dx * f, y = p[1] + dy * f;
    left.push(x - nx * side[i], y - ny * side[i]);
    right.push(x + nx * side[i], y + ny * side[i]);
  }
  const skin = left.slice();
  for (let i = right.length - 2; i >= 0; i -= 2) skin.push(right[i], right[i + 1]);
  const cut = slowAt ?? 1;
  const mid = [p[0] + dx * cut, p[1] + dy * cut];
  return { left, right, skin, fast: [p[0], p[1], mid[0], mid[1]], slow: slowAt === null ? [] : [mid[0], mid[1], p[2], p[3]] };
}

/** The break/bounce heat map: one picture, drawn once per set of shooters (src/lib/laneLook.ts). */
function HeatImage({ marks, bounce, paint, groupProps }: { marks: Mark[]; bounce: number; paint: number; groupProps: Record<string, unknown> }) {
  const c = heatMap(shooters(marks), bounce, paint);
  if (!c) return null;
  return (
    <Group {...groupProps} listening={false}>
      <KImage image={c} x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} listening={false} perfectDrawEnabled={false} />
    </Group>
  );
}

/** One field walk mark: lanes and bounce shots are arrows, breakouts are smooth paths. */
// Memo'd: drawing a new mark or dragging one point doesn't redraw all the others.
const MarkShape = memo(function MarkShape({ m, cones, bounce, wind, paint, gun, turn, selected, editable, pinned, onSelect: selectId, onMove: moveId }: { m: Mark; cones: boolean; bounce: number; wind: MatchWind | null; paint: number; gun: number; turn: boolean; selected: boolean; editable: boolean; pinned?: boolean; onSelect: (id: string) => void; onMove: (id: string, pts: number[], final: boolean) => void }) {
  const onSelect = () => selectId(m.id);
  const onMove = (pts: number[], final: boolean) => moveId(m.id, pts, final);
  const info = layerInfo(m.layer);
  // Bounce shots are nearly as wide as lanes, so the balls show inside them.
  const w = m.layer === 'bounce' ? (selected ? 1.2 : 0.95) : selected ? 0.75 : 0.5;
  const head = m.layer === 'bounce' ? 2.8 : 2.2;
  const common = {
    stroke: info.color,
    fill: info.color,
    strokeWidth: w,
    pointerLength: head,
    pointerWidth: head,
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
  // Real shot data (src/physics/lanes.ts): speed at the end, the 0 to 2 mph spread, and where it drops under 100 fps.
  const flight = m.layer === 'lane' && n === 4 ? (() => { const h = markHeights(m, gun); return laneFlight(Math.hypot(p[2] - p[0], p[3] - p[1]), h[0], h[1], paint, m.lob); })() : null;
  const slow = flight ? slowAt(flight, bounce) : null;
  const lane2d = flight ? laneShape2d(p, flight.spread.side, slow) : null;
  // Match weather on: where the paint really goes in that wind, from the same aim (blue, Weather card's wind color).
  const windy = flight && wind ? (() => {
    const h = markHeights(m, gun);
    const path = windLane(Math.hypot(p[2] - p[0], p[3] - p[1]), h[0], h[1], laneAz(p[0], p[1], p[2], p[3]), wind, paint, m.lob);
    if (!path) return null;
    const dx = p[2] - p[0], dy = p[3] - p[1], len = Math.hypot(dx, dy) || 1;
    const rx = -dy / len, ry = dx / len; // shooter's right on the 2D field
    const pts: number[] = [];
    for (const q of path) pts.push(p[0] + dx * q.f + rx * q.side, p[1] + dy * q.f + ry * q.side);
    const end = path[path.length - 1].side;
    return { pts, end, x: pts[pts.length - 2], y: pts[pts.length - 1] };
  })() : null;
  if (m.layer === 'lane' && n === 4 && !cones) {
    const dx = p[2] - p[0], dy = p[3] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    const bow = Math.min(4, len * 0.08);
    // Bow away from the field's middle line, like seeing the arc from the side: up for lanes in the top half,
    // down for lanes in the bottom half, so the two halves mirror (Goldy).
    let nx = -dy / len, ny = dx / len;
    const bottom = (p[1] + p[3]) / 2 > FIELD_WIDTH / 2;
    if (bottom ? ny < 0 : ny > 0) (nx = -nx), (ny = -ny);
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
      {cones && lane2d ? (
        <>
          <Line points={lane2d.skin} closed fill={CONE_EDGE + '22'} listening={false} perfectDrawEnabled={false} />
          <Line points={lane2d.left} stroke={CONE_EDGE} strokeWidth={0.3} listening={false} perfectDrawEnabled={false} />
          <Line points={lane2d.right} stroke={CONE_EDGE} strokeWidth={0.3} listening={false} perfectDrawEnabled={false} />
          {under(lane2d.fast, 0.45)}
          {lane2d.slow.length ? (
            <>
              <Line {...common} points={lane2d.fast} stroke={CONE_MID} strokeWidth={0.45} />
              <Arrow {...common} points={lane2d.slow} stroke={CONE_MID} fill={CONE_MID} strokeWidth={0.45} dash={[0.01, 0.9]} dashEnabled />
            </>
          ) : (
            <Arrow {...common} points={lane2d.fast} stroke={CONE_MID} fill={CONE_MID} strokeWidth={0.45} />
          )}
          
        </>
      ) : lob ? (
        <>
          <Line points={p} stroke={info.color + '8c'} strokeWidth={0.25} dash={DASH_TRACK} listening={false} perfectDrawEnabled={false} />
          {(() => {
            // Under 100 fps the lane goes dotted: it might bounce there (Goldy).
            const cut = slow === null ? lob.length : Math.max(4, (Math.round(slow * (lob.length / 2 - 1)) + 1) * 2);
            const fast = lob.slice(0, cut), dotted = lob.slice(Math.max(0, cut - 2));
            const sw = selected ? 1.4 : 1.1;
            const balls = <Balls points={lob} color={info.color} width={sw} head={3} paint={paint} slow={slow ?? 1} />;
            return dotted.length > 2 && cut < lob.length ? (
              <>
                {under(fast, sw)}
                <Line {...common} points={fast} strokeWidth={sw} />
                <Arrow {...common} points={dotted} strokeWidth={sw * 0.8} dash={[0.01, sw * 1.6]} dashEnabled pointerLength={3} pointerWidth={3.2} />
                {balls}
              </>
            ) : (
              <>
                {under(lob, sw)}
                <Arrow {...common} points={lob} strokeWidth={sw} pointerLength={3} pointerWidth={3.2} />
                {balls}
              </>
            );
          })()}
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
          {m.layer === 'bounce' && <Balls points={p} color={info.color} width={w} head={head} paint={paint} />}
        </>
      )}
      <Circle x={p[0]} y={p[1]} radius={0.9} fill={info.color} stroke="#00000080" strokeWidth={0.15} listening={false} />
      {m.layer === 'bounce' && n > 4 && <Circle x={p[2]} y={p[3]} radius={0.7} fill="#ffffff" stroke={info.color} strokeWidth={0.3} listening={false} />}
      {m.name && <Upright turn={turn} x={p[0]} y={p[1]}><CenteredText text={m.name} y={-3.4} size={2.2} color={info.color} bold shadow /></Upright>}
      {windy && (
        <>
          <Line points={windy.pts} stroke="#00000055" strokeWidth={0.75} lineCap="round" lineJoin="round" listening={false} perfectDrawEnabled={false} />
          <Line points={windy.pts} stroke={WIND_COLOR} strokeWidth={0.5} lineCap="round" lineJoin="round" listening={false} perfectDrawEnabled={false} />
          <Circle x={windy.x} y={windy.y} radius={0.9} fill={WIND_COLOR} stroke="#ffffff" strokeWidth={0.2} listening={false} />
          <Upright turn={turn} x={windy.x} y={windy.y} room={9}><CenteredText text={windNote(windy.end)} y={-3} size={1.8} color={WIND_COLOR} bold outline /></Upright>
        </>
      )}
      {flight && slow !== null && <Upright turn={turn} x={p[2]} y={p[3]} room={11}><CenteredText text={slowText(flight.fps)} y={2} size={1.8} color={SLOW_NOTE} bold outline /></Upright>}
      {/* Selected: drag any point to move it (not while it's Set, locked in place). */}
      {editable &&
        selected &&
        !m.locked &&
        !pinned &&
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

