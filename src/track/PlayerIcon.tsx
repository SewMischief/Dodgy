import { Circle, Group, Line, Rect, Text } from 'react-konva';
import { Label } from './FieldView';
import { textOn } from './colors';
import { ARROW, ARROW_40, CHEVRONS, FILL_EDGE, OUTLINE, POINT, R, type IconPlan } from './iconShape';

const INK = '#111';
/** Soft drop shadow under the outline, as in the approved pictures. */
const SHADOW = { shadowColor: '#000', shadowBlur: 5, shadowOffsetX: 1.5, shadowOffsetY: 3, shadowOpacity: 0.3 };
const FONT = '-apple-system, system-ui, Helvetica, Arial, sans-serif';

let measureCtx: CanvasRenderingContext2D | null | undefined;
/** Width of bold text at a 100px font, so the name pill fits its name. */
function textWidth(s: string): number {
  if (measureCtx === undefined) measureCtx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!measureCtx) return s.length * 60;
  measureCtx.font = `bold 100px ${FONT}`;
  return measureCtx.measureText(s).width;
}

/**
 * The 2D player icon (Goldy, Dec 12 2026): a team-colored circle with the jersey number, a point with
 * a black arrow for a known direction, two points for a split, chevrons when shooting, and the name in
 * a dark pill underneath. Drawn at radius `r` field feet.
 */
export default function PlayerIcon({ r, plan, fill, ink = INK, number, name }: { r: number; plan: IconPlan; fill: string; ink?: string; number: string; name?: string }) {
  const k = r / R;
  const fs = r * 0.63;
  const pillW = name ? (textWidth(name) * fs) / 100 + r * 0.67 : 0;
  return (
    <>
      <Group scaleX={k} scaleY={k} listening={false}>
        {plan.weak && (
          <Group opacity={plan.weak.opacity} rotation={plan.weak.deg}>
            <Line points={POINT} closed fill={fill} stroke={INK} strokeWidth={2.4} lineJoin="round" />
            {plan.weak.arrow && <Line points={ARROW_40} closed stroke={ink} strokeWidth={1.3} />}
          </Group>
        )}
        {/* One outline around the circle and its points: black strokes first, then the fills on top. */}
        <Group>
          <Circle radius={R} fill={fill} stroke={INK} strokeWidth={OUTLINE} {...SHADOW} />
          {plan.solid.map((deg) => (
            <Line key={'s' + deg} points={POINT} closed rotation={deg} fill={fill} stroke={INK} strokeWidth={OUTLINE} lineJoin="round" {...SHADOW} />
          ))}
        </Group>
        <Circle radius={R} fill={fill} stroke={fill} strokeWidth={FILL_EDGE} />
        {plan.solid.map((deg) => (
          <Line key={'f' + deg} points={POINT} closed rotation={deg} fill={fill} stroke={fill} strokeWidth={FILL_EDGE} lineJoin="round" />
        ))}
        {plan.solid.map((deg) => (
          <Line key={'a' + deg} points={ARROW} closed rotation={deg} fill={ink} stroke={ink} strokeWidth={0.6} lineJoin="round" />
        ))}
        {plan.shooting &&
          plan.solid.map((deg) => CHEVRONS.map((c, i) => <Line key={'c' + deg + i} points={c} closed rotation={deg} fill={ink} />))}
      </Group>
      <Label text={number} size={r * 0.9} color={fill.startsWith('#') && fill.length === 7 ? textOn(fill) : '#05121c'} bold w={r * 4} />
      {name && (
        <Group y={r * 1.67} listening={false}>
          <Rect x={-pillW / 2} y={-r * 0.47} width={pillW} height={r * 0.93} cornerRadius={r * 0.47} fill={INK} opacity={0.78} />
          <Text x={-pillW / 2} y={-fs / 2} width={pillW} align="center" text={name} fontSize={fs} fontStyle="bold" fontFamily={FONT} fill="#fff" />
        </Group>
      )}
    </>
  );
}
