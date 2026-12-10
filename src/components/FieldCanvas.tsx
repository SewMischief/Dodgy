import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { familyIndex, look, tint } from '../lib/look';
import Konva from 'konva';
import { Arrow, Circle, Ellipse, Group, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import type { BunkerType, Layout, Mark, MarkLayer, PlacedBunker, Settings, Zone } from '../lib/types';
import { LAYERS, layerInfo, layerShown, marksOf } from '../lib/marks';
import { FIELD_LENGTH, FIELD_WIDTH, GRID } from '../lib/types';
import { palette, footprint, footprintRadius, sideProfile, typeById } from '../lib/library';
import { clampToField, magnetRot, magnetSnap, normRot } from '../lib/edit';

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
  onDoubleTapEmpty: (x: number, y: number) => void;
}

const MARGIN = 7; // feet of space around the field
const ROT_SNAPS = Array.from({ length: 24 }, (_, i) => i * 15);

const FieldCanvas = forwardRef<FieldApi, Props>(function FieldCanvas(props, ref) {
  const { layout, library, settings, selected, mode } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [drawing, setDrawing] = useState<number[] | null>(null);
  const gesture = useRef<null | { kind: 'pinch' | 'twist'; startDist: number; startAngle: number; startZoom: number; startPan: { x: number; y: number }; startMid: { x: number; y: number }; startRot: number; id?: string }>(null);
  const lastRot = useRef<number | null>(null);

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
    const node = selected?.kind === 'bunker' && mode === 'edit' ? stage.findOne('#b-' + selected.id) : null;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selected, mode, layout.bunkers]);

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
      if (stage.isDragging()) stage.stopDrag();
      const sel = selected?.kind === 'bunker' && mode === 'edit' ? layout.bunkers.find((b) => b.id === selected.id) : undefined;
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
    if (g.kind === 'twist' && g.id) {
      let rot = g.startRot + (info.angle - g.startAngle);
      if (settings.snap) rot = magnetRot(rot);
      rot = normRot(rot);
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
      setView({ zoom, panX: ox1 - (size.w - FIELD_LENGTH * s1) / 2, panY: oy1 - (size.h - FIELD_WIDTH * s1) / 2 });
    }
  };

  const onTouchEnd = (e: KonvaEventObject<TouchEvent>) => {
    if (e.evt.touches.length < 2 && gesture.current) {
      const g = gesture.current;
      gesture.current = null;
      if (g.kind === 'twist' && g.id && lastRot.current !== null) props.onBunkerChange(g.id, { rot: lastRot.current }, true);
      lastRot.current = null;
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
    if (pts.length >= 10) props.onZoneDrawn(simplify(pts));
  };

  const onStageDragEnd = (e: KonvaEventObject<DragEvent>) => {
    if (e.target !== stageRef.current) return;
    const st = stageRef.current!;
    // The stage itself was dragged: turn that into a pan and put the stage back.
    setView((v) => ({ ...v, panX: v.panX + st.x(), panY: v.panY + st.y() }));
    st.position({ x: 0, y: 0 });
  };

  const fieldGroupProps = { x: originX, y: originY, scaleX: scale, scaleY: scale };
  const twinOfSelected = selected?.kind === 'bunker' ? layout.bunkers.find((b) => b.id === selected.id)?.twinId : undefined;

  return (
    <div ref={wrapRef} className="field-wrap">
      <Stage
        ref={stageRef}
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
        <Layer>
          <Group {...fieldGroupProps}>
            <Rect name="bg" x={-MARGIN} y={-MARGIN} width={FIELD_LENGTH + MARGIN * 2} height={FIELD_WIDTH + MARGIN * 2} fill={look.around2d} />
            <Rect name="bg" x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} fill={look.field2d} />
            <FieldLines />
            {(['left', 'right'] as const).map((side) => (
              <StartBase key={side} side={side} t={typeById(library, 'startbase')!} />
            ))}
          </Group>
        </Layer>
        <Layer>
          <Group {...fieldGroupProps}>
            {layout.zones.map((z) => (
              <ZoneShape
                key={z.id}
                zone={z}
                selected={selected?.kind === 'zone' && selected.id === z.id}
                editable={mode === 'edit'}
                onSelect={() => props.onSelect({ kind: 'zone', id: z.id })}
                onMove={(pts, final) => props.onZoneMove(z.id, pts, final)}
              />
            ))}
            {drawing && drawing.length >= 4 && (
              <Line
                points={drawing}
                stroke={mode === 'mark' && props.markLayer ? layerInfo(props.markLayer).color : '#ffffff'}
                strokeWidth={0.5}
                dash={[1.5, 1]}
                lineCap="round"
                lineJoin="round"
                tension={0.3}
                listening={false}
              />
            )}
          </Group>
        </Layer>
        <Layer>
          <Group {...fieldGroupProps}>
            {layout.bunkers.map((b) => {
              const t = typeById(library, b.typeId);
              if (!t) return null;
              return (
                <BunkerShape
                  key={b.id}
                  b={b}
                  t={t}
                  settings={settings}
                  editable={mode === 'edit'}
                  isTwin={b.id === twinOfSelected && settings.mirror}
                  onSelect={() => props.onSelect({ kind: 'bunker', id: b.id })}
                  onChange={(patch, final) => props.onBunkerChange(b.id, patch, final)}
                />
              );
            })}
          </Group>
          <Transformer
            ref={trRef}
            resizeEnabled={false}
            rotateEnabled
            enabledAnchors={[]}
            rotationSnaps={settings.snap ? ROT_SNAPS : []}
            rotationSnapTolerance={4}
            anchorSize={36}
            anchorCornerRadius={18}
            anchorStroke="#ffffff"
            anchorFill="#f2552c"
            borderStroke="#ffffff"
            borderDash={[4, 3]}
            rotateAnchorOffset={34}
            padding={6}
            flipEnabled={false}
            onTransform={() => {
              const n = trRef.current?.nodes()[0];
              if (n && selected) props.onBunkerChange(selected.id, { rot: normRot(n.rotation()) }, false);
            }}
            onTransformEnd={() => {
              const n = trRef.current?.nodes()[0];
              if (n && selected) props.onBunkerChange(selected.id, { rot: normRot(n.rotation()) }, true);
            }}
          />
        </Layer>
        <Layer>
          <Group {...fieldGroupProps}>
            {marksOf(layout)
              .filter((m) => layerShown(settings, m.layer))
              .map((m) => (
                <MarkShape
                  key={m.id}
                  m={m}
                  selected={selected?.kind === 'mark' && selected.id === m.id}
                  editable={mode === 'edit'}
                  onSelect={() => props.onSelect({ kind: 'mark', id: m.id })}
                />
              ))}
          </Group>
        </Layer>
        <Layer listening={false}>
          <Group {...fieldGroupProps}>
            {layout.bunkers.map((b) => {
              const t = typeById(library, b.typeId);
              if (!t) return null;
              const r = footprintRadius(t, b.orientation);
              const label = b.name?.trim();
              return (
                <Group key={b.id} x={b.x} y={b.y}>
                  {settings.showCodes && <CenteredText text={t.code} y={-0.9} size={1.8} color="#ffffffd0" />}
                  {label && <CenteredText text={label} y={r + 0.6} size={2.4} color="#ffffff" bold shadow />}
                </Group>
              );
            })}
            {layout.zones.map((z) => {
              const [cx, cy] = centroid(z.points);
              return <CenteredText key={z.id} text={z.name} x={cx} y={cy - 1.5} size={3} color="#ffffffcc" bold shadow />;
            })}
          </Group>
        </Layer>
      </Stage>
      {view.zoom !== 1 && (
        <button className="btn fit-btn" onClick={() => setView({ zoom: 1, panX: 0, panY: 0 })}>Fit field</button>
      )}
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

// ---------------------------------------------------------------------------

function FieldLines() {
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
}

function StartBase({ side, t }: { side: 'left' | 'right'; t: BunkerType }) {
  // Guess from the rulebook: 2 x 1.2 m, centered on the back line, long side along it, sitting just inside.
  const x = side === 'left' ? t.width / 2 : FIELD_LENGTH - t.width / 2;
  return (
    <Group x={x} y={FIELD_WIDTH / 2} rotation={90} listening={false}>
      <Rect x={-t.length / 2} y={-t.width / 2} width={t.length} height={t.width} fill="#f4f4f4" stroke="#222" strokeWidth={0.2} cornerRadius={0.3} />
      <Circle x={0} y={0} radius={0.7} fill="#f2552c" />
    </Group>
  );
}

function BunkerShape({
  b,
  t,
  settings,
  editable,
  isTwin,
  onSelect,
  onChange,
}: {
  b: PlacedBunker;
  t: BunkerType;
  settings: Settings;
  editable: boolean;
  isTwin: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<PlacedBunker>, final: boolean) => void;
}) {
  const f = footprint(t, b.orientation);
  const toon = look.cartoon && !settings.colorByType && t.shape !== 'startbase';
  const fill = settings.colorByType ? t.color : t.shape === 'startbase' ? '#f4f4f4' : toon ? look.family[familyIndex(t.shape)] : palette.body;
  const cap = toon ? tint(fill, 0.45) : palette.cap;
  const stroke = isTwin ? '#ffd24a' : look.bunkerStroke2d;
  const strokeWidth = isTwin ? 0.45 : toon ? 0.42 : 0.22;
  // Cartoon themes: a little sticker shadow under each bunker.
  const shadow = toon ? { shadowColor: look.ink, shadowOffsetX: 0.35, shadowOffsetY: 0.45, shadowOpacity: 0.35, shadowBlur: 0 } : {};
  const dash = b.orientation === 'lying' ? [0.8, 0.5] : undefined;

  const handleDrag = (e: KonvaEventObject<DragEvent>, final: boolean) => {
    const n = e.target;
    let x = n.x();
    let y = n.y();
    if (settings.snap) [x, y] = magnetSnap(x, y, t, b.orientation, b.rot, b.flip, settings.snapStep);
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
      listening={editable}
      onDragStart={onSelect}
      onDragMove={(e) => handleDrag(e, false)}
      onDragEnd={(e) => handleDrag(e, true)}
      onTap={onSelect}
      onClick={onSelect}
    >
      {f.kind === 'circle' ? (
        <Circle radius={f.r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} hitStrokeWidth={2} {...shadow} />
      ) : (
        <Line points={f.pts} closed fill={fill} stroke={stroke} strokeWidth={strokeWidth} dash={dash} lineJoin="round" hitStrokeWidth={2} {...shadow} />
      )}
      {!settings.colorByType && <TopCap t={t} b={b} cap={cap} />}
      {toon && <Shine f={f} />}
      <DirectionMark t={t} b={b} />
      {/* Bigger invisible hit area so small bunkers are easy to grab with a finger. */}
      <Circle radius={Math.max(2.5, footprintRadius(t, b.orientation))} fill="transparent" />
    </Group>
  );
}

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
  if (t.shape === 'triangle') {
    // Dorito: edges running up to the peak.
    const p = f.kind === 'poly' ? f.pts : [];
    return <Line points={[p[0], p[1], 0, 0, p[2], p[3], 0, 0, p[4], p[5]]} stroke="#00000055" strokeWidth={0.18} listening={false} />;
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

/** Shows which end is tall on wedges and the giant wedge, and marks a giant brick on end. */
function DirectionMark({ t, b }: { t: BunkerType; b: PlacedBunker }) {
  if (b.orientation === 'onEnd') return <Circle radius={1} fill="#ffffff66" listening={false} />;
  if (b.orientation === 'lying') return null;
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

function ZoneShape({ zone, selected, editable, onSelect, onMove }: { zone: Zone; selected: boolean; editable: boolean; onSelect: () => void; onMove: (pts: number[], final: boolean) => void }) {
  const moved = (e: KonvaEventObject<DragEvent>, final: boolean) => {
    const n = e.target;
    const dx = n.x();
    const dy = n.y();
    const pts = zone.points.map((v, i) => v + (i % 2 === 0 ? dx : dy));
    n.position({ x: 0, y: 0 });
    onMove(pts, final);
  };
  return (
    <Group draggable={editable && selected} listening={editable} onDragMove={(e) => moved(e, false)} onDragEnd={(e) => moved(e, true)} onTap={onSelect} onClick={onSelect}>
      {/* Soft border: a wide faint stroke under a thinner dashed one. */}
      <Line name="zone" points={zone.points} closed tension={0.45} fill={zone.color + '30'} stroke={zone.color + '40'} strokeWidth={3} lineJoin="round" />
      <Line name="zone" points={zone.points} closed tension={0.45} stroke={selected ? '#ffffff' : zone.color + 'b0'} strokeWidth={selected ? 0.5 : 0.35} dash={[1.6, 1.2]} lineJoin="round" />
    </Group>
  );
}

function CenteredText({ text, x = 0, y = 0, size, color, bold, shadow }: { text: string; x?: number; y?: number; size: number; color: string; bold?: boolean; shadow?: boolean }) {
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
      shadowColor={shadow ? '#000' : undefined}
      shadowBlur={shadow ? 0.6 : 0}
      shadowOpacity={shadow ? 0.8 : 0}
      listening={false}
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
function simplify(pts: number[]): number[] {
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
function MarkShape({ m, selected, editable, onSelect }: { m: Mark; selected: boolean; editable: boolean; onSelect: () => void }) {
  const info = layerInfo(m.layer);
  const w = selected ? 0.75 : 0.5;
  const common = {
    points: m.points,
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
    shadowColor: '#000',
    shadowBlur: selected ? 6 : 2,
    shadowOpacity: 0.6,
  };
  const n = m.points.length;
  return (
    <Group>
      {m.layer === 'breakout' ? <Arrow {...common} tension={0.4} /> : <Arrow {...common} dash={m.layer === 'lane' ? [2, 1] : undefined} />}
      <Circle x={m.points[0]} y={m.points[1]} radius={0.9} fill={info.color} stroke="#00000080" strokeWidth={0.15} listening={false} />
      {m.layer === 'bounce' && n > 4 && <Circle x={m.points[2]} y={m.points[3]} radius={0.7} fill="#ffffff" stroke={info.color} strokeWidth={0.3} listening={false} />}
      {m.name && <CenteredText text={m.name} x={m.points[0]} y={m.points[1] - 3.4} size={2.2} color={info.color} bold shadow />}
    </Group>
  );
}

