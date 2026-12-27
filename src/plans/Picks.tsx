import { useMemo } from 'react';
import FieldThumb, { MARK } from '../sandbox/FieldThumb';
import { DEFAULT_LIBRARY, typeById } from '../lib/library';
import type { Layout } from '../lib/types';
import { idsIn, PART_NAME, PARTS, picksIn, type Content, type Part, type Pick, type Skip } from './parts';

const COLOR: Partial<Record<Part, string>> = { breakouts: MARK.breakout, lanes: MARK.lane, bounces: MARK.bounce };

/**
 * What goes with a plan: every line on the field with its number, to tap on or off there or in the list, one by one or a
 * whole part at once.
 */
export default function Picks({ content, out, onOut }: { content: Content; out: Skip[]; onOut: (out: Skip[]) => void }) {
  const picks = useMemo(() => picksIn(content, (t) => typeById(DEFAULT_LIBRARY, t)?.name), [content]);
  const drawn = picks.filter((p) => p.lines.length);
  const spots = useMemo(() => badgeSpots(drawn), [picks]);
  const isOff = (p: Pick) => out.includes(p.part) || out.includes(p.skip);
  const rest = (part: Part) => out.filter((s) => s !== part && !s.startsWith(part + ':'));
  const flip = (p: Pick) => {
    const same = picks.filter((x) => x.part === p.part);
    onOut([...rest(p.part), ...same.filter((x) => (x === p ? !isOff(x) : isOff(x))).map((x) => x.skip)]);
  };
  const color = (p: Pick) => p.color ?? COLOR[p.part];
  return (
    <div className="tp-picks">
      {drawn.length > 0 && (
        <FieldThumb id="" className="tp-pic" tone="day" layout={{ bunkers: content.bunkers } as Layout}>
          {drawn.map((p, i) => {
            const [x, y] = spots[i];
            const off = isOff(p);
            return (
              <g key={p.skip} className={off ? 'off' : ''} onClick={() => flip(p)}>
                {p.lines.map((l, n) =>
                  p.part === 'zones' ? (
                    <polygon key={n} points={l.join(' ')} fill={color(p)} fillOpacity={0.25} stroke={color(p)} strokeWidth={0.8} />
                  ) : (
                    <polyline key={n} points={l.join(' ')} fill="none" stroke="#1c1917" strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
                  ),
                )}
                {p.part !== 'zones' && p.lines.map((l, n) => <polyline key={'c' + n} points={l.join(' ')} fill="none" stroke={color(p)} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />)}
                <circle cx={x} cy={y} r={8} fill="transparent" />
                <circle cx={x} cy={y} r={4.6} fill={off ? '#fff' : '#1c1917'} stroke="#1c1917" strokeWidth={0.7} />
                <text x={x} y={y} dy="0.36em" textAnchor="middle" fontSize={6} fontWeight={800} fill={off ? '#1c1917' : '#fff'}>{i + 1}</text>
              </g>
            );
          })}
        </FieldThumb>
      )}
      {PARTS.map((part) => {
        const all = idsIn(content, part).length;
        if (!all) return null;
        const mine = picks.filter((p) => p.part === part);
        const on = mine.length ? mine.filter((p) => !isOff(p)).length : out.includes(part) ? 0 : all;
        const top = (
          <>
            <span>{PART_NAME[part]} <small>{on && on < all ? `${on} of ${all}` : all}</small></span>
            <input type="checkbox" className="dm-switch" aria-label={`Send ${PART_NAME[part].toLowerCase()}`} checked={on > 0} onChange={(e) => onOut(e.target.checked ? rest(part) : [...rest(part), part])} />
          </>
        );
        if (!mine.length) return <label key={part} className="tp-part">{top}</label>;
        return (
          <details key={part}>
            <summary className="tp-part">{top}</summary>
            {mine.map((p) => (
              <label key={p.skip} className="tp-pick">
                {p.lines.length > 0 && <b>{drawn.indexOf(p) + 1}</b>}
                <span>{p.name}</span>
                <input type="checkbox" className="dm-switch" checked={!isOff(p)} onChange={() => flip(p)} />
              </label>
            ))}
          </details>
        );
      })}
    </div>
  );
}

/** Where each number sits: at the end of its line, or back along it when another number is already there. */
function badgeSpots(picks: Pick[]): Array<[number, number]> {
  const taken: Array<[number, number]> = [];
  for (const p of picks) {
    const l = p.lines[0];
    const spots: Array<[number, number]> = [];
    if (p.part === 'zones') spots.push([mean(l, 0), mean(l, 1)]);
    for (let i = l.length - 2; i >= 2; i -= 2) for (const t of [1, 0.75, 0.5, 0.25]) spots.push([l[i - 2] + (l[i] - l[i - 2]) * t, l[i - 1] + (l[i + 1] - l[i - 1]) * t]);
    const inside = spots.map(([x, y]): [number, number] => [Math.min(144, Math.max(6, x)), Math.min(114, Math.max(6, y))]);
    taken.push(inside.find(([x, y]) => taken.every(([a, b]) => Math.hypot(a - x, b - y) > 10)) ?? inside[0] ?? [6, 6]);
  }
  return taken;
}
const mean = (l: number[], from: number) => l.filter((_, i) => i % 2 === from).reduce((a, b) => a + b, 0) / (l.length / 2);
