import { useEffect, useMemo, useRef, useState } from 'react';
import { Circle, Group, Line } from 'react-konva';
import { Check } from '../components/Check';
import { UndoIcon } from '../components/UndoIcon';
import { Ic } from '../lib/lineIcons';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import FieldView, { Label, useFit } from './FieldView';
import PlayerMark from './PlayerMark';
import QuickButton from './QuickButton';
import { EDITING, LookLine, PICKED, RunLine, WayMark } from './RunMarks';
import { looking, moveOf, spotAfter, stepAt } from './breakoutPlay';
import { iconPlan } from './iconShape';
import { type PlayerState, pkey, teamSide } from './logic';
import { newId } from '../lib/store';
import { type Own, cutShort, didIn, facing, marked, onField, playedOf, putMove, setStep, stepNow, swiped } from './ownSteps';
import { type Move, type Pt, shotFrom, spot } from './runs';
import type { PlacedOutline } from './select';
import { toReal, spreadOut } from './spread';
import type { NameTag } from './myNames';
import type { TeamKey } from './types';
import { useRunDrags } from './useRunDrags';
import { fmtSecs } from './watch';
import { type Zoom, pinched, zoomed } from './zoom';

// Scout's field and thumb buttons for a point where each player has steps of their own (Goldy, Dec 27): the same
// touches as Breakouts, with both teams. Set saves the picked player's step, and readies only them for the next one.
// A step that's set is locked: hold the player, or its number, to change it.

/** The picked player's step on screen, when it isn't the one they're on now. `edit` = open to change. */
export interface Open {
  step: number;
  edit: boolean;
}

