import { useEffect, useMemo, useRef, useState } from 'react';
import PageHead, { PageUp } from '../components/PageHead';
import { DM_ICON, useDodgyItems } from '../components/DodgyMenu';
import { Circle, Group, Line, Rect } from 'react-konva';
import { Check } from '../components/Check';
import { ShotLine } from '../components/ShotLine';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { footprint, typeById } from '../lib/library';
import { loadLayout } from '../lib/store';
import { TextPrompt } from '../components/Sheet';
import FieldView, { Label, useFit } from './FieldView';
import { isPlanBreakout, loadBreakouts, saveBreakouts } from './store';
import { NOT_SAVED } from '../lib/notSaved';
import { useUnsaved } from './unsaved';
import { startSpot } from './startSpot';
import { type Played, asOneRun, lastBeat, looking, moveOf, onTheirOwn, poseAt, spotAfter, standFor, stepAt, timeline, withMove } from './breakoutPlay';
import { type Dot, FAN, type MarkKind, type Move, type Pt, DIVE, delayAt, dotsOf, firstTarget, lengthOf, putDelay, putMark, shotFrom, spot } from './runs';
import { Ball, EDITING, Fan, MarkedRun, PAINT, PICKED, RUN, RunLine, SHOT, ShootingFrom, LookLine } from './RunMarks';
import type { PlacedOutline } from './select';
import { useRunDrags } from './useRunDrags';
import { type Zoom, pinched, zoomed } from './zoom';
import QuickButton from './QuickButton';
import { UndoIcon } from '../components/UndoIcon';
import { useNotesTeam } from '../notes/box';
import './track.css';

// A breakout from the left end: each of the 5 slots gets steps of their own, and Play runs them as an animation.
// A step is saved under a team moment (`beat`), so Scout can still start a point from a breakout.
// A step that's set (or was here when the breakout opened) is locked: hold the player, or its number, to edit it.
// A tap on the highlighted player's line picks a spot on it, for what Play's bots do there: delay, slide, dive, crawl, or run again.
// The one drawn in Plan only plays here.

/** One Undo: the breakout, who was highlighted, and where everyone was in it. */
interface Past {
  b: Played;
  slot: number;
  at: number[];
  count: number[];
  edit: boolean;
}

