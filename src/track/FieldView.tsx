import { uiFont } from '../lib/font';
import { forwardRef, memo, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { look } from '../lib/look';
import Konva from 'konva';
import { Circle, Group, Layer, Line, Rect, Stage, Text } from 'react-konva';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH, GRID } from '../lib/types';
import { colorsOf, footprint, palette, typeById } from '../lib/library';

// A still picture of the field and its bunkers, with whatever the tracking screen draws on top.
// Touches are handled by the parent on the wrapping div, not by Konva, so gestures stay in our hands.

export const MARGIN = 5;

export interface Fit {
  w: number;
  h: number;
  scale: number;
  ox: number;
  oy: number;
  /** The field stands on end, our side at the bottom (upright phones). */
  turn?: boolean;
}

export function useFit(turnUpright = false): [(el: HTMLDivElement | null) => void, Fit, React.RefObject<HTMLDivElement | null>] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  // A callback ref, so measuring starts whenever the element actually appears (screens load first).
  const setRef = useCallback((node: HTMLDivElement | null) => {
    ref.current = node;
    setEl(node);
  }, []);
  useLayoutEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [el]);
  if (turnUpright && size.h > size.w) {
    const scale = Math.max(0.1, Math.min(size.w / (FIELD_WIDTH + 4), size.h / (FIELD_LENGTH + 4)));
    return [setRef, { w: size.w, h: size.h, scale, ox: (size.w - FIELD_WIDTH * scale) / 2, oy: (size.h + FIELD_LENGTH * scale) / 2, turn: true }, ref];
  }
  const scale = Math.max(0.1, Math.min(size.w / (FIELD_LENGTH + MARGIN * 2), size.h / (FIELD_WIDTH + MARGIN * 2)));
  return [setRef, { w: size.w, h: size.h, scale, ox: (size.w - FIELD_LENGTH * scale) / 2, oy: (size.h - FIELD_WIDTH * scale) / 2 }, ref];
}

interface Props {
  fit: Fit;
  layout?: Layout | null;
  library: BunkerType[];
  dim?: boolean;
  children?: ReactNode;
  /** Drawn under the bunkers (heat maps). */
  under?: ReactNode;
}

const FieldView = forwardRef<Konva.Stage, Props>(function FieldView({ fit, layout, library, dim, children, under }, ref) {
  const g = { x: fit.ox, y: fit.oy, scaleX: fit.scale, scaleY: fit.scale, rotation: fit.turn ? -90 : 0 };
  // The field and bunkers are memo'd: moving players redraws only the top layer, not the whole field.
  return (
    <Stage ref={ref} width={fit.w} height={fit.h} listening={false}>
      <Layer listening={false}>
        <FieldBase w={fit.w} h={fit.h} ox={fit.ox} oy={fit.oy} scale={fit.scale} turn={fit.turn} lookId={look.id} />
      </Layer>
      {under && (
        <Layer listening={false}>
          <Group {...g}>{under}</Group>
        </Layer>
      )}
      <Layer listening={false} opacity={dim ? 0.55 : 1}>
        <FieldBunkers ox={fit.ox} oy={fit.oy} scale={fit.scale} turn={fit.turn} layout={layout} library={library} paint={look.id + palette.body + palette.cap + palette.mirror} />
      </Layer>
      <Layer listening={false}>
        <Group {...g}>{children}</Group>
      </Layer>
    </Stage>
  );
});

const ZONE_DASH = [1.6, 1.2];

const FieldBase = memo(function FieldBase({ w, h, ox, oy, scale, turn }: { w: number; h: number; ox: number; oy: number; scale: number; turn?: boolean; lookId: string }) {
  return (
    <>
      <Rect x={0} y={0} width={w} height={h} fill={look.around2d} />
      <Group x={ox} y={oy} scaleX={scale} scaleY={scale} rotation={turn ? -90 : 0}>
        <Rect x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} fill={look.field2d} />
        <Grid />
      </Group>
    </>
  );
});

const FieldBunkers = memo(function FieldBunkers({ ox, oy, scale, turn, layout, library }: { ox: number; oy: number; scale: number; turn?: boolean; layout?: Layout | null; library: BunkerType[]; paint: string }) {
  return (
    <Group x={ox} y={oy} scaleX={scale} scaleY={scale} rotation={turn ? -90 : 0}>
      <StartBases library={library} />
      {layout?.zones.map((z) => (
        <Line key={z.id} points={z.points} closed tension={0.45} fill={z.color + '22'} stroke={z.color + '70'} strokeWidth={0.3} dash={ZONE_DASH} />
      ))}
      {layout?.bunkers.map((b) => {
        const t = typeById(library, b.typeId);
        if (!t || t.shape === 'startbase') return null;
        const f = footprint(t, b.orientation);
        return (
          <Group key={b.id} x={b.x} y={b.y} rotation={b.rot} scaleY={b.flip ? -1 : 1}>
            {f.kind === 'circle' ? (
              <Circle radius={f.r} fill={colorsOf(b).body} stroke={look.bunkerStroke2d} strokeWidth={0.2} />
            ) : (
              <Line points={f.pts} closed fill={colorsOf(b).body} stroke={look.bunkerStroke2d} strokeWidth={0.2} lineJoin="round" />
            )}
          </Group>
        );
      })}
    </Group>
  );
});

export default FieldView;

function Grid() {
  const lines = [];
  for (let x = GRID; x < FIELD_LENGTH; x += GRID) lines.push(<Line key={'x' + x} points={[x, 0, x, FIELD_WIDTH]} stroke={look.grid2d} strokeWidth={0.18} />);
  for (let y = GRID; y < FIELD_WIDTH; y += GRID) lines.push(<Line key={'y' + y} points={[0, y, FIELD_LENGTH, y]} stroke={look.grid2d} strokeWidth={0.18} />);
  return (
    <Group>
      {lines}
      <Line points={[FIELD_LENGTH / 2, 0, FIELD_LENGTH / 2, FIELD_WIDTH]} stroke="#ffffffb0" strokeWidth={0.4} dash={[0.01, 1.2]} lineCap="round" />
      <Line points={[0, FIELD_WIDTH / 2, FIELD_LENGTH, FIELD_WIDTH / 2]} stroke="#ffffffb0" strokeWidth={0.4} dash={[0.01, 1.2]} lineCap="round" />
      <Rect x={0} y={0} width={FIELD_LENGTH} height={FIELD_WIDTH} stroke="#ffffff" strokeWidth={0.5} />
    </Group>
  );
}

function StartBases({ library }: { library: BunkerType[] }) {
  const t = typeById(library, 'startbase');
  const len = t?.length ?? 6.6;
  const wid = t?.width ?? 3.9;
  return (
    <>
      {[wid / 2, FIELD_LENGTH - wid / 2].map((x) => (
        <Group key={x} x={x} y={FIELD_WIDTH / 2} rotation={90}>
          <Rect x={-len / 2} y={-wid / 2} width={len} height={wid} fill="#f4f4f4" stroke="#222" strokeWidth={0.2} cornerRadius={0.3} />
        </Group>
      ))}
    </>
  );
}

export function Label({ text, x = 0, y = 0, size, color, bold, w = 30 }: { text: string; x?: number; y?: number; size: number; color: string; bold?: boolean; w?: number }) {
  return (
    <Text
      x={x - w / 2}
      y={y - size / 2}
      width={w}
      align="center"
      text={text}
      fontSize={size}
      fontStyle={bold ? 'bold' : 'normal'}
      fontFamily={uiFont()}
      fill={color}
      listening={false}
    />
  );
}