export default function OwnField({ p, over, layout, tags, library, placed, states, colors, ink, number, name, showNames, picked, onPick, open, onOpen, change, now, staff, undo }: {
  p: Own;
  /** The point has ended: only its set steps can still be put right. */
  over: boolean;
  layout: Layout | null;
  /** Bunker names on the field. */
  tags?: NameTag[];
  library: BunkerType[];
  placed: PlacedOutline[];
  states: Map<string, PlayerState>;
  colors: Record<TeamKey, string>;
  ink: Record<TeamKey, string>;
  number: (k: TeamKey, id: string) => string;
  name: (k: TeamKey, id: string) => string;
  showNames: boolean;
  picked: string | null;
  onPick: (key: string | null) => void;
  open: Open | null;
  onOpen: (o: Open | null) => void;
  /** Saves a change as one Undo. */
  change: (fn: (p: Own) => Own) => void;
  /** Ms since the point began, or undefined when that isn't known. */
  now: () => number | undefined;
  staff?: string;
  undo: { tap: () => void; label?: string; can: boolean };
}) {
  const [wrapRef, base, wrapEl] = useFit();
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const fit = zoomed(base, zoom);
  const pinch = useRef<null | { fit: typeof fit; from: { x: number; y: number; d: number } }>(null);
  const [said, setSaid] = useState('');
  const sayTimer = useRef(0);
  const say = (t: string) => {
    setSaid(t);
    window.clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setSaid(''), 1800);
  };
  useEffect(() => () => window.clearTimeout(sayTimer.current), []);

  const men = useMemo(() => onField(p), [p]);
  /** Everything here, touches too, uses the players where they're drawn. toSave() puts a run back at the real start. */
  const played = (q: Own) => spreadOut(playedOf(q));
  const b = useMemo(() => played(p), [p]); // eslint-disable-line react-hooks/exhaustive-deps
  const toSave = (i: number, step: number, m: Move): Move => toReal(m, spotAfter(playedOf(p), i, step - 1));
  const keyOf = (i: number) => pkey(men[i].team, men[i].player);
  const slot = picked ? men.findIndex((w) => pkey(w.team, w.player) === picked) : -1;
  const called = (i: number) => name(men[i].team, men[i].player);
  const isOut = (i: number) => !states.get(keyOf(i))?.alive;
  /** Nothing more to add to them, only to put right. */
  const ended = (i: number) => over || isOut(i);
  /** The step each player is on. For someone with nothing more to come, the last one they did something in. */
  const last = (i: number) => {
    const n = stepNow(p, men[i]);
    return ended(i) && n > 1 && !didIn(p, men[i], n) ? n - 1 : n;
  };
  const stepOf = (i: number) => (i === slot && open ? open.step : last(i));
  const edit = slot >= 0 && !!open?.edit;
  const locked = (i: number) => (i === slot && edit ? false : ended(i) || (i === slot && !!open && open.step < last(i)));
  const why = (i: number) => {
    if (!locked(i)) return undefined;
    if (isOut(i)) return `${called(i)} is out. Hold them to fix a step`;
    return over ? `This point is over. Hold ${called(i)} to fix a step` : `Step ${stepOf(i)} is set. Hold ${called(i)} to edit`;
  };
  /** The step that holding a player opens: the one being looked at, or else the last set one they did something in. */
  const holds = (i: number) => {
    if (i === slot && open) return open.step;
    const top = ended(i) ? last(i) : stepNow(p, men[i]) - 1;
    const did = b.slots[i].steps.filter((s) => s.beat <= top).map((s) => s.beat);
    return did.length ? Math.max(...did) : top;
  };
  const show = (i: number, step: number, change = false) => {
    onPick(keyOf(i));
    onOpen(change || step !== last(i) ? { step, edit: change } : null);
    if (change) setSaid('');
  };

  const iconR = Math.max(2.1, 15 / fit.scale);
  /** What a player does in a step, with each shot as a short mark by them. */
  const moveIn = (i: number, step: number, from = b) => marked(moveOf(from, i, step), spotAfter(from, i, step - 1), facing(p, men[i]), iconR * 2.3);
  /** Hit on the way, and not being put right: they lie partway along that run, marked ?, since nobody saw where. */
  const lost = (i: number) => isOut(i) && !!states.get(keyOf(i))?.outEvent?.spotUnknown && !(i === slot && open);
  const spots = men.map((w, i) => {
    const { path } = moveOf(b, i, cutShort(p, w) ?? 0);
    return lost(i) && path.length > 1 ? spot(path, 0.5) : spotAfter(b, i, stepOf(i));
  });
  const toField = (cx: number, cy: number): Pt => {
    const r = wrapEl.current!.getBoundingClientRect();
    return [Math.max(0, Math.min(FIELD_LENGTH, (cx - r.left - fit.ox) / fit.scale)), Math.max(0, Math.min(FIELD_WIDTH, (cy - r.top - fit.oy) / fit.scale))];
  };
  const drags = useRunDrags({
    scale: fit.scale,
    toField,
    inView: ([x, y]) => {
      const [px, py] = [fit.ox + x * fit.scale, fit.oy + y * fit.scale];
      return px > 18 && py > 18 && px < fit.w - 18 && py < fit.h - 18;
    },
    runners: spots.map((at, i) => ({ at, out: ended(i) && !(i === slot && edit) })),
    picked: slot,
    pick: (i) => i !== slot && onPick(i < 0 ? null : keyOf(i)),
    name: called,
    move: (i) => moveIn(i, stepOf(i)),
    start: (i) => spotAfter(b, i, stepOf(i) - 1),
    aim: (i) => {
      const s = stepAt(b, i, stepOf(i));
      return looking(s) ? [s.tx, s.ty] : undefined;
    },
    locked: why,
    canHold: (i) => !(i === slot && edit) && (ended(i) ? b.slots[i].steps.length > 0 : stepNow(p, men[i]) > 1),
    hold: (i) => show(i, holds(i), true),
    taken: () => [],
    way: (i, dx, dy) => swiped(facing(p, men[i]), dx, dy),
    bunkers: placed,
    save: (i, m, text, dropAim) => {
      const step = stepOf(i);
      const real = toSave(i, step, m);
      change((q) => putMove(q, men[i], step, real, newId, { look: !dropAim, staff }));
      say(text);
    },
    say,
    pinch: (to, first) => {
      const r = wrapEl.current!.getBoundingClientRect();
      const f = { x: to.x - r.left, y: to.y - r.top, d: to.d };
      if (first) pinch.current = { fit, from: f };
      else if (pinch.current) setZoom(pinched(base, pinch.current.fit, pinch.current.from, f));
    },
    busy: () => false,
  });
  const { live, sel } = drags;

  // Keeps the step being worked on in view where there isn't room for them all.
  const numbers = useRef<HTMLDivElement>(null);
  const at = slot < 0 ? 0 : stepOf(slot);
  useEffect(() => {
    numbers.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [picked, at]);

  /** Saves the picked player's step, and readies only them for the next one. */
  const set = () => {
    if (drags.busy) return;
    drags.unselect();
    if (slot < 0) return say('Tap a player first');
    const who = called(slot);
    if (open) {
      onOpen(null);
      return say(edit ? `${who} step ${open.step} saved` : `${who} is on step ${last(slot)}`);
    }
    if (ended(slot)) return say(why(slot)!);
    const k = stepNow(p, men[slot]);
    // A stray or double tap must not add an empty step. Nothing drawn for the breakout is fine: it may have been missed.
    const drew = didIn(p, men[slot], k);
    if (!drew && k > 1) return say(`${who} step ${k - 1} is saved. Draw step ${k} first`);
    change((q) => setStep(q, men[slot], now()));
    say(drew ? `${who} ${k > 1 ? `step ${k}` : 'breakout'} saved` : `${who}: no breakout drawn. Step 2 is next`);
  };

  const px = (n: number) => n / fit.scale;
  /** The picked player's name is in the row below, and nobody needs one before they've moved. */
  const named = (i: number) => showNames && i !== slot && b.slots[i].steps.some((s) => s.path);
  const held = drags.held;
  /** A player's step with whatever a finger is changing right now. */
  const seen = (i: number, k: number): Move => {
    const now = live?.i === i && k === stepOf(i) ? live.move : i === slot && k === at ? drags.next : null;
    return now ? marked(now, spotAfter(b, i, k - 1), facing(p, men[i]), iconR * 2.3) : moveIn(i, k, drawn);
  };
  const arrows = (i: number, k: number) => {
    const m = seen(i, k);
    const from = spotAfter(drawn, i, k - 1);
    // Several shots in one step: the latest is in full, and so is one that's tapped, to see which is which.
    const newest = m.shots.reduce((k, s, n) => (k < 0 || s.a >= m.shots[k].a ? n : k), -1);
    const full = (n: number) => n === newest || (i === slot && sel?.n === n);
    return m.shots.map((s, n) => (
      <Group key={'w' + n} opacity={full(n) ? 1 : 0.35}>
        <WayMark from={shotFrom(m, s, from)} to={[s.tx, s.ty]} still={s.still} />
      </Group>
    ));
  };
  /** With a drag in it, so the steps after it stay joined while a finger moves. */
  const drawn = useMemo(() => (live && live.i === slot && open ? played(putMove(p, men[live.i], open.step, toSave(live.i, open.step, live.move), newId)) : b), [live, p, men, slot, open, b]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Who's drawn over whom: those still in the start box go behind, so nobody waiting there covers someone who ran or is out. */
  const front = (i: number) => (i === slot ? 2 : isOut(i) || live?.i === i || b.slots[i].steps.some((s) => s.path) ? 1 : 0);
  const stack = men.map((_, i) => i).sort((x, y) => front(x) - front(y));
  const drawStep = (i: number, k: number) => {
    const mine = i === slot;
    const full = mine && k === shown;
    const dragged = live?.i === i && k === stepOf(i);
    const m = seen(i, k);
    const from = spotAfter(drawn, i, k - 1);
    const st = stepAt(drawn, i, k);
    return (
      <Group key={i + ':' + k} opacity={full || dragged ? 1 : mine ? 0.35 : 0.5}>
        {m.path.length > 1 && <RunLine path={m.path} color={colors[men[i].team]} picked={full} dash={!!st?.shooting && !st.shots} />}
        {full && looking(st) && <LookLine from={m.path.at(-1) ?? from} to={[st.tx, st.ty]} />}
        {!mine && arrows(i, k)}
      </Group>
    );
  };
  /** The step the picked player's lines show in full. Until they start their next one, that's the last one they did. */
  const shown = slot < 0 ? 0 : open || didIn(p, men[slot], at) || live?.i === slot || drags.next ? at : Math.max(1, ...b.slots[slot].steps.map((s) => s.beat));
  const mine: Move = slot < 0 ? { path: [], shots: [] } : moveIn(slot, at);
  const note = held >= 0 ? `Let go to edit ${called(held)} step ${holds(held)}` : slot < 0 ? '' : edit ? `Editing ${called(slot)} step ${at}` : open ? why(slot) ?? '' : '';
  /** A hold in progress comes before what just happened. */
  const pill = held >= 0 ? note : said || note;
  const orange = edit || held >= 0;
  const count = slot < 0 ? 0 : last(slot);
  const times = slot < 0 ? [] : (p.steps[keyOf(slot)] ?? []).map((t) => (p.cut ? null : t));

  // The Claude app, Safari, and iOS each try to scroll with a finger that moves: this one is Shoot's.
  const shootRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = shootRef.current;
    const keep = (e: TouchEvent) => e.cancelable && e.preventDefault();
    el?.addEventListener('touchstart', keep, { passive: false });
    el?.addEventListener('touchmove', keep, { passive: false });
    return () => {
      el?.removeEventListener('touchstart', keep);
      el?.removeEventListener('touchmove', keep);
    };
  }, []);

  const lit = slot < 0 || !drags.way || drags.way === 'S' ? '' : (drags.way === 'L') === (facing(p, men[slot]) > 0) ? 'up' : 'down';

  return (
    <>
      <div className="field-area">
        <div ref={wrapRef} className={'field-wrap' + (drags.shooting ? ' shooting' : '')} {...drags.field}>
          <FieldView fit={fit} layout={layout} library={library} tags={tags}>
            {men.map((_, i) => (i === slot ? null : b.slots[i].steps.length || live?.i === i ? drawStep(i, live?.i === i ? stepOf(i) : Math.max(...b.slots[i].steps.map((s) => s.beat))) : null))}
            {slot >= 0 && Array.from({ length: open?.edit ? count : at }, (_, k) => drawStep(slot, k + 1))}
            {slot >= 0 && !live && Array.from({ length: count }, (_, k) => {
              const [x, y] = spotAfter(b, slot, k + 1);
              if (k + 1 === at || !stepAt(b, slot, k + 1) || Math.hypot(x - spots[slot][0], y - spots[slot][1]) * fit.scale < 26) return null;
              return (
                <Group key={'n' + k} x={x} y={y}>
                  <Circle radius={px(9)} fill="#fff" stroke={colors[men[slot].team]} strokeWidth={px(2)} />
                  <Label text={String(k + 1)} size={px(12)} color="#1c2016" bold w={px(40)} />
                </Group>
              );
            })}
            {stack.map((i) => {
              const w = men[i];
              const s = states.get(keyOf(i));
              if (!s) return null;
              const [x, y] = live?.i === i ? live.move.path.at(-1) ?? spots[i] : spots[i];
              const upField = teamSide(p, w.team) === 'left' ? 0 : 180;
              const plan = iconPlan(s.face, upField, s.split);
              return <PlayerMark key={keyOf(i)} x={x} y={y} r={iconR} plan={plan} alive={s.alive} color={colors[w.team]} ink={ink[w.team]} number={number(w.team, w.player)} name={named(i) || lost(i) ? `${named(i) || showNames ? called(i) : ''}${lost(i) ? ' ?' : ''}` : undefined} ring={held === i ? EDITING : i === slot ? (edit ? EDITING : PICKED) : undefined} flagged={s.penalties.length > 0} />;
            })}
            {/* Over the circles: after a short run, theirs would hide the arrow. */}
            {slot >= 0 && arrows(slot, shown)}
            {slot >= 0 && !live && !locked(slot) && mine.path.length > 1 && <Circle x={mine.path[0][0]} y={mine.path[0][1]} radius={px(6)} fill="#fff" stroke={colors[men[slot].team]} strokeWidth={px(3)} />}
            {!live && sel?.cross && (
              <Group x={sel.cross[0]} y={sel.cross[1]} scaleX={px(1)} scaleY={px(1)}>
                <Circle radius={15} fill="#dc2626" stroke="#fff" strokeWidth={2} />
                <Line points={[-5, -5, 5, 5]} stroke="#fff" strokeWidth={3} lineCap="round" />
                <Line points={[5, -5, -5, 5]} stroke="#fff" strokeWidth={3} lineCap="round" />
              </Group>
            )}
          </FieldView>
          <span className={'bk-said' + (pill ? ' on' : '') + (pill && pill === note && orange ? ' edit' : '')} role="status">{pill}</span>
        </div>
        {zoom && <QuickButton className="btn bk-fit" onTap={() => setZoom(null)}>Fit field</QuickButton>}
      </div>

      {/* Which step they're on, once there's more than one. */}
      <div className="own-steps" ref={numbers} role="group" aria-label={slot < 0 ? 'Steps' : `${called(slot)}’s steps`} hidden={count < 2}>
        {Array.from({ length: count }, (_, i) => {
          const k = i + 1;
          const t = times[i];
          const isSet = i < times.length;
          return (
            <QuickButton
              key={k}
              className={'bk-moment' + (at === k ? ' on' : '') + (at === k && edit ? ' edit' : '')}
              onTap={() => { drags.unselect(); show(slot, k, edit && k === at); }}
              onHold={isSet || ended(slot) ? () => { drags.unselect(); show(slot, k, true); } : undefined}
              aria-label={`Step ${k}${isSet ? ', set' : ''}${typeof t === 'number' ? ` at ${fmtSecs(t / 1000)}` : ''}`}
            >
              <b>{k}{isSet && <Check size={12} />}</b>
            </QuickButton>
          );
        })}
      </div>

      <QuickButton className="thumb undo" onTap={() => { if (!drags.busy) { drags.unselect(); undo.tap(); } }} disabled={!undo.can} aria-label={`Undo${undo.label ? ': ' + undo.label : ''}`}>
        <b><UndoIcon size={26} /></b>
        Undo
      </QuickButton>
      <button
        ref={shootRef}
        className={'thumb shoot' + (drags.shooting ? ' on' : '')}
        disabled={(over && !edit) || slot < 0}
        {...drags.shoot}
        onPointerDown={(e) => {
          // Only looking at an earlier step: Shoot is for the one they're on.
          if (open && !edit && !ended(slot)) onOpen(null);
          drags.shoot.onPointerDown(e);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => e.detail === 0 && drags.shootTap()}
      >
        {/* Tap for straight. For a side, tap its arrow or swipe that way, as it looks on the field. */}
        <i className={'way' + (lit === 'up' ? ' lit' : '')} data-swipe="-1" aria-hidden="true"><Ic n="up" /></i>
        <b><Ic n="target" /></b>
        Shoot
        <i className={'way' + (lit === 'down' ? ' lit' : '')} data-swipe="1" aria-hidden="true"><Ic n="down" /></i>
      </button>
      <QuickButton className="thumb next set" disabled={(over && !open) || slot < 0} onTap={set}>
        <b><Check size={26} />Set</b>
        <small>{slot < 0 ? '' : open && !edit ? `go to step ${last(slot)}` : at === 1 ? 'breakout' : `step ${at}`}</small>
      </QuickButton>
    </>
  );
}