export default function BreakoutEditor({ layoutId, id, library, look, teach, onBack }: { layoutId: string; id: string; library: BunkerType[]; /** Only to look at: a teammate's plan. */ look?: boolean; /** For Play's computer players: a shot is the way they usually face, as a fan. */ teach?: boolean; onBack: () => void }) {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [b, setB] = useState<Played | null>(null);
  /** The highlighted player, or -1. */
  const [slot, setSlot] = useState(-1);
  /** The step each player is on, and how many they have (Set readies one with nothing in it yet). */
  const [at, setAt] = useState<number[]>([]);
  const [count, setCount] = useState<number[]>([]);
  /** The highlighted player's set step is open to change. */
  const [edit, setEdit] = useState(false);
  const [past, setPast] = useState<Past[]>([]);
  const [renaming, setRenaming] = useState<null | 'name' | number>(null);
  const [wrapRef, base, wrapEl] = useFit(document.documentElement.matches('.phone:not(.tablet)'));
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const fit = zoomed(base, zoom);
  const pinch = useRef<null | { fit: typeof fit; from: { x: number; y: number; d: number } }>(null);
  /** Playing back: how many seconds in. Null = editing. */
  const [play, setPlay] = useState<number | null>(null);
  const playRef = useRef(play);
  playRef.current = play;
  const [running, setRunning] = useState(false);
  const [slow, setSlow] = useState(false);
  const [still, setStill] = useState(false);
  const [said, setSaid] = useState('');
  const sayTimer = useRef(0);
  const say = (t: string) => {
    setSaid(t);
    window.clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setSaid(''), 1800);
  };
  useEffect(() => () => window.clearTimeout(sayTimer.current), []);

  useEffect(() => {
    void Promise.all([loadLayout(layoutId), loadBreakouts(layoutId)]).then(([l, all]) => {
      setLayout(l ?? null);
      const it = all.find((x) => x.id === id);
      const p: Played | null = it ? (isPlanBreakout(it) ? asOneRun(it) : it) : null;
      if (p) {
        // What's already drawn is set, so everyone is ready for their next step.
        const next = p.slots.map((s, i) => lastBeat(p, i) + (s.steps.length && !isPlanBreakout(p) ? 1 : 0));
        setAt(next);
        setCount(next);
      }
      // Everyone starts at this layout's own start box. Only for the screen: keep() leaves it out.
      setB(p && l?.startBoxes ? { ...p, starts: p.slots.map((_, i) => startSpot('left', i, 5, l)) } : p);
    });
  }, [layoutId, id]);

  const line = useMemo(() => (b ? timeline(b) : null), [b]);
  // Plan's own breakout is changed in Plan; here it only plays.
  const fixed = !!b && (look || isPlanBreakout(b));
  useEffect(() => {
    // Draws only while it plays, and stops itself at the end.
    if (!running || !line) return;
    let t = playRef.current ?? 0;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      t = Math.min(line.total, t + Math.max(0, Math.min(0.1, (now - last) / 1000)) * (slow ? 0.5 : 1));
      last = now;
      const end = t >= line.total;
      setPlay(end && !fixed ? null : t);
      if (end) setRunning(false);
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, slow, line, fixed]);

  const placed = useMemo<PlacedOutline[]>(
    () =>
      (layout?.bunkers ?? []).flatMap((q) => {
        const t = typeById(library, q.typeId);
        return !t || t.shape === 'startbase' ? [] : [{ id: q.id, x: q.x, y: q.y, rot: q.rot, flip: q.flip, outline: footprint(t, q.orientation) }];
      }),
    [layout, library],
  );

  /** The last save didn't land, which almost always means the device is full. It's said until one does, and while a game's still waits. */
  const [full, setFull] = useState(false);
  const unsaved = useUnsaved() || full;
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const keep = (n: Played) => {
    setB(n);
    const { starts: _s, ...toKeep } = n;
    // One at a time, so the last one's answer is the newest.
    saving.current = saving.current
      .then(() => loadBreakouts(layoutId))
      .then((all) => saveBreakouts(layoutId, all.map((x) => (x.id === n.id ? toKeep : x))))
      .then(() => setFull(false), () => setFull(true));
  };
  const save = (next: Played, where?: Pick<Past, 'at' | 'count' | 'edit'>) => {
    if (b) setPast((p) => [...p.slice(-50), { b, slot, at, count, edit }]);
    if (where) {
      setAt(where.at);
      setCount(where.count);
      setEdit(where.edit);
    }
    if (next !== b) keep({ ...next, updatedAt: Date.now() });
  };

  /** Only the highlighted player can be looked at in an earlier step. The others show where they are now. */
  const beatOf = (i: number) => (i === slot ? at[i] : count[i]);
  const spots = b ? b.slots.map((_, i) => spotAfter(b, i, beatOf(i))) : [];
  const toField = (cx: number, cy: number): Pt => {
    const r = wrapEl.current!.getBoundingClientRect();
    const [x, y] = fit.turn ? [fit.oy - (cy - r.top), cx - r.left - fit.ox] : [cx - r.left - fit.ox, cy - r.top - fit.oy];
    return [Math.max(0, Math.min(FIELD_LENGTH, x / fit.scale)), Math.max(0, Math.min(FIELD_WIDTH, y / fit.scale))];
  };
  const open = (i: number, k: number, change = false) => {
    setSlot(i);
    setEdit(change && k < count[i]);
    if (change) setSaid('');
    setAt(at.map((n, j) => (j === i ? Math.min(k, count[j]) : n)));
  };
  const pick = (i: number) => {
    if (i !== slot) open(i, count[i]);
  };
  /** A set step stays as it is until it's opened on purpose. */
  const locked = (i: number) => !!b && !fixed && i === slot && at[i] < count[i] && !edit;
  const hint = (i: number) => (locked(i) ? `Step ${at[i]} is set. Hold ${b!.slots[i].label} to edit` : undefined);
  /** The set step that holding a player opens: the one being looked at, or else the last one they do something in. */
  const setStep = (i: number) => {
    if (locked(i)) return at[i];
    const did = b!.slots[i].steps.filter((s) => s.beat < count[i]).map((s) => s.beat);
    return did.length ? Math.max(...did) : count[i] - 1;
  };
  const canHold = (i: number) => count[i] > 1 && !(i === slot && edit);
  const stop = () => {
    setPlay(null);
    setRunning(false);
  };
  const taken = () => (b ? b.slots.flatMap((_, i) => moveOf(b, i, beatOf(i)).shots.map((s): Pt => [s.tx, s.ty])) : []);
  const drags = useRunDrags({
    scale: fit.scale,
    toField,
    inView: ([x, y]) => {
      const [px, py] = fit.turn ? [fit.ox + y * fit.scale, fit.oy - x * fit.scale] : [fit.ox + x * fit.scale, fit.oy + y * fit.scale];
      return px > 18 && py > 18 && px < fit.w - 18 && py < fit.h - 18;
    },
    runners: spots.map((s) => ({ at: s })),
    picked: slot,
    pick,
    name: (i) => b!.slots[i].label,
    move: (i) => moveOf(b!, i, beatOf(i)),
    start: (i) => spotAfter(b!, i, beatOf(i) - 1),
    aim: (i) => {
      const s = stepAt(b!, i, beatOf(i));
      return looking(s) ? [s.tx, s.ty] : undefined;
    },
    locked: hint,
    canHold,
    hold: (i) => open(i, setStep(i), true),
    taken,
    spots: true,
    bunkers: placed,
    save: (i, m, text, dropAim) => {
      save(withMove({ ...b!, ...(onTheirOwn(b!) && { own: true }) }, i, beatOf(i), m, !dropAim));
      say(text);
    },
    say,
    pinch: (now, first) => {
      const r = wrapEl.current!.getBoundingClientRect();
      const p = { x: now.x - r.left, y: now.y - r.top, d: now.d };
      if (first) pinch.current = { fit, from: p };
      else if (pinch.current) setZoom(pinched(base, pinch.current.fit, pinch.current.from, p));
    },
    busy: () => {
      if (play !== null) stop();
      else if (still) setStill(false);
      else return fixed;
      return true;
    },
  });

  // Keeps the step being worked on in view where there isn't room for them all.
  const numbers = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (play === null) numbers.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [slot, at, play]);

  useNotesTeam(b?.team);
  const own = !!b && onTheirOwn(b);
  useDodgyItems(
    b && !fixed
      ? [
          { key: 'name', label: 'Rename', icon: DM_ICON.edit, onClick: () => setRenaming('name'), page: true },
          {
            key: 'wait',
            label: own ? 'Wait for each moment' : 'Don’t wait for others',
            icon: DM_ICON.play,
            onClick: () => {
              save({ ...b, own: !own });
              say(own ? 'Everyone waits for each moment' : 'Nobody waits for the others');
            },
            page: true,
          },
        ]
      : null,
  );
  if (!b || !line) return <div className="loading">Loading breakout…</div>;

  const iconR = Math.max(2.1, 13 / fit.scale);
  const upright = fit.turn ? 90 : 0;
  const { live, sel } = drags;
  const playing = play !== null;
  const editing = !playing && !still && !fixed;
  const here = slot < 0 ? undefined : stepAt(b, slot, at[slot]);
  const mine: Move = slot < 0 ? { path: [], shots: [] } : moveOf(b, slot, at[slot]);
  const onRun = mine.shots.some((s) => !s.still) || (!!here?.shooting && !here.shots);
  /** Whose steps the numbers are: the highlighted player's, or everyone's moments (null) when they all wait. */
  const whose = fixed || (playing && !own) || slot < 0 ? null : slot;
  const parts = line.parts(whose);
  const steps = whose === null ? parts.length : count[whose];
  const total = parts.reduce((n, l) => n + l, 0);
  const lastMoment = Math.max(...count);

  const go = (k: number, change = false) => {
    setRunning(false);
    setPlay(null);
    setStill(false);
    drags.unselect();
    if (slot >= 0) open(slot, k, change || (edit && k === at[slot]));
  };
  const change = (m: Move, text: string, look = true) => {
    drags.unselect();
    save(withMove({ ...b, ...(own && { own: true }) }, slot, at[slot], m, look));
    say(text);
  };
  /** The tapped shot's fan, a step wider or narrower: narrower than the least is a lane again. It stays picked, for another tap. */
  const fan = sel && sel.n >= 0 && sel.f === undefined && sel.i === slot && teach ? mine.shots[sel.n] : undefined;
  const widen = (by: number) => {
    const wide = fan!.fan === undefined ? FAN.least : fan!.fan + by < FAN.least ? undefined : Math.min(FAN.most, fan!.fan + by);
    save(withMove({ ...b, ...(own && { own: true }) }, slot, at[slot], { ...mine, shots: mine.shots.map((s) => (s === fan ? { ...s, fan: wide } : s)) }));
  };
  /** The tapped spot on the highlighted player's line, 0 to 1. It stays picked, for another tap. */
  const on = editing && !live && sel?.i === slot && mine.path.length ? sel.f : undefined;
  const delay = on === undefined ? undefined : delayAt(mine, on);
  const marked = (k: MarkKind, f = on) => !!mine.marks?.some((m) => m.k === k && (k === 'slide' || m.at === f));
  const putAt = (m: Move, text: string, f = on!) => {
    save(withMove({ ...b, ...(own && { own: true }) }, slot, at[slot], m));
    say(`${b.slots[slot].label} ${text}`);
    drags.pickSpot(f);
  };
  const delayHere = () => {
    const m = putDelay(mine, on!, taken());
    const now = delayAt(m, on!);
    putAt(m, now ? `stops and shoots for ${standFor(now)} s` : 'delay removed');
  };
  const markHere = (k: MarkKind) => {
    // A dive from the end of the run is one that lands them there.
    const f = on === 1 && k === 'dive' ? +Math.max(0, 1 - DIVE / lengthOf(mine.path)).toFixed(4) : on!;
    const m = putMark(mine, f, k);
    if (JSON.stringify(m.marks) === JSON.stringify(mine.marks)) return say(k === 'slide' ? 'They crawl in. Tap Run first' : k === 'run' ? 'Already running there' : 'Already crawling there');
    putAt(m, marked(k, f) ? `${k} removed` : { slide: 'slides in', dive: 'dives there, then crawls', crawl: 'crawls from there', run: 'runs from there' }[k], f);
  };
  /** Saves the highlighted player's step and readies only them for the next one. */
  const set = () => {
    if (drags.busy) return;
    drags.unselect();
    if (slot < 0) return say('Tap a player first');
    const who = b.slots[slot].label;
    // Back from an earlier step to the one they're ready for.
    if (at[slot] < count[slot]) {
      open(slot, count[slot]);
      return say(edit ? `${who} step ${at[slot]} saved` : `${who} is on step ${count[slot]}`);
    }
    const k = at[slot] + 1;
    // A stray or double tap must not add an empty step. When everyone waits for each moment, sitting one out is a plan.
    if (!here && (own || k > lastMoment)) return say(k > 2 ? `${who} step ${k - 2} is saved. Draw step ${k - 1} first` : 'Nothing to set yet');
    const put = (l: number[]) => l.map((n, i) => (i === slot ? k : n));
    save(b, { at: put(at), count: put(count), edit: false });
    say(`${who} step ${k - 1} saved`);
  };
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev || drags.busy) return;
    drags.unselect();
    setPast(past.slice(0, -1));
    setAt(prev.at);
    setCount(prev.count);
    setSlot(prev.slot);
    setEdit(prev.edit);
    if (prev.b !== b) keep(prev.b);
  };

  /** The step a player's lines show in full. Until they start their next one, that's the last one they did. */
  const shown = (i: number) => (i !== slot && !stepAt(b, i, count[i]) ? Math.max(1, ...b.slots[i].steps.map((s) => s.beat)) : beatOf(i));
  /** With a drag in it, so the steps after it stay joined while a finger moves. */
  const now = live && beatOf(live.i) < count[live.i] ? withMove(b, live.i, beatOf(live.i), live.move) : b;
  /** A delay's own dot, which shows its seconds. */
  const timed = (d: Dot) => d.k === 'ab' && !!mine.shots[d.n]?.secs;
  /** What the message over the field says when nothing new has happened. */
  const note = !editing ? '' : drags.held >= 0 ? `Let go to edit step ${setStep(drags.held)}` : slot < 0 ? '' : edit ? `Editing ${b.slots[slot].label} step ${at[slot]}` : hint(slot) ?? '';
  /** A hold in progress comes before what just happened. */
  const pill = unsaved ? NOT_SAVED : drags.held >= 0 ? note : said || note;
  const ring = (i: number) => (edit || drags.held === i ? EDITING : PICKED);

  /** One player's runs and shots in one of their steps. */
  const drawStep = (i: number, k: number, faint = false) => {
    const st = stepAt(b, i, k);
    const m = live && live.i === i && k === beatOf(i) ? live.move : moveOf(now, i, k);
    const from = spotAfter(now, i, k - 1);
    const end = m.path.at(-1) ?? from;
    const picked = editing && i === slot;
    return (
      <Group key={i + ':' + k} opacity={playing ? 0.45 : faint ? 0.35 : 1}>
        {m.path.length > 1 && (m.marks ? <MarkedRun path={m.path} marks={m.marks} picked={picked && !faint} /> : <RunLine path={m.path} picked={picked && !faint} dash={!!st?.shooting && !st.burst && !st.shots} />)}
        {!faint && m.path.length > 1 && m.shots.map((s, n) => (s.still && !picked ? null : <ShootingFrom key={n} path={m.path} a={s.a} b={s.b} />))}
        {!faint && looking(st) && <LookLine from={end} to={[st.tx, st.ty]} />}
        {!faint && !playing && m.shots.map((s, n) => (teach && s.fan ? <Fan key={'l' + n} from={shotFrom(m, s, from)} to={[s.tx, s.ty]} wide={s.fan} picked={picked && !faint} sel={picked && sel?.n === n} /> : <ShotLine key={'l' + n} points={[...shotFrom(m, s, from), s.tx, s.ty]} color={SHOT} />))}
      </Group>
    );
  };

  return (
    <div className="match">
      <PageHead page="breakout" title={isPlanBreakout(b) ? 'From Plan' : b.name} sub={<PageUp to="Done" onClick={onBack} />} />
      <div className={'match-body bk' + (fixed ? ' fixed' : '')}>
        <div ref={wrapRef} className="field-wrap" {...drags.field}>
          <FieldView fit={fit} layout={layout} library={library}>
            {b.slots.map((_, i) => {
              if (still) return Array.from({ length: count[i] }, (_, k) => drawStep(i, k + 1));
              if (playing) return drawStep(i, line.at(i, play).beat);
              return Array.from({ length: i === slot && edit ? count[i] : beatOf(i) }, (_, k) => drawStep(i, k + 1, k + 1 !== shown(i)));
            })}
            {playing && b.slots.flatMap((_, i) => line.balls(i, play).map((q, k) => <Ball key={i + ':' + k} points={q} />))}
            {editing && slot >= 0 && !live && Array.from({ length: count[slot] }, (_, k) => {
              const [x, y] = spotAfter(b, slot, k + 1);
              if (k + 1 === at[slot] || !stepAt(b, slot, k + 1) || Math.hypot(x - spots[slot][0], y - spots[slot][1]) * fit.scale < 24) return null;
              return (
                <Group key={'n' + k} x={x} y={y} rotation={upright}>
                  <Circle radius={9 / fit.scale} fill="#fff" stroke={RUN} strokeWidth={2 / fit.scale} />
                  <Label text={String(k + 1)} size={12 / fit.scale} color="#1c2016" bold w={40 / fit.scale} />
                </Group>
              );
            })}
            {b.slots.map((s, i) => {
              const pose = playing ? poseAt(b, i, line.at(i, play).beat, line.at(i, play).sec) : live?.i === i ? live.move.path.at(-1) ?? spots[i] : still ? spotAfter(b, i, count[i]) : spots[i];
              return (
                <Group key={'p' + i} x={pose[0]} y={pose[1]} rotation={upright} opacity={(playing || still) && !s.steps.length ? 0.4 : 1}>
                  {editing && (slot === i || drags.held === i) && <Circle radius={iconR * 1.45} stroke={ring(i)} strokeWidth={0.9} />}
                  <Circle radius={iconR} fill={RUN} stroke="#fff" strokeWidth={0.45} />
                  <Label text={String(i + 1)} size={iconR * 1.15} color="#fff" bold w={iconR * 4} />
                </Group>
              );
            })}
            {editing && !live && !locked(slot) && mine.path.length > 1 && <Circle x={mine.path[0][0]} y={mine.path[0][1]} radius={6 / fit.scale} fill="#fff" stroke={RUN} strokeWidth={3 / fit.scale} />}
            {editing && !live && drags.dots().filter((d) => !timed(d)).map((d) => <Circle key={d.n + d.k} x={d.at[0]} y={d.at[1]} radius={8 / fit.scale} fill={PAINT} stroke={SHOT} strokeWidth={2 / fit.scale} />)}
            {editing && !live && slot >= 0 && dotsOf(mine, spots, fit.scale).filter(timed).map((d) => (
              <Group key={'t' + d.n} x={d.at[0]} y={d.at[1]} rotation={upright} scaleX={1 / fit.scale} scaleY={1 / fit.scale}>
                <Rect x={-19} y={-10} width={38} height={20} cornerRadius={10} fill={PAINT} stroke={SHOT} strokeWidth={2} />
                <Label text={`${mine.shots[d.n].secs} s`} size={12.5} color={SHOT} bold w={60} />
              </Group>
            ))}
            {on !== undefined && <Circle x={sel!.at[0]} y={sel!.at[1]} radius={14 / fit.scale} stroke={SHOT} strokeWidth={3 / fit.scale} />}
            {editing && !live && sel?.cross && (
              <>
                <Circle x={sel.at[0]} y={sel.at[1]} radius={12 / fit.scale} stroke="#dc2626" strokeWidth={3 / fit.scale} />
                <Group x={sel.cross[0]} y={sel.cross[1]} scaleX={1 / fit.scale} scaleY={1 / fit.scale}>
                  <Circle radius={15} fill="#dc2626" stroke="#fff" strokeWidth={2} />
                  <Line points={[-5, -5, 5, 5]} stroke="#fff" strokeWidth={3} lineCap="round" />
                  <Line points={[5, -5, -5, 5]} stroke="#fff" strokeWidth={3} lineCap="round" />
                </Group>
              </>
            )}
          </FieldView>
          {playing && <span className="bk-guess">Speed is a guess</span>}
          <span className={'bk-said' + (pill ? ' on' : '') + (unsaved ? ' bad' : pill && pill === note && (edit || drags.held >= 0) ? ' edit' : '')} role="status">{pill}</span>
        </div>
        {zoom && <QuickButton className="btn bk-fit" onTap={() => setZoom(null)}>Fit field</QuickButton>}
        <div className="bk-deck">
          <div className="bk-row bk-steps">
            <QuickButton
              className="btn primary bk-play"
              aria-label={running ? 'Pause' : 'Play'}
              onTap={() => {
                if (running) return setRunning(false);
                setStill(false);
                drags.unselect();
                if (!playing || play >= line.total) setPlay(0);
                setRunning(true);
              }}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">{running ? <path d="M6 4.5h4v15H6zM14 4.5h4v15h-4z" /> : <path d="M7 4.2v15.6a.8.8 0 0 0 1.2.7l12.4-7.8a.8.8 0 0 0 0-1.4L8.2 3.5A.8.8 0 0 0 7 4.2z" />}</svg>
            </QuickButton>
            <div className="bk-time" ref={numbers}>
              {editing && slot < 0 ? (
                <span className="muted small bk-note">Tap a player to see their steps</span>
              ) : (
                Array.from({ length: steps }, (_, k) => {
                  const before = parts.slice(0, k).reduce((n, l) => n + l, 0);
                  const on = playing ? play >= before && (k === steps - 1 || play < before + (parts[k] ?? 0)) : whose !== null && !still && at[whose] === k + 1;
                  const word = whose === null ? 'Moment' : b.slots[whose].label + ' step';
                  return (
                    <QuickButton key={k} className={'bk-moment' + (on ? ' on' : '') + (on && edit && editing ? ' edit' : '')} style={playing ? { flexGrow: Math.max(0.2, (parts[k] ?? 0) / (total || 1)) } : undefined} onTap={() => go(k + 1)} onHold={whose !== null && !playing ? () => go(k + 1, true) : undefined} aria-label={`${word} ${k + 1}${whose !== null && k + 1 < steps ? ', saved' : ''}`}>
                      {playing && <i style={{ width: `${Math.max(0, Math.min(1, (play - before) / (parts[k] || 0.01))) * 100}%` }} />}
                      {(whose !== null || !own || fixed) && <b>{k + 1}</b>}
                      {whose !== null && !playing && k + 1 < steps && <Check size={14} />}
                    </QuickButton>
                  );
                })
              )}
            </div>
          </div>
          <div className="bk-row bk-men">
            {b.slots.map((s, i) => (
              <QuickButton key={i} className={'bk-man' + (slot === i ? ' on' : '')} onHold={editing && canHold(i) ? () => { drags.unselect(); open(i, setStep(i), true); } : undefined} onTap={() => {
                if (slot === i && editing) return setRenaming(i);
                drags.unselect();
                if (playing) stop();
                setStill(false);
                pick(i);
              }}>
                <b>{i + 1}</b>
                <span>{s.label}</span>
              </QuickButton>
            ))}
          </div>
          {on !== undefined ? (
            <div className="bk-row bk-acts bk-how">
              <QuickButton className={'btn' + (delay ? ' on' : '')} onTap={delayHere}>{delay ? `Delay ${standFor(delay)} s` : 'Delay'}</QuickButton>
              <QuickButton className={'btn' + (marked('slide') ? ' on' : '')} onTap={() => markHere('slide')}>Slide</QuickButton>
              <QuickButton className={'btn' + (marked('dive') ? ' on' : '')} onTap={() => markHere('dive')}>Dive</QuickButton>
              <QuickButton className={'btn' + (marked('crawl') ? ' on' : '')} disabled={on === 1} onTap={() => markHere('crawl')}>Crawl</QuickButton>
              <QuickButton className={'btn' + (marked('run') ? ' on' : '')} disabled={on === 1} onTap={() => markHere('run')}>Run</QuickButton>
            </div>
          ) : editing && fan ? (
            <div className="bk-row bk-acts">
              <QuickButton className="btn" disabled={!fan.fan} onTap={() => widen(-FAN.step)}>Narrower</QuickButton>
              <QuickButton className="btn" disabled={(fan.fan ?? 0) >= FAN.most} onTap={() => widen(FAN.step)}>Wider</QuickButton>
            </div>
          ) : editing ? (
            <div className="bk-row bk-acts">
              <QuickButton className="btn" disabled={!here || locked(slot)} onTap={() => change({ path: [], shots: [] }, `${b.slots[slot].label} cleared`, false)}>Clear</QuickButton>
              <QuickButton className={'btn' + (onRun ? ' on' : '')} disabled={mine.path.length < 2 || locked(slot)} onTap={() => {
                if (onRun) return change({ ...mine, shots: mine.shots.filter((s) => s.still) }, `${b.slots[slot].label} only runs`, looking(here) && !here.shooting);
                const [tx, ty] = firstTarget(spot(mine.path, 0.5), taken());
                change({ ...mine, shots: [...mine.shots, { a: 0, b: 1, tx, ty }] }, `${b.slots[slot].label} ran and shot`);
              }}>On the run</QuickButton>
              <QuickButton className="btn bk-name" disabled={slot < 0} onTap={() => setRenaming(slot)}>Name</QuickButton>
              <QuickButton className="btn" onTap={() => setStill(true)}>All routes</QuickButton>
            </div>
          ) : (
            <div className="bk-row bk-acts">
              <QuickButton className={'btn' + (slow ? ' on' : '')} onTap={() => setSlow(!slow)}>Half speed</QuickButton>
              <QuickButton className={'btn' + (still ? ' on' : '')} onTap={() => { stop(); setStill(!still); }}>All routes</QuickButton>
              {fixed ? <span className="muted small bk-note">{look ? 'Only to look at' : 'Change it in Plan'}</span> : <QuickButton className="btn" onTap={() => { stop(); setStill(false); }}>Draw</QuickButton>}
            </div>
          )}
          {!fixed && (
            <>
              <QuickButton className="btn bk-undo" aria-label="Undo" disabled={!past.length || !editing} onTap={undo}><UndoIcon size={26} /></QuickButton>
              <button
                className={'btn bk-shoot' + (drags.shooting ? ' held' : '')}
                disabled={!editing}
                {...drags.shoot}
                onContextMenu={(e) => e.preventDefault()}
                onClick={(e) => e.detail === 0 && drags.shootTap()}
              >
                Shoot
              </button>
              <QuickButton className="btn bk-set" disabled={!editing} onTap={set}>
                <b><Check size={24} />Set</b>
                <small>{slot < 0 ? 'one player' : locked(slot) ? `Go to step ${count[slot]}` : `${b.slots[slot].label}, step ${at[slot]}`}</small>
              </QuickButton>
            </>
          )}
        </div>
      </div>
      {renaming !== null && (
        <TextPrompt
          title={renaming === 'name' ? 'Breakout name' : 'Player spot name'}
          initial={renaming === 'name' ? b.name : b.slots[renaming].label}
          okLabel="Save"
          onOk={(v) => {
            const t = v.trim();
            if (t && renaming === 'name') save({ ...b, name: t });
            else if (t) save({ ...b, slots: b.slots.map((s, i) => (i === renaming ? { ...s, label: t.slice(0, 8) } : s)) });
            setRenaming(null);
          }}
          onClose={() => setRenaming(null)}
        />
      )}
    </div>
  );
}
