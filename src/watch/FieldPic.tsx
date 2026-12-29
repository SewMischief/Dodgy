// The field on a watcher's phone (Goldy's pick SN-C): the public names in white, and the watcher's own in yellow. It
// loads by itself, so the taps never wait for it.
import { useMemo, useState } from 'react';
import { DEFAULT_LIBRARY, footprint, typeById } from '../lib/library';
import { NXL_RED } from '../lib/bunkerColors';
import { PUB_MAX, plainNames, twoLines } from '../lib/publicNames';
import { unpackField, type WatchField } from './field';

type Mine = Record<string, string>;
const load = (key: string): Mine => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Mine;
  } catch {
    return {};
  }
};

export default function FieldPic({ field, event }: { field: WatchField; event: string }) {
  const key = 'dodgy-watch:names:' + event;
  const bunkers = useMemo(() => unpackField(field), [field]);
  const plain = useMemo(() => plainNames(bunkers), [bunkers]);
  const [mine, setMine] = useState<Mine>(() => load(key));
  const [naming, setNaming] = useState(false);
  const [at, setAt] = useState<string>();
  const [shut, setShut] = useState(() => localStorage.getItem('dodgy-watch:field') === 'shut');
  const on = bunkers.find((b) => b.id === at);
  const nameOf = (b: (typeof bunkers)[number]) => b.pub ?? plain.get(b.id) ?? '';
  const call = (name: string) => {
    const next = { ...mine };
    for (const id of [on!.id, on!.twinId]) {
      if (!id) continue;
      if (name.trim()) next[id] = name;
      else delete next[id];
    }
    setMine(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  /** The field stands on end: 3 units to a foot, about a phone's width. */
  const [px, py] = [(y: number) => y * 3, (x: number) => (150 - x) * 3];
  // Names never sit on each other: the picked ones and the big bunkers go first, and one with no room waits for a tap.
  const labels = useMemo(() => {
    const first = (b: (typeof bunkers)[number]) => (b.id === at || (at && b.twinId === at) ? 0 : mine[b.id] ? 1 : b.pub ? 2 : b.typeId === 'snake' || b.typeId === 'pin' ? 4 : 3);
    const put: Array<{ b: (typeof bunkers)[number]; lines: string[][]; w: number; h: number }> = [];
    for (const b of [...bunkers].sort((p, q) => first(p) - first(q))) {
      const lines = [...twoLines(nameOf(b)).split('\n').map((t) => [t, '#fff']), ...(mine[b.id] ? twoLines(mine[b.id]).split('\n').map((t) => [t, '#fde047']) : [])];
      const [w, h] = [Math.max(...lines.map(([t]) => t.length)) * 5.4, lines.length * 9];
      if (first(b) < 2 || !put.some((o) => Math.abs(px(o.b.y) - px(b.y)) < (o.w + w) / 2 && Math.abs(py(o.b.x) - py(b.x)) < (o.h + h) / 2)) put.push({ b, lines, w, h });
    }
    return put;
  }, [bunkers, mine, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!naming) return;
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = [((e.clientX - r.left) / r.width) * 360, ((e.clientY - r.top) / r.height) * 450];
    const far = (b: (typeof bunkers)[number]) => Math.hypot(px(b.y) - x, py(b.x) - y);
    const near = bunkers.reduce((a, b) => (far(b) < far(a) ? b : a));
    setAt(far(near) < 28 ? near.id : undefined);
  };
  return (
    <details className="w-field" open={!shut} onToggle={(e) => { const s = !e.currentTarget.open; setShut(s); localStorage.setItem('dodgy-watch:field', s ? 'shut' : 'open'); }}>
      <summary>Bunker names</summary>
      <svg viewBox="0 0 360 450" onClick={pick} role="img" aria-label="The field, with bunker names">
        <rect width={360} height={450} fill="#e0e7da" />
        {Array.from({ length: 14 }, (_, i) => <path key={'x' + i} d={`M0 ${(i + 1) * 30}H360`} stroke="#0001" />)}
        {Array.from({ length: 11 }, (_, i) => <path key={'y' + i} d={`M${(i + 1) * 30} 0V450`} stroke="#0001" />)}
        <path d="M0 225H360" stroke="#fff" strokeWidth={1.5} strokeDasharray="1 4" />
        {[0, 438].map((y) => <rect key={y} x={170} y={y} width={20} height={12} fill="#f4f4f4" stroke="#222" />)}
        {bunkers.map((b) => {
          const f = footprint(typeById(DEFAULT_LIBRARY, b.typeId)!, b.orientation);
          const look = { fill: NXL_RED, stroke: '#3a0a10', strokeWidth: 0.2 };
          return (
            <g key={b.id} transform={`translate(${px(b.y)} ${py(b.x)}) rotate(-90) scale(3) rotate(${b.rot}) scale(1 ${b.flip ? -1 : 1})`}>
              {f.kind === 'circle' ? <circle r={f.r} {...look} /> : <polygon points={f.pts.join(' ')} {...look} />}
            </g>
          );
        })}
        {on && naming && bunkers.filter((b) => b.id === on.id || b.id === on.twinId).map((b) => <circle key={b.id} cx={px(b.y)} cy={py(b.x)} r={17} fill="none" stroke="#fde047" strokeWidth={3} />)}
        {labels.map(({ b, lines }) =>
          lines.map(([t, fill], i) => <text key={b.id + i} x={px(b.y)} y={py(b.x) + 3 + (i - (lines.length - 1) / 2) * 9} fill={fill}>{t}</text>),
        )}
      </svg>
      {naming && (on ? (
        <label className="w-call">
          What do you call {nameOf(on)}?
          <input key={on.id} className="w-in" autoFocus autoCapitalize="words" maxLength={PUB_MAX} value={mine[on.id] ?? ''} onChange={(e) => call(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </label>
      ) : <p className="w-small">Tap a bunker to add what you call it. Your names stay on this phone.</p>)}
      <button className="w-btn" onClick={() => { setNaming(!naming); setAt(undefined); }}>{naming ? 'Done' : 'Add my own names'}</button>
    </details>
  );
}
