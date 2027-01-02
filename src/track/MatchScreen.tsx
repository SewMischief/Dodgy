import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGuidePage } from '../components/Guide';
import { Circle, Line, Arrow } from 'react-konva';
import type { BunkerType, Layout } from '../lib/types';
import { FIELD_LENGTH, FIELD_WIDTH } from '../lib/types';
import { loadLayout, newId } from '../lib/store';
import { useKeep } from '../lib/wouldLose';
import { Sheet, TextPrompt, Toast } from '../components/Sheet';
import { MenuDrop } from '../components/DodgyMenu';
import FieldView, { useFit } from './FieldView';
import type { Breakout, Match, Phase, Player, Point, PenaltyLevel, Side, Team, TeamKey, Tournament, TrackEvent, TrackPrefs } from './types';
import { OUT_CAUSES, PENALTY_LABEL, PENALTY_PULLED, PHASES, POINT_CAUSES } from './types';
import { addBreakouts, keepMatch, loadBreakouts, loadMatch, loadTournaments } from './store';
import { withNames } from './takenOff';
import { PRACTICE_ID } from './liveGame';
import BroadcastFields from './BroadcastFields';
import HoldToTalk from './HoldToTalk';
import { toCheck, type GameNote } from './gameNotes';
import { TeamLogo } from './badges';
import NoteSheet from './NoteSheet';
import { breakoutFromPoint, breakoutTeam, isUprising, sameTeam, UPRISING } from './logic';
import { lastChange, same, unchanged } from './undoLabel';
import { pull, wasOut } from './penalty';
import { clockKey, clockMs, everyoneWatched, gameWatched, momentAt, ord, runClock, setClockMs, setGameWatched, shiftForInsert, slotsIn, toggleWatch, watched, type GameClock } from './watch';
import ClockStrip from './ClockStrip';
import { apart } from './spread';
import { inBox } from './startSpot';
import OwnField, { type Open } from './OwnField';
import PointSteps, { whenOf } from './PointSteps';
import { afterStop, asFilm, beginAt, didIn, dropEvent, endAt, endAtTime, endClock, fromPlan, fromTalk, hitAt, hitRunning, isOwn, nowIn, putMove, sinceStart, stepNow, touchClock, whoChanged, withClock, type Own, type Who } from './ownSteps';
import PlayerMark from './PlayerMark';
import QuickButton from './QuickButton';
import { shortTeam } from './shortTeam';
import { PICKED } from './RunMarks';
import { WAY } from './useRunDrags';
import { useTeamColors } from './useTeamColors';
import { iconName, iconPlan, SPLITS, type Split } from './iconShape';
import { TEAM_COLOR, TEAM_COLOR_HC, atBoxes, beatList, breakoutEvents, dist, lineup, newPoint, other, pkey, score, setResult, sortEvents, stateAt, switchEnds, teamSide, type PlayerState } from './logic';
import { classify, centroid, crossing, thin } from './gestures';
import { bunkerAt, markTarget, runSpot, twoFingers, type PlacedOutline, type Spot } from './select';
import { footprint, typeById } from '../lib/library';
import { StaffSheet } from './TrackHome';
import { hintWords, splitCalls, type Ctx, type VoicePlayer } from './voice';
import BunkerNames from './BunkerNames';
import { loadMine, saveMine, tagsOf, type Mine } from './myNames';
import { NOT_SAVED } from '../lib/notSaved';
import { useUnsaved } from './unsaved';
import { numbered, spokenPlaces, withMine } from './voicePlaces';
import { planTalk, withTalk, type PlanRow } from './voicePlan';
import VoiceCheck, { type Talk } from './VoiceCheck';
import type { TrackScreen } from './screen';
import { GuideLauncher } from '../components/Guide';
import PickPanel from './PickPanel';
import NextLines from './NextLines';
import { nextFives, startsShort, withLines, type Next } from './lines';
import { changePlayer, didAnything, isUnknown } from './unknown';
import { RedoIcon, UndoIcon } from '../components/UndoIcon';
import { Ic } from '../lib/lineIcons';

interface Props {
  id: string;
  library: BunkerType[];
  prefs: TrackPrefs;
  onPrefs: (p: TrackPrefs) => void;
  go: (s: TrackScreen) => void;
  onBack: () => void;
}

type Popover =
  | { kind: 'out'; eventId: string }
  | { kind: 'penalty'; eventId: string }
  | { kind: 'more'; key: string }
  | { kind: 'event'; eventId: string };

interface Gesture {
  id: number;
  type: string;
  mode: 'pending' | 'move' | 'aim' | 'ink';
  key?: string; // player being touched
  pts: number[];
  t0: number;
  sx: number; // screen start
  sy: number;
  shooting: boolean;
  lastX?: number;
  lastY?: number;
  /** A second finger came down before this one moved: a pinch or shooting on the move, whichever the fingers turn out to do. */
  duo?: Gesture;
}

interface RecentStroke {
  pts: number[];
  t: number;
  /** When the stroke moved a player, the move it logged (undone if it turns out to be half of an X). */
  moveId?: string;
  key?: string;
  from?: [number, number];
  /** When the stroke was the selected player's shot, the aim it logged (undone if it turns out to be half of an X). */
  aimId?: string;
  /** The "shot at" memory from before that aim, put back if the aim is undone. */
  aimWas?: { shooter: string; target: string; t: number } | null;
}

export default function MatchScreen({ id, library, prefs, onPrefs, go, onBack }: Props) {
  useGuidePage('match');
  useKeep('scouting');
  const [match, setMatch] = useState<Match | null>(null);
  const [tour, setTour] = useState<Tournament | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  // Our codes, and the names this scout added (SN-B). `naming` = the page where they add them is open.
  const [mine, setMine] = useState<Mine>({});
  const [naming, setNaming] = useState(false);
  useEffect(() => setMine(layout ? loadMine(layout.id) : {}), [layout]);
  const tags = useMemo(() => (prefs.hideBunkerNames ? undefined : tagsOf(layout, mine)), [prefs.hideBunkerNames, layout, mine]);
  const [breakouts, setBreakouts] = useState<Breakout[]>([]);
  const [lid, setLid] = useState<string | undefined>();
  const [pi, setPi] = useState(0); // point index being viewed
  const [cur, setCur] = useState<{ phase: Phase; beat: number }>({ phase: 0, beat: 1 });
  const [past, setPast] = useState<Match[]>([]);
  const [future, setFuture] = useState<Match[]>([]);
  const [pop, setPop] = useState<Popover | null>(null);
  /** `saved`: it says something is saved, so it's never up while something isn't. */
  const [toast, setToast] = useState<{ text: string; saved: boolean } | null>(null);
  const unsaved = useUnsaved();
  const [live, setLive] = useState<{ key?: string; mode: Gesture['mode']; pts: number[]; shooting: boolean } | null>(null);
  const [ink, setInk] = useState<number[][]>([]);
  /** The selected player (tap them): marks drawn anywhere go to them, and the bar shows their actions. */
  const [sel, setSel] = useState<string | null>(null);
  /** In a point where each player has their own steps: the picked player's earlier step on screen, if one is. */
  const [open, setOpen] = useState<Open | null>(null);
  const [coversOpen, setCoversOpen] = useState(false);
  /** True while a thumb holds Shoot: a line from a player is their shot, not a move. */
  const shootRef = useRef(false);
  const [shootOn, setShootOn] = useState(false);
  const [ending, setEnding] = useState<null | { winner: Point['winner']; next?: Next }>(null);
  const [menu, setMenu] = useState(false);
  const [guide, setGuide] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [generalNote, setGeneralNote] = useState<null | 'point' | 'match'>(null);
  const [overOpen, setOverOpen] = useState(false);
  const [pointSheet, setPointSheet] = useState(false);
  // Pick-B: which team's player picker is open (from its name over the roster), and each team's breakout choice.
  const [pickOpen, setPickOpen] = useState<TeamKey | null>(null);
  const [bos, setBos] = useState<Record<TeamKey, string>>({ A: '', B: '' });
  const [note, setNote] = useState<string | null>(null);
  const [staffOpen, setStaffOpen] = useState(false);
  const [wrapRef, baseFit, wrapEl] = useFit();
  const [view, setView] = useState({ z: 1, px: 0, py: 0 });
  const pinch = useRef<null | { pts: Map<number, [number, number]>; d0: number; m0: [number, number]; v0: { z: number; px: number; py: number } }>(null);
  const fitScale = baseFit.scale * view.z;
  const fit = { ...baseFit, scale: fitScale, ox: (baseFit.w - FIELD_LENGTH * fitScale) / 2 + view.px, oy: (baseFit.h - FIELD_WIDTH * fitScale) / 2 + view.py };
  const gestures = useRef(new Map<number, Gesture>());
  const recent = useRef<RecentStroke | null>(null);
  const lastAim = useRef<{ shooter: string; target: string; t: number } | null>(null);
  const lastOut = useRef<{ eventId: string; key: string; t: number } | null>(null);
  const toastTimer = useRef(0);
  const matchRef = useRef<Match | null>(null);
  matchRef.current = match;
  // Voice calls and retellings waiting to be checked (first one shows), and their sound for listening.
  const [talks, setTalks] = useState<Talk[]>([]);
  const [talkOpen, setTalkOpen] = useState(false);
  const [voiceMb, setVoiceMb] = useState(96);
  const sounds = useRef(new Map<string, Blob>());

  const hc = !!prefs.highContrast;

  // ---- Load ----
  useEffect(() => {
    void (async () => {
      const m = await loadMatch(id);
      if (!m) return;
      const t = (await loadTournaments(true, true)).find((x) => x.id === m.tournamentId) ?? null;
      setTour(t && withNames(t, [m]));
      const lid = m.layoutId ?? t?.layoutId;
      setLid(lid);
      const l = lid ? await loadLayout(lid) : undefined;
      if (lid) {
        setLayout(l ?? null);
        setBreakouts(await loadBreakouts(lid));
      }
      setMatch(atBoxes(m, l));
      const last = m.points.length - 1;
      setPi(last);
      const p = m.points[last];
      const bl = beatList(p);
      const end = bl[bl.length - 1] ?? { phase: 0 as Phase, beat: 1 };
      setCur(end);
    })();
  }, [id]);

  // A new point: the player picker closes and each team's breakout choice is that point's own.
  const pointId = match?.points[pi]?.id;
  useEffect(() => {
    const p = match?.points[pi];
    setPickOpen(null);
    setBos({ A: p?.breakoutA ?? '', B: p?.breakoutB ?? '' });
  }, [pointId]);

  // ---- Keep the screen awake while tracking ----
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const ask = async () => {
      try {
        if (nav.wakeLock && document.visibilityState === 'visible') lock = await nav.wakeLock.request('screen');
      } catch {
        /* not supported */
      }
    };
    void ask();
    const onVis = () => void ask();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => {});
    };
  }, []);

  const flash = (text: string, saved = false) => {
    setToast({ text, saved });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  };

  // ---- Changes, saved straight away, with undo ----
  const commit = useCallback((fn: (m: Match) => Match) => {
    const m = matchRef.current;
    if (!m) return;
    const to = fn(m);
    if (unchanged(m, to)) return;
    const next = { ...to, updatedAt: Date.now() };
    setPast((p) => [...p.slice(-80), m]);
    setFuture([]);
    setMatch(next);
    matchRef.current = next;
    void keepMatch(next);
  }, []);

  /** Game over (Plan B step 2): saved on this device first, then this game opens in Review. With no room to save it, Review says so. */
  const gameOver = async () => {
    const m = matchRef.current;
    if (!m) return;
    const next = { ...m, endedAt: Date.now(), updatedAt: Date.now() };
    matchRef.current = next;
    setMatch(next);
    await keepMatch(next);
    setMenu(false);
    go({ name: 'stats', matchId: next.id, tourId: next.tournamentId, ended: true, back: { name: 'match', id: next.id } });
  };

  /** Undo goes back to the player it changes, so nobody has to look for it. */
  const showWho = (to: Match) => {
    const [a, b] = [match?.points[pi], to.points[pi]];
    const w = isOwn(a) && isOwn(b) ? whoChanged(a, b) : undefined;
    if (!w || !isOwn(b)) return;
    if (pkey(w.team, w.player) !== sel) select(pkey(w.team, w.player));
    else if (open && open.step >= stepNow(b, w)) setOpen(null);
  };
  const undo = () => {
    if (!past.length || !match) return;
    // The game clock isn't a logged action, so undo leaves it where it is.
    const prev = withClock(past[past.length - 1], match);
    showWho(prev);
    setPast(past.slice(0, -1));
    setFuture([match, ...future]);
    setMatch(prev);
    matchRef.current = prev;
    void keepMatch({ ...prev, updatedAt: Date.now() });
    if (pi >= prev.points.length) setPi(prev.points.length - 1);
  };
  const redo = () => {
    if (!future.length || !match) return;
    const nxt = withClock(future[0], match);
    showWho(nxt);
    setFuture(future.slice(1));
    setPast([...past, match]);
    setMatch(nxt);
    matchRef.current = nxt;
    void keepMatch({ ...nxt, updatedAt: Date.now() });
    // A point's end again: on to the next point, as the first time.
    if (nxt.points.length > match.points.length) {
      setPointSheet(false);
      setPi(nxt.points.length - 1);
      setCur({ phase: 0, beat: 1 });
    }
  };

  const point = match?.points[pi];
  /** Where a note made right now lands: this point, at the beat on screen. */
  const here = () => {
    const p = matchRef.current?.points[pi];
    // With no team moments, a note is somewhere in the breakout, or after it.
    const at = isOwn(p) && p.started ? { phase: Object.values(p.steps).some((l) => l.length > 1) ? (p.beats[2] ? 2 : 1) : 0, beat: 0 } : cur;
    return { matchId: id, pointId: p?.id ?? '', phase: at.phase, beat: at.beat };
  };
  /** This point, once it's going, if each player has steps of their own in it (every point started since v3.89). */
  const own = isOwn(point) && point.started ? point : undefined;
  const setOwn = (fn: (p: Own) => Own) => setPoint((p) => (isOwn(p) ? fn(p) : p));
  /** Ms since this point began. Undefined from video, or when the clock wasn't running. */
  const since = (at = Date.now()) => {
    const m = matchRef.current;
    const p = m?.points[pi];
    return p && sinceStart(p, m.gameClock, at);
  };
  /** Which step, and part of the point, something tapped now is in. */
  const tapped = (w: Who): Pick<TrackEvent, 'phase' | 'beat' | 't'> => {
    const p = matchRef.current?.points[pi];
    return isOwn(p) ? nowIn(p, w, since()) : { phase: cur.phase, beat: cur.beat };
  };
  const setPoint = (fn: (p: Point) => Point) =>
    commit((m) => {
      const [p, q] = [m.points[pi], fn(m.points[pi])];
      return same(p, q) ? m : { ...m, points: m.points.map((x, i) => (i === pi ? afterStop(p, q) : x)) };
    });
  /** The big game clock's time now, once it has been started (E3: moments are timed only by the game clock). */
  const clockNow = () => (matchRef.current?.gameClock ? clockMs(matchRef.current.gameClock, Date.now()) : undefined);
  /** The clock is saved with the game but kept out of undo: undo is for what was logged. */
  const saveClock = (c: GameClock) => {
    const m = matchRef.current;
    if (!m) return;
    // Stopped, started, or moved during a point: how long things lasted in it isn't known any more.
    const next = { ...m, gameClock: c, points: m.points.map((p) => (isOwn(p) && p.started && !p.done && !p.film ? touchClock(p, m.gameClock, c) : p)) };
    matchRef.current = next;
    setMatch(next);
    void keepMatch(next);
  };
  /** Flicked to a time: fixed live, or rewound; the field follows to the moment going on at that time. */
  const scrubTo = (ms: number) => {
    saveClock(setClockMs(matchRef.current?.gameClock, ms, Date.now()));
    const p = matchRef.current?.points[pi];
    const at = p && !isOwn(p) && momentAt(p, beatList(p), ms);
    if (at && (at.phase !== cur.phase || at.beat !== cur.beat)) {
      setCur(at);
      flash(`Back to ${PHASES[at.phase]}, moment ${at.beat}`);
    }
  };
  const stamp = <P extends Point>(p: P, key: string): P => {
    const t = clockNow();
    return t === undefined || p.film ? p : { ...p, clock: { ...p.clock, [key]: t } };
  };
  // Watch marks are only for older points, with team moments: since v3.92 (Goldy, Dec 28) scouts log whatever they see.
  const watchNow = ord(cur.phase, cur.beat);
  /** Hold a player's circle: watch them from this beat on, or stop (E3). Undo takes it back. */
  const toggleWatchFor = (who?: { team: TeamKey; player: string }) => {
    if (!point) return;
    if (who && everyoneWatched(point, watchNow)) {
      flash('Everyone is watched now. Turn off Watch everyone in the top pill first.');
      return;
    }
    const on = who ? !watched(point, who.team, who.player, watchNow) : !everyoneWatched(point, watchNow);
    setPoint((p) => toggleWatch(p, who, watchNow));
    const pl = who && playerOf(who.team, who.player);
    const name = !who ? 'everyone' : pl ? `${pl.number ? '#' + pl.number + ' ' : ''}${iconName(pl.name, pl.display)}` : 'this player';
    flash(`${on ? 'Watching' : 'Stopped watching'} ${name} from this moment`);
  };
  const addEvents = (evs: TrackEvent[]) => setPoint((p) => ({ ...p, events: [...p.events, ...evs] }));
  const patchEvent = (eid: string, patch: Partial<TrackEvent>) => setPoint((p) => ({ ...p, events: p.events.map((e) => (e.id === eid ? { ...e, ...patch } : e)) }));

  const teamOf = (k: TeamKey): Team | undefined => (match && tour ? tour.teams.find((t) => t.id === (k === 'A' ? match.teamA : match.teamB)) : undefined);
  // Team colors from each team's page; high contrast keeps its own pair.
  const { colors, ink: iconInk } = useTeamColors(hc ? TEAM_COLOR_HC : TEAM_COLOR, teamOf('A') ?? undefined, teamOf('B') ?? undefined, hc);
  const playerOf = (k: TeamKey, pid: string): Player | undefined => teamOf(k)?.players.find((p) => p.id === pid);
  const pname = (k: TeamKey, pid: string) => {
    if (isUnknown(pid)) return 'Unknown player';
    const p = playerOf(k, pid);
    return p ? `${p.number ? `#${p.number} ` : ''}${p.name}` : 'Unknown';
  };
  const pshort = (k: TeamKey, pid: string) => {
    const p = playerOf(k, pid);
    return p ? iconName(p.name, p.display) : '';
  };
  /** Log how a player splits between lanes; one cover per player per beat. */
  const setCover = (st: PlayerState, split: Split | undefined) => {
    // They cover from where they last stopped: with nothing drawn since Set, that's still their last step.
    const { phase, beat } = tapped(st);
    const at = own && beat > 1 && !didIn(own, st, beat) ? { phase: st.lastMove?.phase ?? 0, beat: st.lastMove?.beat ?? 1 } : { phase, beat };
    setPoint((p) => ({
      ...p,
      events: [
        ...p.events.filter((e) => !(e.kind === 'cover' && e.team === st.team && e.player === st.player && e.phase === at.phase && e.beat === at.beat)),
        { id: newId(), ...at, kind: 'cover', team: st.team, player: st.player, x: st.x, y: st.y, split, staff },
      ],
    }));
  };
  const pnum = (k: TeamKey, pid: string) => {
    const p = playerOf(k, pid);
    if (!p) return '?';
    if (p.number) return p.number;
    return p.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  };

  // A new point starts with nobody selected.
  useEffect(() => select(null), [pi]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The moment on screen: where players have steps of their own, everything so far. */
  const moment = isOwn(point) ? { phase: 2 as Phase, beat: 9999 } : cur;
  const states = useMemo(() => (point ? stateAt(point, moment.phase, moment.beat) : new Map<string, PlayerState>()), [point, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Before Start, everyone in their start box, as far apart as they're drawn once it starts. */
  const lined = useMemo(() => new Map([...states].map(([k, s]) => [k, inBox(s.x, point) ? { ...s, y: apart(s.y) } : s])), [states]);
  const before = useMemo(() => (point ? stateAt(point, cur.phase, cur.beat, true) : new Map<string, PlayerState>()), [point, cur]);
  const beatEvents = useMemo(() => (point ? sortEvents(point.events).filter((e) => e.phase === cur.phase && e.beat === cur.beat) : []), [point, cur]);

  // ---- Touch handling on the field ----
  const toField = (cx: number, cy: number): [number, number] => {
    const r = wrapEl.current!.getBoundingClientRect();
    return [(cx - r.left - fit.ox) / fit.scale, (cy - r.top - fit.oy) / fit.scale];
  };
  const iconR = Math.max(2.1, 15 / fit.scale);
  const hitR = Math.max(3.6, 28 / fit.scale);

  const playerAt = (x: number, y: number, map: Map<string, PlayerState> = states, aliveOnly = true, r = hitR): PlayerState | undefined => {
    let best: PlayerState | undefined;
    let bd = r;
    for (const s of map.values()) {
      if (aliveOnly && !s.alive) continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  };

  const clampF = (x: number, y: number): [number, number] => [Math.max(0, Math.min(FIELD_LENGTH, x)), Math.max(0, Math.min(FIELD_WIDTH, y))];
  const staff = prefs.me;

  const logOut = (s: PlayerState, by?: { team: TeamKey; player: string }, at?: [number, number], removeId?: string) => {
    const when = tapped(s);
    const p = matchRef.current?.points[pi];
    const e: TrackEvent = { id: newId(), ...when, kind: 'out', team: s.team, player: s.player, x: at?.[0] ?? s.x, y: at?.[1] ?? s.y, ...(isOwn(p) && hitAt(p, s, when)), by, cause: by ? 'Shot' : undefined, staff };
    setPoint((p) => ({ ...p, events: [...p.events.filter((x) => x.id !== removeId), e] }));
    lastOut.current = { eventId: e.id, key: pkey(s.team, s.player), t: Date.now() };
    // In a new point the Out sheet says it. An X in an older point opens no sheet.
    if (by || !isOwn(p)) flash(`${pname(s.team, s.player)} out${by ? ', shot by ' + pname(by.team, by.player) : ''}`);
    return e;
  };

  const logPenalty = (s: PlayerState) => {
    const e: TrackEvent = { id: newId(), ...tapped(s), kind: 'penalty', team: s.team, player: s.player, x: s.x, y: s.y, level: 'minor', pulled: [], staff };
    addEvents([e]);
    setPop({ kind: 'penalty', eventId: e.id });
  };

  const recentAimAt = (s: PlayerState) => {
    const a = lastAim.current;
    if (a && a.target === pkey(s.team, s.player) && Date.now() - a.t < 15000) {
      const [team, player] = a.shooter.split(':') as [TeamKey, string];
      return { team, player };
    }
    return undefined;
  };

  /** Everyone on the field, for working out whose mark it is. */
  const spots = (): Spot[] => [...states.values()].map((st) => ({ key: pkey(st.team, st.player), x: st.x, y: st.y, alive: st.alive }));
  const selState = sel ? states.get(sel) : undefined;
  const phone = typeof document !== 'undefined' && document.documentElement.classList.contains('phone');
  /** SM-D (Goldy, Dec 28): Scout shows only what's needed right now. Older points, with team moments, keep the controls they were made with. */
  const slim = !!own || !point?.started;
  /** The bunkers' outlines on the field, for "tap a bunker to send the selected player there". */
  const placed = useMemo<PlacedOutline[]>(
    () =>
      (layout?.bunkers ?? []).flatMap((b) => {
        const t = typeById(library, b.typeId);
        if (!t || t.shape === 'startbase') return [];
        return [{ id: b.id, x: b.x, y: b.y, rot: b.rot, flip: b.flip, outline: footprint(t, b.orientation) }];
      }),
    [layout, library],
  );

  /** Log a shot (an aim) from a player toward a spot: at an opponent if it ends on one, else a lane that way. */
  const logAim = (s: PlayerState, to: [number, number]) => {
    if (dist(to[0], to[1], s.x, s.y) < 2) return undefined;
    const [tx, ty] = clampF(to[0], to[1]);
    const id = newId();
    addEvents([{ id, phase: cur.phase, beat: cur.beat, kind: 'aim', team: s.team, player: s.player, x: s.x, y: s.y, tx, ty, staff }]);
    const tgt = playerAt(tx, ty);
    if (tgt && tgt.team !== s.team) lastAim.current = { shooter: pkey(s.team, s.player), target: pkey(tgt.team, tgt.player), t: Date.now() };
    return id;
  };

  /** Send a player straight to a bunker, tucked behind it on the side they came from. */
  const runTo = (s: PlayerState, b: PlacedOutline) => {
    const [x, y] = clampF(...runSpot(b, [s.x, s.y]));
    // Already tucked there: nothing happened.
    if (dist(x, y, s.x, s.y) < 0.5) return;
    addEvents([{ id: newId(), phase: cur.phase, beat: cur.beat, kind: 'move', team: s.team, player: s.player, x, y, path: [s.x, s.y, x, y], staff }]);
    const name = layout?.bunkers.find((x) => x.id === b.id)?.name;
    flash(`${pname(s.team, s.player)} to ${name ?? 'that bunker'}`);
  };

  const select = (key: string | null) => {
    setSel(key);
    setOpen(null);
    setCoversOpen(false);
  };

  /** Finish a stroke drawn with one finger or the Pencil. */
  const finishStroke = (g: Gesture) => {
    const pts = g.pts;
    const n = pts.length;
    const end: [number, number] = [pts[n - 2], pts[n - 1]];
    const now = Date.now();
    const prev = recent.current && now - recent.current.t < 1600 ? recent.current : null;
    const shape = classify(pts);

    // An X: this stroke crosses the one just before it.
    if ((g.mode === 'ink' || g.mode === 'move') && prev && shape === 'line') {
      const c = crossing(prev.pts, pts);
      if (c) {
        // The middle of the X decides who is out, judged from where everyone stood before the X's first stroke
        // dragged anyone: in a bunched start box that first touch often lands on a neighbour (found Dec 16).
        // An X on open field puts out the selected player.
        const moved = prev.moveId && prev.key && prev.from ? { key: prev.key, from: prev.from } : undefined;
        const hit = markTarget(c, spots(), hitR * 1.4, moved);
        const target = hit ? states.get(hit.key) : selState?.alive ? selState : undefined;
        if (target) {
          const at = moved && hit && moved.key === hit.key ? moved.from : undefined;
          // The X's first stroke was a shot by the selected player: that shot never happened.
          if (prev.aimId) lastAim.current = prev.aimWas ?? null;
          recent.current = null;
          setInk([]);
          logOut(target, recentAimAt(target), at, prev.moveId ?? prev.aimId);
          return;
        }
      }
    }

    if (g.mode === 'move' && g.key) {
      const s = states.get(g.key);
      if (!s) return;
      // A star or circle that happened to start on a player is still a star or circle, about whoever is in its middle.
      if (shape === 'star' || shape === 'circle') {
        const [cx, cy] = centroid(pts);
        const hit = markTarget([cx, cy], spots(), hitR * 2);
        const t = hit && states.get(hit.key);
        if (hit && t) {
          recent.current = null;
          if (shape === 'star') logPenalty(t);
          else select(hit.key);
          return;
        }
      }
      const [x, y] = clampF(end[0], end[1]);
      if (dist(x, y, s.x, s.y) < 0.5) return;
      const path = thin([s.x, s.y, ...pts.slice(2)]);
      const e: TrackEvent = { id: newId(), phase: cur.phase, beat: cur.beat, kind: 'move', team: s.team, player: s.player, x, y, path, shooting: g.shooting || undefined, staff };
      addEvents([e]);
      recent.current = { pts, t: now, moveId: e.id, key: g.key, from: [s.x, s.y] };
      return;
    }

    // Holding Shoot: the line is this player's shot.
    if (g.mode === 'aim' && g.key) {
      const s = states.get(g.key);
      if (s) logAim(s, end);
      recent.current = null;
      return;
    }

    // Free drawing (not started on a player).
    const startP = [pts[0], pts[1]] as [number, number];

    // A line from a player just marked out back to the shooter gives shooter credit.
    const lo = lastOut.current;
    if (shape !== 'circle' && lo && now - lo.t < 10000) {
      const victim = point?.events.find((e) => e.id === lo.eventId);
      if (victim && dist(startP[0], startP[1], victim.x, victim.y) < hitR * 1.3) {
        const shooter = playerAt(end[0], end[1]);
        if (shooter && shooter.team !== victim.team) {
          patchEvent(victim.id, { by: { team: shooter.team, player: shooter.player }, cause: 'Shot' });
          lastOut.current = null;
          flash(`Shot by ${pname(shooter.team, shooter.player)}`);
          recent.current = null;
          setInk([]);
          return;
        }
      }
    }

    // A circle round a player selects them; a star over one (or anywhere, with someone selected) is a penalty.
    if (shape === 'circle' || shape === 'star') {
      const [cx, cy] = centroid(pts);
      const hit = markTarget([cx, cy], spots(), hitR * 2);
      const t = hit ? states.get(hit.key) : shape === 'star' && selState?.alive ? selState : undefined;
      if (t) {
        setInk([]);
        recent.current = null;
        if (shape === 'star') logPenalty(t);
        else select(pkey(t.team, t.player));
        return;
      }
    }

    // With a player selected, a line drawn anywhere is their shot (Goldy, Dec 16). It stays on screen briefly:
    // a second stroke across it makes an X instead, and the shot is taken back.
    if (shape === 'line' && selState?.alive) {
      const aimWas = lastAim.current;
      const aimId = logAim(selState, end);
      if (aimId) {
        recent.current = { pts, t: now, aimId, aimWas };
        setInk([pts]);
        window.setTimeout(() => setInk((cur) => (cur[0] === pts ? [] : cur)), 1600);
        return;
      }
    }

    // Keep it on screen briefly: it may be the first half of an X.
    recent.current = { pts, t: now };
    setInk([pts]);
    window.setTimeout(() => setInk((cur) => (cur[0] === pts ? [] : cur)), 1600);
  };

  /** Whether a finger came down on its player's circle, not just near it. */
  const onCircle = (g: Gesture) => {
    const s = g.key ? states.get(g.key) : undefined;
    return !!s && dist(g.pts[0], g.pts[1], s.x, s.y) <= iconR;
  };
  const nowAt = (g: Pick<Gesture, 'sx' | 'sy' | 'lastX' | 'lastY'>): [number, number] => [g.lastX ?? g.sx, g.lastY ?? g.sy];
  /** Two fingers zoom and pan from here on; nothing they did gets logged. */
  const startPinch = (g: Gesture, h: Pick<Gesture, 'id' | 'sx' | 'sy' | 'lastX' | 'lastY'>) => {
    gestures.current.clear();
    setLive(null);
    const [a, b] = [nowAt(g), nowAt(h)];
    pinch.current = { pts: new Map([[g.id, a], [h.id, b]]), d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v0: view };
  };
  /** Settles a finger on a player plus a second one, once it's clear what they're doing (or `done`: one lifted). */
  const settleDuo = (g: Gesture, done = false) => {
    const h = g.duo!;
    const what = twoFingers([g.sx, g.sy], nowAt(g), [h.sx, h.sy], nowAt(h), done);
    if (what === 'pinch') startPinch(g, h);
    else if (what === 'run') {
      g.duo = undefined;
      g.shooting = true;
      g.mode = 'move';
    }
    return what;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!point?.started || point.done) return;
    // While an Apple Pencil is down, touches are the hand holding it: only the Pencil counts. A palm that landed first is dropped.
    if (e.pointerType === 'touch' && [...gestures.current.values()].some((g) => g.type === 'pen')) return;
    if (e.pointerType === 'pen') {
      gestures.current.clear();
      pinch.current = null;
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (pinch.current) return;
    const [x, y] = toField(e.clientX, e.clientY);
    // Two fingers on open field: zoom and pan.
    for (const g of gestures.current.values()) {
      if (g.mode === 'ink' && g.type !== 'second' && e.pointerType === 'touch') {
        startPinch(g, { id: e.pointerId, sx: e.clientX, sy: e.clientY });
        return;
      }
    }
    // A second finger while dragging a player means they moved while shooting.
    for (const g of gestures.current.values()) {
      if (g.key && (g.mode === 'pending' || g.mode === 'move')) {
        const second: Gesture = { id: e.pointerId, type: 'second', mode: 'pending', pts: [], t0: Date.now(), sx: e.clientX, sy: e.clientY, shooting: true };
        if (g.mode === 'pending' && e.pointerType === 'touch') {
          // Only near the player, not on them: that's a pinch. On them, what the fingers do next decides.
          if (!onCircle(g)) return startPinch(g, second);
          g.duo = second;
          gestures.current.set(e.pointerId, second);
          return;
        }
        g.shooting = true;
        g.mode = 'move';
        gestures.current.set(e.pointerId, second);
        setLive((l) => (l ? { ...l, shooting: true, mode: 'move' } : l));
        return;
      }
    }
    const hit = playerAt(x, y);
    // Holding Shoot: a line from a player (or from anywhere, with someone selected) is a shot.
    // Otherwise touching a player and dragging always moves them (Goldy, Dec 16).
    const shooter = shootRef.current ? (hit ?? (selState?.alive ? selState : undefined)) : undefined;
    const who = shooter ?? hit;
    const key = who ? pkey(who.team, who.player) : undefined;
    const g: Gesture = { id: e.pointerId, type: e.pointerType, mode: shooter ? 'aim' : hit ? 'pending' : 'ink', key, pts: [x, y], t0: Date.now(), sx: e.clientX, sy: e.clientY, shooting: false };
    gestures.current.set(e.pointerId, g);
    setLive({ key, mode: g.mode, pts: g.pts.slice(), shooting: false });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const pc = pinch.current;
    if (pc && pc.pts.has(e.pointerId)) {
      pc.pts.set(e.pointerId, [e.clientX, e.clientY]);
      const [a, b] = [...pc.pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const z = Math.min(5, Math.max(1, (pc.v0.z * d) / pc.d0));
      // Keep the spot between the fingers under the fingers.
      const r = wrapEl.current!.getBoundingClientRect();
      const s0 = baseFit.scale * pc.v0.z;
      const s1 = baseFit.scale * z;
      const ox0 = (baseFit.w - FIELD_LENGTH * s0) / 2 + pc.v0.px;
      const oy0 = (baseFit.h - FIELD_WIDTH * s0) / 2 + pc.v0.py;
      const fx = (pc.m0[0] - r.left - ox0) / s0;
      const fy = (pc.m0[1] - r.top - oy0) / s0;
      const ox1 = m[0] - r.left - fx * s1;
      const oy1 = m[1] - r.top - fy * s1;
      setView(z === 1 ? { z: 1, px: 0, py: 0 } : { z, px: ox1 - (baseFit.w - FIELD_LENGTH * s1) / 2, py: oy1 - (baseFit.h - FIELD_WIDTH * s1) / 2 });
      return;
    }
    const g = gestures.current.get(e.pointerId);
    if (g) {
      g.lastX = e.clientX;
      g.lastY = e.clientY;
    }
    if (g?.type === 'second') {
      for (const o of gestures.current.values()) if (o.duo === g) return void settleDuo(o);
    }
    if (!g || g.type === 'second') return;
    const [x, y] = toField(e.clientX, e.clientY);
    const n = g.pts.length;
    if (Math.hypot(x - g.pts[n - 2], y - g.pts[n - 1]) < 0.25) return;
    g.pts.push(x, y);
    if (g.duo) {
      if (settleDuo(g) !== 'run') return;
    } else if (g.mode === 'pending' && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 9) g.mode = 'move';
    setLive({ key: g.key, mode: g.mode, pts: g.pts.slice(), shooting: g.shooting });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (pinch.current?.pts.has(e.pointerId)) {
      pinch.current = null;
      return;
    }
    const g = gestures.current.get(e.pointerId);
    // Two fingers that never settled: lifting either one decides. Unclear means nothing is logged.
    const duo = g && [...gestures.current.values()].find((o) => o.duo && (o === g || o.duo === g));
    if (duo && settleDuo(duo, true) !== 'run') {
      const still = !pinch.current && duo !== g && dist(...nowAt(g), g.sx, g.sy) <= 9;
      pinch.current = null;
      if (still) {
        // The second finger only brushed the screen: the first one carries on as if alone.
        duo.duo = undefined;
        gestures.current.delete(e.pointerId);
      } else {
        gestures.current.clear();
        setLive(null);
      }
      return;
    }
    gestures.current.delete(e.pointerId);
    if (!g || g.type === 'second') return;
    // Drop any helper finger too.
    for (const [k, o] of gestures.current) if (o.type === 'second') gestures.current.delete(k);
    setLive(null);
    if (e.type === 'pointercancel') return;
    if (g.mode === 'pending') {
      // With someone selected, a tap on a bunker sends them there, unless it's on a player's own circle.
      const b = selState?.alive && !onCircle(g) ? bunkerAt(g.pts[0], g.pts[1], placed) : undefined;
      if (b && selState) return runTo(selState, b);
      // A tap on a player selects them (or unselects them, if they already were).
      if (g.key) select(sel === g.key ? null : g.key);
      return;
    }
    if (g.mode === 'ink' && g.pts.length <= 4) {
      // A tap with someone selected: on a bunker sends them there; on open field unselects them.
      const b = bunkerAt(g.pts[0], g.pts[1], placed);
      if (b && selState?.alive) runTo(selState, b);
      else select(null);
      return;
    }
    finishStroke(g);
  };

  // ---- Beats ----
  const maxBeat = (p: Point, ph: Phase) => Math.max(p.beats[ph], ...p.events.filter((e) => e.phase === ph).map((e) => e.beat), ph === cur.phase ? cur.beat : 0);
  const goPhase = (ph: Phase) => {
    if (!point) return;
    const mb = maxBeat(point, ph);
    if (mb === 0) {
      setPoint((p) => {
        const beats = [...p.beats] as Point['beats'];
        beats[ph] = 1;
        return stamp({ ...p, beats }, clockKey(ph, 1));
      });
    }
    setCur({ phase: ph, beat: Math.max(1, mb) });
  };
  const nextBeat = () => {
    if (!point) return;
    const mb = maxBeat(point, cur.phase);
    // After a rewind: the clock sits before the next moment, so a new moment is slotted in here, in time order.
    const t = clockNow();
    if (cur.beat < mb && slotsIn(point, cur.phase, cur.beat, t)) {
      const nb = cur.beat + 1;
      setPoint((p) => {
        const beats = [...p.beats] as Point['beats'];
        beats[cur.phase] = maxBeat(p, cur.phase) + 1;
        const shifted = shiftForInsert(p, cur.phase, nb, t);
        return { ...shifted, beats, events: p.events.map((e) => (e.phase === cur.phase && e.beat >= nb ? { ...e, beat: e.beat + 1 } : e)) };
      });
      setCur({ ...cur, beat: nb });
      flash(`New moment slotted in at ${fmtMs(t!)}`);
      return;
    }
    if (cur.beat < mb) {
      setCur({ ...cur, beat: cur.beat + 1 });
      return;
    }
    const nb = cur.beat + 1;
    setPoint((p) => {
      const beats = [...p.beats] as Point['beats'];
      beats[cur.phase] = Math.max(beats[cur.phase], nb);
      return stamp({ ...p, beats }, clockKey(cur.phase, nb));
    });
    setCur({ ...cur, beat: nb });
  };
  const prevBeat = () => {
    if (cur.beat > 1) setCur({ ...cur, beat: cur.beat - 1 });
    else if (cur.phase > 0 && point) {
      const ph = (cur.phase - 1) as Phase;
      setCur({ phase: ph, beat: Math.max(1, maxBeat(point, ph)) });
    }
  };
  /** Squeeze a missed beat in before the current one: everything from here on moves one beat later. */
  const insertBeat = () => {
    setPoint((p) => {
      const beats = [...p.beats] as Point['beats'];
      beats[cur.phase] = maxBeat(p, cur.phase) + 1;
      const shifted = shiftForInsert(p, cur.phase, cur.beat);
      return { ...shifted, beats, events: p.events.map((e) => (e.phase === cur.phase && e.beat >= cur.beat ? { ...e, beat: e.beat + 1 } : e)) };
    });
    flash('Empty moment added here. Later actions moved one moment on.');
  };

  // ---- Points ----
  const startPoint = (bA?: string, bB?: string) => {
    // The game clock runs on its own from the first point (Goldy: "Adjustable, but still runs auto").
    // Live, it's running for every start: the real one is. From video nobody can say what time it was.
    const m = matchRef.current;
    if (!m?.film && m?.gameClock?.at === undefined) saveClock(runClock(m?.gameClock, true, Date.now()));
    setPoint((p) => {
      let events = p.events.filter((e) => !e.fromBreakout);
      // A point scouted in team moments before v3.89, and started over, keeps them: they aren't anyone's own steps.
      const own = isOwn(p) || !events.length;
      const add = (k: TeamKey, bid?: string) => {
        const b = breakouts.find((x) => x.id === bid);
        if (!b) return;
        // Someone already drawn (the point was started before) stays as they are.
        const has = (e: TrackEvent) => events.some((o) => o.team === k && o.player === e.player && o.beat === 1);
        const planned = breakoutEvents(b, k, teamSide(p, k), lineup(p, k), staff);
        events = [...events, ...(own ? fromPlan(p, planned).filter((e) => !has(e)) : planned)];
      };
      add('A', bA);
      add('B', bB);
      if (!own) return stamp({ ...p, started: true, breakoutA: bA, breakoutB: bB, events }, clockKey(0, 1));
      // Everyone runs the breakout at once; after it, each player has steps of their own (Goldy, Dec 27).
      // A mark on a point nobody has scouted only came along from Watch everyone, before v3.92.
      const next: Own = { ...p, started: true, breakoutA: bA, breakoutB: bB, events, steps: p.steps ?? {}, film: m?.film || undefined, watch: isOwn(p) ? p.watch?.map((w) => (w.from <= ord(0, 1) ? { ...w, from: 0 } : w)) : undefined };
      return beginAt(next.clock ? next : stamp(next, clockKey(0, 1)), Date.now());
    });
    setCur({ phase: 0, beat: 1 });
  };

  /** Live, or from video. A point under way that turns out to be from video loses its times; to live, from the next one. */
  const setFilm = (film: boolean) => {
    if (film === !!match?.film && match?.film !== undefined && !(own && !own.done && film !== !!own.film)) return;
    commit((m) => ({ ...m, film, points: m.points.map((p, i) => (i === pi && film && isOwn(p) && p.started && !p.done ? asFilm(p) : p)) }));
    if (own && !own.done) flash(film ? 'From video: no times in this point' : 'Live, from the next point on');
  };

  /** `next`: who's on for the next point. A team that isn't in it gets picked there. */
  const endPoint = (winner: Point['winner'], cause?: string, next: Next | 'same' = 'same', i = pi) => {
    commit((m) => {
      // The point's end is stamped once (a changed result later keeps the real end).
      const p = m.points[i];
      let m2 = setResult(m, i, { ...endAtTime(endClock(p, clockNow()), Date.now()), winner, cause, done: true });
      const pts = m2.points;
      if (i === m.points.length - 1) {
        const prev = pts[i];
        const np = next === 'same' ? newPoint(m2, prev) : withLines(newPoint(m2), next);
        // Penalties that carry over: start short.
        np.shortA = startsShort(prev, 'A') || undefined;
        np.shortB = startsShort(prev, 'B') || undefined;
        if (np.shortA) np.lineupA = np.lineupA.slice(0, Math.max(0, 5 - np.shortA));
        if (np.shortB) np.lineupB = np.lineupB.slice(0, Math.max(0, 5 - np.shortB));
        m2 = { ...m2, points: [...pts, np] };
      }
      return m2;
    });
    if (match && i === match.points.length - 1) {
      setPi(i + 1);
      setCur({ phase: 0, beat: 1 });
    }
    setEnding(null);
  };

  // ---- Voice (Goldy's pick Voice-C: the phone listens offline) ----
  /** Names that may be said in this point: its players, the field's bunkers, both teams. */
  const voiceCtx = (p: Point, selKey?: string): Ctx => {
    const players: VoicePlayer[] = (['A', 'B'] as TeamKey[]).flatMap((k) =>
      lineup(p, k).map((pid) => {
        const pl = playerOf(k, pid);
        return { team: k, player: pid, number: pl?.number ?? '', name: pl?.name ?? '', alive: true, side: teamSide(p, k) };
      }),
    );
    const names = { A: teamOf('A')?.name ?? 'team a', B: teamOf('B')?.name ?? 'team b' };
    const us = isUprising(names.A) ? 'A' : isUprising(names.B) ? 'B' : undefined;
    return { players, places: withMine(spokenPlaces(layout, library), layout, mine), teamNames: names, us, who: players.find((v) => pkey(v.team, v.player) === selKey) };
  };
  // Game notes have no point: their hints and splitting use the latest point's players.
  const talkPoint = (t: Talk) => {
    const pts = matchRef.current?.points ?? [];
    return t.general === 'match' ? [...pts].reverse().find((p) => p.started) ?? pts[pts.length - 1] : pts.find((p) => p.id === t.note.pointId);
  };
  const linesOf = (t: Talk, words?: string) => (words ? splitCalls(words, voiceCtx(talkPoint(t) ?? (point as Point), t.selKey)) : []);
  /** What a line without a point's number becomes, where that isn't plain. */
  const talkTip = (t: Talk) => {
    const n = match?.points.findIndex((p) => p.id === t.note.pointId) ?? -1;
    if (t.general !== 'match' && match?.points[n]?.started) return undefined;
    return `${t.general === 'match' ? '' : `Point ${n + 1} hasn’t started, so these stay notes. `}Say “point 3, …” to fix something in a point.`;
  };
  /** What the lines would do, point by point. `ticked`: the ones the person left on. */
  const talkPlan = (t: Talk, lines: string[], ticked?: boolean) =>
    planTalk(lines, matchRef.current?.points ?? [], {
      staff,
      pname,
      teamName: (k) => teamOf(k)?.name ?? k,
      general: !!t.general || t.mode === 'retell',
      placeName: placeNameAt,
      ticked,
      about: t.general === 'match' ? undefined : t.note.pointId,
      at: t.mode === 'live' ? { phase: t.note.phase as Phase, beat: t.note.beat } : undefined,
      ctx: (p, own) => voiceCtx(p, own ? t.selKey : undefined),
    });
  /** A bunker's spoken name at a spot, for "not the snake" in a fix label. */
  const placeNameAt = (x: number, y: number) => {
    let best: { name: string; d: number } | undefined;
    for (const pl of spokenPlaces(layout, library)) {
      if (pl.as) continue; // slang is heard, never shown
      const d = Math.hypot(pl.x - x, pl.y - y);
      if (d < 6 && (!best || d < best.d || (d === best.d && pl.name.length > best.name.length))) best = { name: pl.name, d };
    }
    const names = best && spokenPlaces(layout, library).filter((pl) => !pl.as && Math.hypot(pl.x - x, pl.y - y) === best!.d).map((pl) => pl.name);
    return names && numbered([best!.name, ...names]);
  };
  const patchTalk = (noteId: string, patch: Partial<Talk>) => setTalks((ts) => ts.map((t) => (t.note.id === noteId ? { ...t, ...patch } : t)));
  const listenTo = async (t: Talk) => {
    const blob = sounds.current.get(t.note.id);
    if (!blob) return patchTalk(t.note.id, { state: 'failed', error: 'recording missing' });
    try {
      const v = await import('./listen');
      if (!(await v.voiceOnPhone())) {
        setVoiceMb(await v.voiceSizeMb());
        return patchTalk(t.note.id, { state: 'need-model' });
      }
      patchTalk(t.note.id, { state: 'listening' });
      const p = talkPoint(t);
      const heard = await v.hear(blob, p ? hintWords(voiceCtx(p)) : []);
      if (!sounds.current.has(t.note.id)) return; // closed while listening: the clip stays as a note
      patchTalk(t.note.id, { state: 'heard', lines: linesOf(t, heard.text), secs: heard.ms / 1000 });
      const { patchNote } = await import('./gameNotesStore');
      await patchNote(t.note.id, { heard: heard.text || undefined, text: heard.text || undefined });
    } catch (e) {
      patchTalk(t.note.id, { state: 'failed', error: String((e as Error)?.message ?? e) });
    }
  };
  const getVoiceModel = async (t: Talk) => {
    const v = await import('./listen');
    patchTalk(t.note.id, { state: 'getting', progress: [0, voiceMb * 1e6] });
    try {
      await v.loadVoice((got, total) => patchTalk(t.note.id, { progress: [got, total] }));
      for (const x of talks) void listenTo(x.note.id === t.note.id ? t : x);
    } catch (e) {
      patchTalk(t.note.id, { state: 'failed', error: String((e as Error)?.message ?? e) });
    }
  };
  const endTalk = async (t: Talk, lines: string[]) => {
    sounds.current.delete(t.note.id);
    setTalks((ts) => ts.filter((x) => x.note.id !== t.note.id));
    setTalkOpen(talks.length > 1);
    const text = lines.map((l) => l.trim()).filter(Boolean).join('\n');
    const { patchNote } = await import('./gameNotesStore');
    await patchNote(t.note.id, { text: text || undefined, check: undefined });
  };
  /**
   * Saves the ticked lines in one step (one Undo takes them all back). Calls only add; a fix to something already
   * saved happens only when the person ticked that line.
   */
  const addTalk = (t: Talk, lines: string[], picked: string[]) => {
    const { rows, parts } = talkPlan(t, picked, true);
    // What was said happened by the time they were talking. After the clock was touched, that isn't known.
    const c = matchRef.current?.gameClock;
    const live = t.mode === 'live' ? t.note.pointId : undefined;
    const at = live === point?.id && c?.at !== undefined && c.at <= t.note.at ? since(t.note.at) : undefined;
    commit((m) => withTalk(m, parts, { live, t: at }));
    const here0 = parts.find((x) => x.pid === point?.id);
    if (here0 && t.mode === 'live' && !own) setCur(here0.plan.end);
    // A point still going asks how it ended, as a tap would.
    if (here0?.plan.winner && !point?.done) setEnding({ winner: here0.plan.winner });
    const n = (s: PlanRow['status']) => rows.filter((r) => r.status === s).length;
    const did = [n('add') && `Added ${n('add')}`, n('fix') && `changed ${n('fix')}`].filter(Boolean).join(', ');
    flash(did || 'Notes saved', !did);
    void endTalk(t, lines);
  };
  /** A note as a talk to check. Its calls wait for that, also when the game is left first. */
  const talkOf = (n: GameNote): Talk => {
    const t: Talk = { note: n, mode: n.general ? 'retell' : 'live', general: n.general, state: 'listening', selKey: n.check?.sel };
    const words = n.text ?? n.heard;
    return words ? { ...t, state: 'heard', lines: linesOf(t, words) } : t;
  };
  /** A typed general note goes through the same check, so fixes in it are offered too. */
  const typedNote = (n: GameNote) => {
    if (!n.check) return flash('Saved', true);
    setTalks((ts) => [...ts, talkOf(n)]);
    setTalkOpen(true);
  };
  // Calls nobody checked before leaving the game wait again.
  const opened = !!match;
  useEffect(() => {
    if (!opened) return;
    void import('./gameNotesStore').then(async (s) => {
      const back = toCheck(await s.listNotes(), id).map(talkOf);
      setTalks((ts) => [...back.filter((t) => !ts.some((x) => x.note.id === t.note.id)), ...ts]);
      for (const t of back.filter((x) => x.state === 'listening')) {
        // A recording that can't be read is left out here, and says so on the Check list.
        const sound = await s.clipAudio(t.note.id).then(async (audio) => audio && (await fetch(audio)).blob()).catch(() => undefined);
        if (sound) sounds.current.set(t.note.id, sound);
        void listenTo(t);
      }
    });
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

  // When every player on one side is out, ask who won the point (once per point, so a dismissed ask stays away).
  const askedEnd = useRef<string | null>(null);
  useEffect(() => {
    // Wait until any open player menu is closed, so "who shot them?" can be answered first.
    if (!point?.started || point.done || pop || askedEnd.current === point.id) return;
    const gone = (['A', 'B'] as TeamKey[]).find((k) => {
      const ids = lineup(point, k);
      return ids.length > 0 && ids.every((pid) => !states.get(pkey(k, pid))?.alive);
    });
    if (gone) {
      askedEnd.current = point.id;
      setEnding({ winner: other(gone) });
    }
  }, [point, states, pop]);

  if (!match || !point) return <div className="loading">Loading match…</div>;

  const s = score(match, pi);
  const final = score(match);
  /** The point that was started and never got its result, if any. */
  const going = match.points.findIndex((p) => p.started && !p.done);
  const tA = teamOf('A');
  const tB = teamOf('B');
  const bl = beatList(point);
  // Our team: the one marked ours, or else Seattle Uprising by name.
  const ourKey: TeamKey | undefined = tA?.ours ? 'A' : tB?.ours ? 'B' : isUprising(tA?.name) ? 'A' : isUprising(tB?.name) ? 'B' : undefined;
  const me = prefs.staff.find((x) => x.id === prefs.me);

  const popPlayer = pop && pop.kind === 'more' ? states.get(pop.key) : undefined;
  const popEvent = pop && (pop.kind === 'out' || pop.kind === 'penalty' || pop.kind === 'event') ? point.events.find((e) => e.id === pop.eventId) : undefined;

  // Each team picks from its own breakouts (no team on a breakout = Seattle Uprising).
  const breakoutsFor = (k: TeamKey) => breakouts.filter((b) => sameTeam(breakoutTeam(b), teamOf(k)?.name) || (k === ourKey && !b.team));
  // Each team's players stand on the side of the field they started on this point.
  const leftK: TeamKey = point.sideA === 'left' ? 'A' : 'B';
  const teamCol = (k: TeamKey, side: 'left' | 'right') => (
    <aside className={'team-col ' + side}>
      {/* Tap the name to pick who is on (Pick-B); it folds back here after Done. */}
      <button className={'team-col-name pick-btn' + (pickOpen === k ? ' open' : '')} style={{ borderColor: colors[k] }} onClick={() => setPickOpen(pickOpen === k ? null : k)} aria-expanded={pickOpen === k}>
        <TeamLogo name={teamOf(k)?.name ?? ''} size={34} />
        <span className="tc-name">
          <span>{slim ? shortTeam(teamOf(k)?.name ?? 'Team ' + k) : teamOf(k)?.name ?? 'Team ' + k}</span> {!slim && <Ic n={pickOpen === k ? 'up' : 'down'} />}
        </span>
        <b className="tc-score">{final[k]}</b>
      </button>
      {!point.started && lineup(point, k).length === 0 && <QuickButton className="btn pick-hint" onTap={() => setPickOpen(k)}>Pick players</QuickButton>}
      {lineup(point, k).map((pid) => {
        const st = states.get(pkey(k, pid));
        const w = !slim && watched(point, k, pid, watchNow);
        return (
          <QuickButton
            key={pid}
            className={'tchip' + (st?.alive ? '' : ' dead') + (sel === pkey(k, pid) ? ' selected' : '') + (w ? ' watched' : '')}
            onTap={() => select(sel === pkey(k, pid) ? null : pkey(k, pid))}
            onHold={slim ? undefined : () => toggleWatchFor({ team: k, player: pid })}
          >
            <span className={'pchip' + (isUnknown(pid) ? ' unk' : '')} style={isUnknown(pid) ? undefined : { borderColor: colors[k] }}>
              {pnum(k, pid)}
            </span>
            {!prefs.hideNames && <span className="tchip-name">{pshort(k, pid)}</span>}
            {w && <span className="watch-eye" aria-label="watched"><Ic n="eye" /></span>}
          </QuickButton>
        );
      })}
    </aside>
  );
  // How many are watched at this beat, for the top pill.
  const watchNote = slim ? '' : everyoneWatched(point, watchNow)
    ? 'everyone'
    : (() => {
        const n = (['A', 'B'] as TeamKey[]).reduce((t, k) => t + lineup(point, k).filter((pid) => watched(point, k, pid, watchNow)).length, 0);
        return n ? `watching ${n}` : '';
      })();
  const undoLabel = lastChange(past[past.length - 1], match, pi, (e) => describe(e, pname));
  // Talk lands on this point and beat, and on the selected player if there is one.
  const talkWhere = () => ({ ...here(), who: selState ? pname(selState.team, selState.player) : undefined });
  const talkSaved = (n: GameNote, sound: Blob) => {
    sounds.current.set(n.id, sound);
    const t = talkOf(n);
    setTalks((ts) => [...ts, t]);
    if (t.mode === 'retell') setTalkOpen(true);
    void listenTo(t);
  };
  const outAndPenalty = selState && (
    <>
        {selState.alive ? (
          <QuickButton
            className="btn sel-out"
            onTap={() => {
              const e = logOut(selState, recentAimAt(selState));
              setPop({ kind: 'out', eventId: e.id });
            }}
          >
            Out
          </QuickButton>
        ) : (
          <QuickButton
            className="btn"
            onTap={() => {
              const oid = selState.outEvent?.id;
              setPoint((p) => ({ ...p, events: p.events.filter((x) => x.id !== oid) }));
            }}
          >
            Back in
          </QuickButton>
        )}
        <QuickButton className="btn sel-pen" onTap={() => logPenalty(selState)}>
          Penalty
        </QuickButton>
    </>
  );
  const bar = selState && (
    <div className="sel-bar" role="toolbar" aria-label={`${pname(selState.team, selState.player)} selected`}>
      {coversOpen && selState.alive && (
        <div className="sel-covers">
          <span className="muted small">Covers (until they move)</span>
          {SPLITS.map((o) => (
            <QuickButton
              key={o.label}
              className={'btn seg small-btn' + (selState.split === o.v ? ' on' : '')}
              onTap={() => {
                if (selState.split !== o.v) setCover(selState, o.v);
                setCoversOpen(false);
              }}
            >
              {o.label}
            </QuickButton>
          ))}
        </div>
      )}
      <div className="sel-row">
        <span className="sel-name">
          <span className="team-dot" style={{ background: colors[selState.team] }} />
          <span>{pname(selState.team, selState.player)}</span>
        </span>
        {outAndPenalty}
        {selState.alive && (
          <QuickButton className={'btn' + (coversOpen ? ' on' : '')} onTap={() => setCoversOpen((o) => !o)}>
            Covers <Ic n="down" />
          </QuickButton>
        )}
        {(() => {
          // E3: watch this player from this moment on (the same as holding their circle).
          const on = watched(point, selState.team, selState.player, watchNow);
          return (
            <QuickButton className={'btn sel-watch' + (on ? ' on' : '')} onTap={() => toggleWatchFor({ team: selState.team, player: selState.player })}>
              <Ic n="eye" /> {on ? 'Watching' : 'Watch'}
            </QuickButton>
          );
        })()}
        <HoldToTalk where={talkWhere} sel={sel} onSaved={talkSaved} onError={flash} label="Talk" />
        <QuickButton className="btn" onTap={() => setPop({ kind: 'more', key: pkey(selState.team, selState.player) })}>
          More…
        </QuickButton>
        <QuickButton className="btn sel-x" onTap={() => select(null)} aria-label="Unselect">
          <Ic n="cross" />
        </QuickButton>
      </div>
    </div>
  );

  // ---- What the match menu does: SM-D1 ----
  const reopen = () => commit((m) => ({ ...m, endedAt: undefined }));
  const timeouts = (k: TeamKey) => (k === 'A' ? match.timeoutsA : match.timeoutsB);
  const addTimeout = (k: TeamKey) => commit((m) => (k === 'A' ? { ...m, timeoutsA: m.timeoutsA + 1 } : { ...m, timeoutsB: m.timeoutsB + 1 }));
  const openStats = () => go({ name: 'stats', matchId: match.id, back: { name: 'match', id: match.id } });
  const saveBoth = () => {
    // Each team's breakout this point, saved under that team's name for this layout.
    const made = (['A', 'B'] as TeamKey[])
      .map((k) => {
        const tm = teamOf(k);
        const tname = tm?.name?.trim() || (k === ourKey ? UPRISING : 'Team ' + k);
        return breakoutFromPoint(point, k, tname, lid!, `${tname} · point ${pi + 1}${match.label ? ' · ' + match.label : ''}`);
      })
      .filter((b): b is Breakout => !!b);
    if (!made.length) {
      flash('No breakout moves logged yet this point.');
      return;
    }
    setBreakouts([...breakouts, ...made]);
    void addBreakouts(lid!, made);
    setMenu(false);
    flash(`Saved: ${made.map(breakoutTeam).join(' and ')}${isOwn(point) ? ', runs only' : ''}`, true);
  };
  const backToPicking = () => {
    setPoint((p) => {
      const events = p.events.filter((e) => !e.fromBreakout);
      // Nothing scouted yet: the clock starts over with the next Start. Else the real start isn't known any more.
      return { ...p, started: false, events, ...(isOwn(p) && (events.length || Object.keys(p.steps).length ? { cut: true, stopped: undefined } : { steps: undefined, clock: undefined, began: undefined, cut: undefined, stopped: undefined })) };
    });
    setMenu(false);
  };
  /** Only games with older points have the button for marking the whole game watched. */
  const older = match.points.some((p) => p.started && !isOwn(p));

  const wonButtons = (ourKey ? [ourKey, other(ourKey)] : (['A', 'B'] as TeamKey[])).map((k) => (
    <QuickButton key={k} className={'btn won-' + (k === ourKey ? 'us' : 'them')} style={{ borderColor: colors[k] }} onTap={() => setEnding({ winner: k })}>
      {slim && <TeamLogo name={teamOf(k)?.name ?? ''} size={26} />}
      <span>{slim ? shortTeam(teamOf(k)?.name ?? k) + ' won' : ourKey ? (k === ourKey ? 'We won' : 'They won') : `${teamOf(k)?.name ?? k} won`}</span>
    </QuickButton>
  ));
  /** Whole lines for the next point, offered once a team has run another five. Until then, the two Save buttons do it all. */
  const lineTeams = ending && pi === match.points.length - 1
    ? (ourKey ? [ourKey, other(ourKey)] : (['A', 'B'] as TeamKey[])).map((k) => ({ k, name: shortTeam(teamOf(k)?.name ?? k), color: colors[k], fives: nextFives(match, pi, k, (teamOf(k)?.players ?? []).flatMap((x) => (x.off ? [] : [x.id]))) }))
    : [];
  const offered = lineTeams.some((t) => t.fives.before.length > 0);
  const unpicked = lineTeams.filter((t) => !ending?.next?.[t.k]);
  const linesPicked = offered && unpicked.length < lineTeams.length;
  /** One row that's always the same height, so the field never changes size under a finger. */
  const slimRow = !own ? (
    <div className="slim-row film-ask">
      <span>Scouting</span>
      <FilmChoice film={match.film} onFilm={setFilm} />
    </div>
  ) : (
    <div className="slim-row" role="toolbar" aria-label={selState && !own.done ? `${pname(selState.team, selState.player)} selected` : 'Who won the point'}>
      {own.done ? (
        <span className="muted small">This point is over. Tap Point {pi + 1} at the top to change it.</span>
      ) : selState ? (
        <>
          <span className="sel-name">
            <span className="team-dot" style={{ background: colors[selState.team] }} />
            <span>{pname(selState.team, selState.player)}</span>
          </span>
          {outAndPenalty}
          <QuickButton className="btn slim-more" onTap={() => setPop({ kind: 'more', key: pkey(selState.team, selState.player) })} aria-label="More">
            <Ic n="dots" />
          </QuickButton>
        </>
      ) : (
        wonButtons
      )}
    </div>
  );

  return (
    <div id="scout" className={'match' + (slim ? ' slim' : '')}>
      {match.tournamentId === PRACTICE_ID && (
        <p className="practice-bar" role="status">
          <span><Ic n="target" /> Practice game: nothing here counts.</span>
          <button className="btn" onClick={() => void import('./liveActions').then((a) => a.endPractice()).then(onBack)}>End practice</button>
        </p>
      )}
      <header className="topbar match-top">
        {/* One menu button holds the guide and the match menu (Goldy, Dec 15, T2), so the clock gets the width. It's the logo, as on every page. */}
        <button className="match-menu-btn" onClick={() => setMenu(true)} aria-label="Match menu">
          <img src={import.meta.env.BASE_URL + 'app-icon.svg'} alt="" width={44} height={44} draggable={false} />
        </button>
        {/* The big game clock lives in the header (Goldy, Dec 15, Time-F); each score sits with its team over its roster. */}
        <ClockStrip clock={match.gameClock} onSet={scrubTo} onRun={(run) => saveClock(runClock(match.gameClock, run, Date.now()))} />
        {point.started && (
          <button className="where-pill" onClick={() => setPointSheet(true)}>
            {/* Two parts, so an upright phone breaks the line between them and nowhere else. */}
            <span className="wp-part">
              <span className="wp-long">Point </span>
              <span className="wp-short">P</span>
              {pi + 1}{!own && <> · {PHASES[cur.phase]}</>}
            </span>
            <span className="wp-dot"> · </span>
            <span className="wp-part">
              {own ? (own.film ? 'Video' : 'Live') : `moment ${cur.beat}`}
              {point.done && (
                <>
                  <span className="wp-done"> · done</span>
                  <span className="wp-check" aria-label="done"> <Ic n="check" /></span>
                </>
              )}
              {watchNote && <span className="watch-note"> · <Ic n="eye" /> {watchNote}</span>} <Ic n="down" />
            </span>
          </button>
        )}
        {!point.started && (
          <select className="point-select" value={pi} onChange={(e) => setPi(Number(e.target.value))} aria-label="Point">
            {match.points.map((p, i) => (
              <option key={p.id} value={i}>
                Point {i + 1}
              </option>
            ))}
          </select>
        )}
        {talks.length > 0 && (
          <button className={'btn talk-pill' + (talks.some((t) => t.state === 'heard' || t.state === 'need-model') ? ' to-check' : '')} onClick={() => setTalkOpen(true)}>
            <Ic n="mic" /> <span>{talks[0].state === 'listening' ? 'Listening…' : talks[0].state === 'getting' ? 'Getting voice…' : `Check${talks.length > 1 ? ' ' + talks.length : ''}`}</span>
          </button>
        )}
        {/* Live calls during a point; once it's done (or before it starts), talking tells what happened: that point's general notes. */}
        <HoldToTalk where={talkWhere} sel={sel} general={point.started && !point.done ? undefined : 'point'} onSaved={talkSaved} onError={flash} label={point.started && !point.done ? 'Hold to talk' : 'Hold: tell what happened'} />
      </header>

      <div className={'match-body tracking' + (own ? ' own' : point.started ? '' : ' pre')}>
        {teamCol(leftK, 'left')}
        {own ? (
          <OwnField
            p={own}
            over={!!own.done}
            layout={layout}
            tags={tags}
            library={library}
            placed={placed}
            states={states}
            colors={colors}
            ink={iconInk}
            number={pnum}
            name={(k, pid) => pshort(k, pid) || 'Unknown player'}
            showNames={!prefs.hideNames}
            picked={sel}
            onPick={select}
            open={open}
            onOpen={setOpen}
            change={setOwn}
            now={since}
            staff={staff}
            undo={{ tap: undo, label: undoLabel, can: !!past.length }}
          />
        ) : (
        <div className="field-area">
          <div
            ref={wrapRef}
            className={'field-wrap' + (shootOn ? ' shooting' : '')}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <FieldView fit={fit} layout={layout} library={library} tags={tags} dim={!point.started}>
              <Players
                states={point.started ? states : lined}
                before={before}
                beatEvents={beatEvents}
                colors={colors}
                iconR={iconR}
                live={live}
                selected={sel ?? undefined}
                pnum={pnum}
                pshort={prefs.hideNames || !point.started ? undefined : pshort}
                ink={iconInk}
                sideA={point.sideA}
                boxes={point}
                isWatched={(k, pid) => !slim && watched(point, k, pid, watchNow)}
              />
              {ink.map((p, i) => (
                <Line key={i} points={p} stroke="#ffffffb0" strokeWidth={0.5} lineCap="round" lineJoin="round" />
              ))}
              {live && live.mode === 'ink' && <Line points={live.pts} stroke="#ffffff" strokeWidth={0.55} lineCap="round" lineJoin="round" />}
            </FieldView>
          </div>

          {point.started && !point.done && bar}
          {view.z !== 1 && (
            <button className="btn fit-btn" onClick={() => setView({ z: 1, px: 0, py: 0 })}>
              Fit field
            </button>
          )}
          {point.started && !point.done && (
            <div className="gesture-help">Tap a player: select · Drag: move · Hold Shoot and draw from a player: shot · Selected: draw a line for their shot, X for out, star for penalty, tap a bunker to send them · Two fingers on a player: move and shoot · Pinch open field: zoom</div>
          )}
        </div>
        )}
        {slim && slimRow}
        {unsaved && <span className="bk-said on bad not-saved" role="status">{NOT_SAVED}</span>}
        {teamCol(other(leftK), 'right')}
        {pickOpen && (
          <PickPanel
            k={pickOpen}
            team={teamOf(pickOpen)}
            ids={lineup(point, pickOpen)}
            short={(pickOpen === 'A' ? point.shortA : point.shortB) ?? 0}
            color={colors[pickOpen]}
            // The list opens on the far side, so the team's own start box stays in view as icons land there.
            side={pickOpen === leftK ? 'right' : 'left'}
            // Something scouted stays, whoever did it, so from then on nobody is simply taken off.
            fixing={!!point.started || point.events.length > 0}
            busy={(pid) => didAnything(point, pickOpen, pid)}
            breakouts={breakoutsFor(pickOpen)}
            bo={bos[pickOpen]}
            onIds={(ids) => setPoint((p) => (pickOpen === 'A' ? { ...p, lineupA: ids } : { ...p, lineupB: ids }))}
            onShort={(n) => setPoint((p) => (pickOpen === 'A' ? { ...p, shortA: n || undefined } : { ...p, shortB: n || undefined }))}
            onBo={(id) => setBos((x) => ({ ...x, [pickOpen]: id }))}
            onChange={(was, now) => {
              // Not setPoint: nothing new happened, so a clock stopped at the end of the point stays its end.
              commit((m) => ({ ...m, points: m.points.map((p, i) => (i === pi ? changePlayer(p, pickOpen, was, now) : p)) }));
              if (sel === pkey(pickOpen, was)) select(pkey(pickOpen, now));
            }}
            onClose={() => setPickOpen(null)}
          />
        )}

        {!own && (
          <button className="thumb undo" onClick={undo} disabled={!past.length}>
            <b><UndoIcon size={26} /></b>
            Undo
            {!slim && undoLabel && <small>{undoLabel}</small>}
          </button>
        )}
        {!point.started && (
          <button
            className="thumb next start"
            disabled={!point.lineupA.length || !point.lineupB.length || match.film === undefined}
            onClick={() => {
              setPickOpen(null);
              startPoint(bos.A || undefined, bos.B || undefined);
            }}
          >
            Start point
            {!point.lineupA.length || !point.lineupB.length ? <small>pick players</small> : match.film === undefined && <small>live or video?</small>}
          </button>
        )}
        {point.started && !own && (
          <>
            <ShootButton
              onChange={(on) => {
                shootRef.current = on;
                setShootOn(on);
              }}
            />
            {/* Always the next moment: Out has its own button in the picked player's bar (Dec 27). */}
            <HoldButton className="thumb next" onFire={nextBeat}>
              <b>›</b>
              Moment {cur.beat + 1}
              <small>hold</small>
            </HoldButton>
          </>
        )}
        {phone && !slim && !point.done && (
          <div className="won-row" role="group" aria-label="Who won the point">
            {wonButtons}
          </div>
        )}
      </div>

      {pointSheet && (
        <Sheet title={`Point ${pi + 1} · ${tA?.name ?? 'A'} start ${point.sideA === 'left' ? 'left' : 'right'}`} onClose={() => setPointSheet(false)}>
          <p className="muted small">
            Score before this point {s.A}–{s.B}
            {point.shortA ? ` · ${tA?.name} ${point.shortA} short` : ''}
            {point.shortB ? ` · ${tB?.name} ${point.shortB} short` : ''}
            {point.done ? ' · This point is finished. You can still fix it: undo, or tap an action below.' : ''}
          </p>
          <div className="ps-row">
            <select className="point-select" value={pi} onChange={(e) => setPi(Number(e.target.value))} aria-label="Point">
              {match.points.map((p, i) => (
                <option key={p.id} value={i}>
                  Point {i + 1}
                  {p.done ? (p.winner === 'none' ? ' · no point' : ` · ${p.winner === 'A' ? tA?.name : tB?.name}`) : ''}
                </option>
              ))}
            </select>
            <button className="btn" onClick={redo} disabled={!future.length}><RedoIcon size={18} /> Redo</button>
          </div>
          <div className="ps-row">
            <button className="btn" onClick={() => commit((m) => switchEnds(m, pi))}>Switch ends</button>
            <span className="muted small">If the teams started on the wrong ends. Points after this one switch too.</span>
          </div>
          {own && !own.done && (
            <div className="ps-row">
              <FilmChoice film={!!own.film} onFilm={setFilm} />
              <span className="muted small">From video, no times are saved, because pausing and rewinding would make them wrong.</span>
            </div>
          )}
          {own && !own.done && (
            <div className="ps-row">
              <button className={'btn' + (own.beats[2] ? ' on' : '')} onClick={() => setOwn((p) => ({ ...p, beats: [p.beats[0], p.beats[1], p.beats[2] ? 0 : 1] }))}>
                {own.beats[2] ? 'Close-out: on' : 'Close-out starts now'}
              </button>
              <span className="muted small">Steps and outs from here on count as close-out in Stats.</span>
            </div>
          )}
          {!own && <div className="seg-group ps-phases">
            {PHASES.map((name, i) => (
              <button key={name} className={'btn seg' + (cur.phase === i ? ' on' : '')} onClick={() => goPhase(i as Phase)}>
                {name}
              </button>
            ))}
          </div>}
          {!own && (
            <div className="ps-row">
              <button className={'btn watch-all' + (everyoneWatched(point, watchNow) ? ' on' : '')} onClick={() => toggleWatchFor()}>
                <Ic n="eye" /> Watch everyone{everyoneWatched(point, watchNow) ? ': on' : ''}
              </button>
              <span className="muted small">Only watched time counts in percents. Hold a player's circle, or tap Watch on their bar, to watch just them.</span>
            </div>
          )}
          <div className="ps-row">
            {!own && (
              <>
                <button className="btn" onClick={prevBeat}><Ic n="prev" /> Back a moment</button>
                <span className="beat-num">Moment {cur.beat}</span>
                <button className="btn" onClick={insertBeat}>Insert a missed moment</button>
              </>
            )}
            <HoldToTalk where={() => ({ ...here(), who: undefined })} sel={sel} general="point" onSaved={talkSaved} onError={flash} label="Hold: tell what happened" className="retell" />
          </div>
          {own ? (
            <PointSteps
              p={own}
              colors={colors}
              pname={pname}
              text={(e) => describe(e, pname)}
              onEvent={(e) => {
                setPointSheet(false);
                setPop({ kind: 'event', eventId: e.id });
              }}
            />
          ) : (
            <>
          <h4 className="ps-h">
            {PHASES[cur.phase]}, moment {cur.beat}
          </h4>
          {beatEvents.length === 0 && <p className="muted small">Nothing logged in this moment yet.</p>}
          <ul className="ev-list">
            {beatEvents.map((e) => (
              <li key={e.id}>
                <button
                  className="ev-row"
                  onClick={() => {
                    setPointSheet(false);
                    setPop({ kind: 'event', eventId: e.id });
                  }}
                >
                  <span className="team-dot" style={{ background: colors[e.team] }} />
                  <span>{describe(e, pname)}</span>
                </button>
              </li>
            ))}
          </ul>
          <details className="timeline">
            <summary>Whole point ({point.events.length} actions)</summary>
            <ol>
              {bl.map((b) => {
                const n = point.events.filter((e) => e.phase === b.phase && e.beat === b.beat).length;
                const on = b.phase === cur.phase && b.beat === cur.beat;
                return (
                  <li key={b.phase + ':' + b.beat}>
                    <button className={'tl-row' + (on ? ' on' : '')} onClick={() => setCur(b)}>
                      {PHASES[b.phase]} {b.beat} <span className="muted">· {n}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </details>
            </>
          )}
          <div className="end-point">
            <p className="muted small">{point.done ? 'Change the result' : 'Who won the point?'}</p>
            <div className="end-grid">
              <button className="btn end-a" style={{ borderColor: colors.A, background: colors.A }} onClick={() => { setPointSheet(false); setEnding({ winner: 'A' }); }}>
                {tA?.name ?? 'A'}
              </button>
              <button className="btn end-b" style={{ borderColor: colors.B, background: colors.B }} onClick={() => { setPointSheet(false); setEnding({ winner: 'B' }); }}>
                {tB?.name ?? 'B'}
              </button>
              <button className="btn" onClick={() => { setPointSheet(false); setEnding({ winner: 'none' }); }}>No point</button>
            </div>
          </div>
        </Sheet>
      )}

      {talkOpen && talks[0] && (
        <VoiceCheck
          key={talks[0].note.id}
          talk={talks[0]}
          sizeMb={voiceMb}
          pointLabel={`point ${(match.points.findIndex((p) => p.id === talks[0].note.pointId) + 1) || pi + 1}`}
          tip={talkTip(talks[0])}
          plan={(lines) => talkPlan(talks[0], lines)}
          onGetModel={() => void getVoiceModel(talks[0])}
          onAdd={(lines, picked) => addTalk(talks[0], lines, picked)}
          onKeep={(lines) => void endTalk(talks[0], lines)}
          onClose={() => setTalkOpen(false)}
        />
      )}

      {/* ---- Quick menus ---- */}
      {pop?.kind === 'more' && popPlayer && (
        <Sheet title={pname(popPlayer.team, popPlayer.player)} onClose={() => setPop(null)}>
          <div className="menu-list">
            {popPlayer.alive &&
              ['Out of bounds', 'Pulled on penalty', 'Wiping', 'Did not touch start'].map((c) => (
                <button
                  key={c}
                  className="btn"
                  onClick={() => {
                    const e = logOut(popPlayer);
                    patchEvent(e.id, { cause: c });
                    setPop(null);
                  }}
                >
                  Out: {c.toLowerCase()}
                </button>
              ))}
            <button className="btn" onClick={() => setNote(pop.key)}>Add a note</button>
            {own && didIn(own, popPlayer, open?.step ?? stepNow(own, popPlayer)) && (
              <button
                className="btn"
                onClick={() => {
                  setOwn((p) => putMove(p, popPlayer, open?.step ?? stepNow(p, popPlayer), { path: [], shots: [] }, newId, { look: false }));
                  setPop(null);
                }}
              >
                Clear step {open?.step ?? stepNow(own, popPlayer)}
              </button>
            )}
            {!own && popPlayer.lastMove && (
              <button
                className="btn"
                onClick={() => {
                  const id = popPlayer.lastMove!.id;
                  setPoint((p) => ({ ...p, events: p.events.filter((x) => x.id !== id) }));
                  setPop(null);
                }}
              >
                Remove their last move
              </button>
            )}
          </div>
        </Sheet>
      )}

      {pop?.kind === 'out' && popEvent && (
        <OutSheet
          e={popEvent}
          // With no known order, someone who's out may have shot them first.
          shooters={[...states.values()].filter((x) => x.team === other(popEvent.team) && (own || x.alive || x.outEvent?.id === undefined))}
          onBreak={own && !own.events.some((e) => e.team === popEvent.team && e.player === popEvent.player && e.beat > 1 && (e.kind === 'move' || e.kind === 'aim')) ? (on) => {
            const when = on ? { phase: 0 as const, beat: 1 } : { phase: own.beats[2] ? (2 as const) : (1 as const), beat: stepNow(own, popEvent) };
            patchEvent(popEvent.id, { ...when, ...hitAt(own, popEvent, when) });
          } : undefined}
          onSpot={own && hitRunning(own, popEvent) ? (made) => patchEvent(popEvent.id, { ...hitAt(own, popEvent, popEvent), spotUnknown: made ? undefined : true }) : undefined}
          pname={pname}
          colors={colors}
          onPatch={(p) => patchEvent(popEvent.id, p)}
          onClose={() => setPop(null)}
        />
      )}

      {pop?.kind === 'penalty' && popEvent && (
        <PenaltySheet
          e={popEvent}
          teammates={[...states.values()].filter((x) => x.team === popEvent.team && x.player !== popEvent.player && x.alive)}
          pname={pname}
          onPatch={(p) => patchEvent(popEvent.id, p)}
          already={wasOut(point, popEvent, moment)}
          onPull={(ids, level, n) => {
            setPoint((p) =>
              pull(p, popEvent.id, ids, level, moment, (player) => {
                const st = states.get(pkey(popEvent.team, player));
                return { id: newId(), ...tapped({ team: popEvent.team, player }), kind: 'out', team: popEvent.team, player, x: st?.x ?? popEvent.x, y: st?.y ?? popEvent.y, cause: 'Pulled on penalty', staff };
              }),
            );
            setPop(null);
            flash(`${PENALTY_LABEL[level]} penalty: ${n} pulled`);
          }}
          onClose={() => setPop(null)}
        />
      )}

      {pop?.kind === 'event' && popEvent && (
        <EventSheet
          e={popEvent}
          pname={pname}
          own={own}
          maxBeat={maxBeat(point, popEvent.phase)}
          onPatch={(p) => {
            patchEvent(popEvent.id, p);
            if (!own && (p.beat !== undefined || p.phase !== undefined)) setCur({ phase: p.phase ?? popEvent.phase, beat: p.beat ?? popEvent.beat });
          }}
          onDelete={() => {
            setPoint((p) => (isOwn(p) ? dropEvent(p, popEvent.id, newId) : { ...p, events: p.events.filter((x) => x.id !== popEvent.id) }));
            setPop(null);
          }}
          onShooter={() => setPop({ kind: 'out', eventId: popEvent.id })}
          onPenalty={() => setPop({ kind: 'penalty', eventId: popEvent.id })}
          onClose={() => setPop(null)}
        />
      )}

      {note && (
        <TextPrompt
          title="Note"
          label={(() => {
            const [k, pid] = note.split(':') as [TeamKey, string];
            return pname(k, pid);
          })()}
          okLabel="Save"
          onOk={(v) => {
            const [k, pid] = note.split(':') as [TeamKey, string];
            const st = states.get(note);
            if (v.trim()) addEvents([{ id: newId(), ...tapped({ team: k, player: pid }), kind: 'note', team: k, player: pid, x: st?.x ?? 0, y: st?.y ?? 0, text: v.trim(), staff }]);
            setNote(null);
            setPop(null);
          }}
          onClose={() => setNote(null)}
        />
      )}

      {/* Its notes being checked open in its place, not under it. */}
      {ending && !(talkOpen && talks[0]) && (
        <Sheet title={ending.winner === 'none' ? 'No point' : `Point to ${ending.winner === 'A' ? tA?.name : tB?.name}`} onClose={() => setEnding(null)}>
          <p className="muted small">How did it end? (optional)</p>
          <div className="chips">
            {(ending.winner === 'none' ? ['Penalty', 'Time', 'Other'] : POINT_CAUSES).map((c) => (
              <button key={c} className="chip" onClick={() => endPoint(ending.winner, c, linesPicked ? ending.next : 'same')}>
                {c}
              </button>
            ))}
          </div>
          {!offered && <p className="muted small">Anything else about this point? Talk or type it; fixes are shown to check.</p>}
          <div className="row gap-s">
            <HoldToTalk where={() => ({ ...here(), who: undefined })} sel={sel} general="point" onSaved={talkSaved} onError={flash} label="Hold: point notes" className="retell" />
            <button className="btn" onClick={() => setGeneralNote('point')}>Type</button>
          </div>
          {offered && <NextLines teams={lineTeams} number={pnum} who={(k, pid) => playerOf(k, pid)?.name ?? ''} next={ending.next ?? {}} onNext={(next) => setEnding({ ...ending, next })} />}
          <div className={'sheet-actions' + (offered ? ' stay' : '')}>
            {linesPicked ? (
              <button className="btn primary" onClick={() => endPoint(ending.winner, undefined, ending.next)}>{unpicked.length ? `Save, then pick ${unpicked[0].name}` : 'Save'}</button>
            ) : (
              <>
                <button className="btn" onClick={() => endPoint(ending.winner, undefined, {})}>Save, new players</button>
                <button className="btn primary" onClick={() => endPoint(ending.winner)}>Save, same players</button>
              </>
            )}
          </div>
        </Sheet>
      )}

      {menu && (
        <MenuDrop title="Match" up={{ to: tour?.name ?? 'Tournament', go: onBack }} onClose={() => setMenu(false)}>
            <div className="mm">
              <button className="mm-help" onClick={() => setGuide(true)} aria-label="Help and how-to">?</button>
              {match.endedAt ? (
                <button className="btn primary" onClick={reopen}>Reopen this game</button>
              ) : (
                <button className="btn primary game-over-btn" onClick={() => setOverOpen(true)}>Game over</button>
              )}
              <div className="mm-row">
                <span>Timeouts</span>
                <span className="mm-to">
                  {(['A', 'B'] as TeamKey[]).map((k) => (
                    <button key={k} className="btn" onClick={() => addTimeout(k)} aria-label={`${teamOf(k)?.name ?? k} timeouts: ${timeouts(k)}. Add one`}>
                      <TeamLogo name={teamOf(k)?.name ?? ''} size={24} /> <b>{timeouts(k)}</b>
                    </button>
                  ))}
                </span>
              </div>
              <button className="fm-li" onClick={() => setNoteOpen(true)}><Ic n="note" /> Add a note</button>
              {layout && <button className="fm-li" onClick={() => { setMenu(false); setNaming(true); }}><Ic n="edit" /> Bunker names</button>}
              <button className="fm-li" onClick={openStats}><Ic n="film" /> Stats and replay</button>
              {point.started && (
                <details>
                  <summary className="fm-li"><Ic n="flip" /> This point <Ic n="down" /></summary>
                  {lid && <button className="fm-li" onClick={saveBoth}>Save both breakouts</button>}
                  {[leftK, other(leftK)].map((k) => (
                    <button key={k} className="fm-li" onClick={() => { setMenu(false); setPickOpen(k); }}>Wrong player: {teamOf(k)?.name ?? 'Team ' + k}</button>
                  ))}
                  {!point.done && <button className="fm-li" onClick={backToPicking}>Back to picking players</button>}
                </details>
              )}
              <details>
                <summary className="fm-li"><Ic n="menu" /> Game settings <Ic n="down" /></summary>
                <div className="mm-row"><span>Scouting</span><FilmChoice film={match.film} onFilm={setFilm} short /></div>
                <button className="mm-row" onClick={() => setStaffOpen(true)}><span>Logging as</span><span className="mm-link">{me?.name ?? 'Pick name'} <Ic n="right" /></span></button>
                <label className="mm-row"><span>Player names</span><input type="checkbox" checked={!prefs.hideNames} onChange={(e) => onPrefs({ ...prefs, hideNames: !e.target.checked || undefined })} /></label>
                <label className="mm-row"><span>Bunker names</span><input type="checkbox" checked={!prefs.hideBunkerNames} onChange={(e) => onPrefs({ ...prefs, hideBunkerNames: !e.target.checked || undefined })} /></label>
                <label className="mm-row"><span>Outdoor look</span><input type="checkbox" checked={hc} onChange={(e) => onPrefs({ ...prefs, highContrast: e.target.checked })} /></label>
                {older && (
                  <button
                    className="mm-row watch-game"
                    onClick={() => {
                      const on = !gameWatched(match);
                      commit((m) => setGameWatched(m, on));
                      flash(on ? 'Every point of this game marked watched' : 'Whole-game watch taken off');
                    }}
                  >
                    <span>Whole game watched</span>
                    <span className="mm-link">{gameWatched(match) ? 'On' : 'Mark it'}</span>
                  </button>
                )}
                <details>
                  <summary className="mm-row"><span>Broadcast time</span><Ic n="down" /></summary>
                  <div className="mm-cast">
                      <BroadcastFields
                        key={point.id}
                        video={match.video}
                        stream={point.stream}
                        streamEnd={point.streamEnd}
                        onStreamEnd={(streamEnd) => streamEnd !== point.streamEnd && setPoint((p) => ({ ...p, streamEnd }))}
                        onVideo={(video) => video !== match.video && commit((m) => ({ ...m, video }))}
                        onStream={(stream) => stream !== point.stream && setPoint((p) => ({ ...p, stream }))}
                      />
                  </div>
                </details>
              </details>
            </div>
        </MenuDrop>
      )}
      {naming && layout && (
        <BunkerNames layout={layout} library={library} mine={mine} onMine={(m) => { setMine(m); void saveMine(layout.id, m); }} onClose={() => setNaming(false)} />
      )}
      {noteOpen && <NoteSheet where={here()} onSaved={() => (setMenu(false), flash('Saved', true))} onClose={() => setNoteOpen(false)} />}
      {generalNote && (
        <NoteSheet
          where={generalNote === 'match' ? { ...here(), pointId: '', phase: 0, beat: 0 } : here()}
          general={generalNote}
          onSaved={typedNote}
          onClose={() => setGeneralNote(null)}
        />
      )}
      {/* Its notes, typed or being checked, open in its place in the menu, not under it. */}
      {overOpen && generalNote !== 'match' && !(talkOpen && talks[0]) && (
        <Sheet title="Game over" onClose={() => setOverOpen(false)}>
          {going >= 0 && (
            <>
              <p><b>Point {going + 1} is still going.</b> Who won it? Without a result, it won’t count in Stats.</p>
              <div className="over-won">
                {[leftK, other(leftK), 'none' as const].map((k) => (
                  <button key={k} className="btn" onClick={() => endPoint(k, undefined, 'same', going)}>{k === 'none' ? 'No point' : `${shortTeam(teamOf(k)?.name ?? k)} won`}</button>
                ))}
              </div>
            </>
          )}
          <p className="muted small">Notes on the whole game? Talk or type them. Say “point 3, …” to fix something in a point; fixes are shown to check.</p>
          <div className="row gap-s">
            <HoldToTalk where={() => ({ ...here(), pointId: '', phase: 0, beat: 0, who: undefined })} sel={sel} general="match" onSaved={talkSaved} onError={flash} label="Hold: game notes" className="retell" />
            <button className="btn" onClick={() => setGeneralNote('match')}>Type</button>
          </div>
          <div className="sheet-actions">
            <button className="btn" onClick={() => setOverOpen(false)}>Not yet</button>
            {talks.length ? (
              // Notes still being listened to or checked would be lost on leaving: check them first.
              <button className="btn primary" onClick={() => (setOverOpen(false), setTalkOpen(true))}>Check your notes first</button>
            ) : (
              <button className={'btn' + (going < 0 ? ' primary' : '')} onClick={() => (setOverOpen(false), void gameOver())}>{going < 0 ? 'Save and review it' : 'Save without a result'}</button>
            )}
          </div>
        </Sheet>
      )}
      {staffOpen && <StaffSheet prefs={prefs} onPrefs={onPrefs} onClose={() => setStaffOpen(false)} />}
      <GuideLauncher open={guide} onClose={() => setGuide(false)} />
      {/* The Out sheet says who's out itself, and the message would cover it. */}
      <Toast text={pop?.kind === 'out' || !toast || (toast.saved && unsaved) ? '' : toast.text} />
    </div>
  );
}

function FilmChoice({ film, onFilm, short }: { film?: boolean; onFilm: (film: boolean) => void; short?: boolean }) {
  return (
    <span className="seg-group" role="group" aria-label="Live, or from video">
      <button className={'btn seg' + (film === false ? ' on' : '')} onClick={() => onFilm(false)}>Live</button>
      <button className={'btn seg' + (film ? ' on' : '')} onClick={() => onFilm(true)}>{short ? 'Video' : 'From video'}</button>
    </span>
  );
}

function fmtMs(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function describe(e: TrackEvent, pname: (k: TeamKey, id: string) => string): string {
  const who = pname(e.team, e.player);
  switch (e.kind) {
    case 'move':
      return `${who} moved${e.shooting ? ' while shooting' : ''}${e.fromBreakout ? ' (breakout)' : ''}`;
    case 'aim':
      return e.shot ? `${who} shot${e.shot.way ? ' ' + WAY[e.shot.way] : ''}${e.shot.still ? ' standing' : ' on the run'}` : `${who} aiming / shooting`;
    case 'out':
      return `${who} OUT${e.by ? ', shot by ' + pname(e.by.team, e.by.player) : e.cause && e.cause !== 'Shot' ? ' (' + e.cause.toLowerCase() + ')' : ''}`;
    case 'penalty':
      return `${who} ${PENALTY_LABEL[e.level ?? 'minor'].toLowerCase()} penalty${e.text === 'carry' ? ' (next point)' : ''}`;
    case 'note':
      return `${who}: ${e.text}`;
    case 'cover':
      return `${who} covers ${SPLITS.find((x) => x.v === e.split)?.label.toLowerCase() ?? 'one way'}`;
  }
}

// ---------------------------------------------------------------------------

function Players({
  states,
  before,
  beatEvents,
  colors,
  iconR,
  live,
  selected,
  pnum,
  pshort,
  ink,
  sideA,
  boxes,
  isWatched,
}: {
  sideA: Side;
  /** The point, for where its start boxes are. */
  boxes: Pick<Point, 'startBoxes'>;
  /** E3: a yellow ring on players being watched at this beat. */
  isWatched: (k: TeamKey, id: string) => boolean;
  states: Map<string, PlayerState>;
  before: Map<string, PlayerState>;
  beatEvents: TrackEvent[];
  colors: Record<TeamKey, string>;
  iconR: number;
  live: { key?: string; mode: Gesture['mode']; pts: number[]; shooting: boolean } | null;
  /** The selected player: a cyan ring (yellow is kept for watched players). */
  selected?: string;
  pnum: (k: TeamKey, id: string) => string;
  /** Unset when names are hidden. */
  pshort?: (k: TeamKey, id: string) => string;
  ink: Record<TeamKey, string>;
}) {
  const items = [...states.values()];
  return (
    <>
      {/* Routes moved this beat, from where they were. */}
      {beatEvents
        .filter((e) => e.kind === 'move')
        .map((e) => (
          <Line key={'p' + e.id} points={e.path ?? [before.get(pkey(e.team, e.player))?.x ?? e.x, before.get(pkey(e.team, e.player))?.y ?? e.y, e.x, e.y]} stroke={colors[e.team]} strokeWidth={0.35} dash={e.shooting ? [0.6, 0.6] : undefined} opacity={0.8} tension={0.3} />
        ))}
      {beatEvents
        .filter((e) => e.kind === 'move')
        .map((e) => {
          const b = before.get(pkey(e.team, e.player));
          return b ? <Circle key={'g' + e.id} x={b.x} y={b.y} radius={iconR * 0.7} stroke={colors[e.team]} strokeWidth={0.25} dash={[0.5, 0.5]} opacity={0.7} /> : null;
        })}
      {beatEvents
        .filter((e) => e.kind === 'aim')
        .map((e) => (
          <Arrow key={'a' + e.id} points={[e.x, e.y, e.tx ?? e.x, e.ty ?? e.y]} stroke={colors[e.team]} fill={colors[e.team]} strokeWidth={0.4} pointerLength={1.6} pointerWidth={1.6} dash={[1.2, 0.6]} />
        ))}
      {beatEvents
        .filter((e) => e.kind === 'out' && e.by && !e.spotUnknown)
        .map((e) => {
          const sh = states.get(pkey(e.by!.team, e.by!.player));
          // No line from a shooter whose spot isn't known (still in the start box).
          const waiting = sh && inBox(sh.x, boxes);
          return sh && !waiting ? <Arrow key={'s' + e.id} points={[sh.x, sh.y, e.x, e.y]} stroke="#ff4d4d" fill="#ff4d4d" strokeWidth={0.45} pointerLength={1.6} pointerWidth={1.6} /> : null;
        })}
      {items.map((s) => {
        const k = pkey(s.team, s.player);
        const dragging = live && live.key === k && live.mode === 'move';
        const n = live?.pts.length ?? 0;
        const x = dragging ? live!.pts[n - 2] : s.x;
        const y = dragging ? live!.pts[n - 1] : s.y;
        const shoot = (dragging && live!.shooting) || (s.lastMove?.shooting && beatEvents.includes(s.lastMove)) || s.aims.length > 0;
        const upField = (s.team === 'A' ? sideA : sideA === 'left' ? 'right' : 'left') === 'left' ? 0 : 180;
        // Shooting on the move with no aim drawn: show it facing up field.
        const plan = iconPlan(s.face ?? (shoot ? (upField * Math.PI) / 180 : undefined), upField, s.split, !!shoot);
        return (
          <PlayerMark key={k} x={x} y={y} r={iconR} plan={plan} alive={s.alive} color={colors[s.team]} ink={ink[s.team]} number={pnum(s.team, s.player)} name={pshort?.(s.team, s.player)} ring={selected === k ? PICKED : undefined} watched={isWatched(s.team, s.player)} flagged={s.penalties.length > 0} />
        );
      })}
      {live && live.mode === 'aim' && live.key && states.get(live.key) && (
        <Arrow
          points={[states.get(live.key)!.x, states.get(live.key)!.y, live.pts[live.pts.length - 2], live.pts[live.pts.length - 1]]}
          stroke="#ffffff"
          fill="#ffffff"
          strokeWidth={0.45}
          pointerLength={1.8}
          pointerWidth={1.8}
          dash={[1.2, 0.6]}
        />
      )}
      {live && live.mode === 'move' && live.key && <Line points={live.pts} stroke="#ffffff90" strokeWidth={0.35} tension={0.3} />}
    </>
  );
}

// ---------------------------------------------------------------------------

function OutSheet({
  e,
  shooters,
  pname,
  colors,
  onBreak,
  onSpot,
  onPatch,
  onClose,
}: {
  e: TrackEvent;
  /** Set when either is possible: say whether it was on the break. */
  onBreak?: (on: boolean) => void;
  /** Set when they were on a run: say whether they made it to the end of it. */
  onSpot?: (made: boolean) => void;
  shooters: PlayerState[];
  pname: (k: TeamKey, id: string) => string;
  colors: Record<TeamKey, string>;
  onPatch: (p: Partial<TrackEvent>) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={`${pname(e.team, e.player)} is out`} onClose={onClose}>
      <p className="muted small">Optional. Skip it if you're busy; it is saved as unattributed.</p>
      <label className="field-label">Shot by</label>
      <div className="chips">
        {shooters.map((s) => {
          const on = e.by?.player === s.player;
          return (
            <button
              key={s.player}
              className={'chip' + (on ? ' on' : '')}
              style={on ? { background: colors[s.team], borderColor: colors[s.team] } : undefined}
              onClick={() => onPatch({ by: on ? undefined : { team: s.team, player: s.player }, cause: on ? e.cause : 'Shot' })}
            >
              {pname(s.team, s.player)}
            </button>
          );
        })}
      </div>
      <div className="out-when">
        {onBreak && (
          <div className="seg-group" role="group" aria-label="When">
            <button className={'btn seg' + (e.phase === 0 ? ' on' : '')} onClick={() => onBreak(true)}>On the break</button>
            <button className={'btn seg' + (e.phase ? ' on' : '')} onClick={() => onBreak(false)}>After it</button>
          </div>
        )}
        {onSpot && (
          <div className="seg-group" role="group" aria-label="Where">
            <button className={'btn seg' + (e.spotUnknown ? ' on' : '')} onClick={() => onSpot(false)}>On the way, or not sure</button>
            <button className={'btn seg' + (e.spotUnknown ? '' : ' on')} onClick={() => onSpot(true)}>At the end of their run</button>
          </div>
        )}
      </div>
      <details>
        <summary className="field-label">How they went out</summary>
        <div className="chips">
          {OUT_CAUSES.map((c) => (
            <button key={c} className={'chip' + (e.cause === c ? ' on' : '')} onClick={() => onPatch({ cause: e.cause === c ? undefined : c })}>
              {c}
            </button>
          ))}
        </div>
      </details>
      <div className="sheet-actions stay">
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function PenaltySheet({
  e,
  already,
  teammates,
  pname,
  onPatch,
  onPull,
  onClose,
}: {
  e: TrackEvent;
  /** They were out before it, so only teammates are pulled. */
  already: boolean;
  teammates: PlayerState[];
  pname: (k: TeamKey, id: string) => string;
  onPatch: (p: Partial<TrackEvent>) => void;
  /** `n`: how many go out for it. */
  onPull: (ids: string[], level: PenaltyLevel, n: number) => void;
  onClose: () => void;
}) {
  const level = e.level ?? 'minor';
  const need = PENALTY_PULLED[level];
  const [picked, setPicked] = useState<string[]>(e.pulled ?? []);
  const n = picked.length + (already ? 0 : 1);
  const next: Record<PenaltyLevel, PenaltyLevel> = { minor: 'major', major: 'gross', gross: 'minor' };
  return (
    <Sheet title={`Penalty on ${pname(e.team, e.player)}`} onClose={onClose}>
      <button className={'btn big flag flag-' + level} onClick={() => onPatch({ level: next[level] })}>
        {PENALTY_LABEL[level]} <span className="small">(tap to raise)</span>
      </button>
      <p className="muted small">
        {already ? 'They were already out. ' : ''}Pick {need} teammate{need > 1 ? 's' : ''} pulled {already ? 'for it' : 'with them'} ({picked.length}/{need}).
      </p>
      <div className="chips">
        {teammates.map((s) => {
          const on = picked.includes(s.player);
          return (
            <button key={s.player} className={'chip' + (on ? ' on' : '')} onClick={() => setPicked(on ? picked.filter((x) => x !== s.player) : [...picked, s.player])}>
              {pname(s.team, s.player)}
            </button>
          );
        })}
        {teammates.length === 0 && <p className="muted small">No teammates left on the field.</p>}
      </div>
      <label className="row gap check-row">
        <input type="checkbox" checked={e.text === 'carry'} onChange={(ev) => onPatch({ text: ev.target.checked ? 'carry' : undefined })} />
        Team starts {need} short on the next point instead
      </label>
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Just log the flag</button>
        <button className="btn primary" disabled={!n} onClick={() => onPull(picked, level, n)}>
          Pull {n} player{n === 1 ? '' : 's'}
        </button>
      </div>
    </Sheet>
  );
}

function EventSheet({
  e,
  own,
  pname,
  maxBeat,
  onPatch,
  onDelete,
  onShooter,
  onPenalty,
  onClose,
}: {
  e: TrackEvent;
  /** The point, when each player has steps of their own in it: there are no moments to move this to. */
  own?: Own;
  pname: (k: TeamKey, id: string) => string;
  maxBeat: number;
  onPatch: (p: Partial<TrackEvent>) => void;
  onDelete: () => void;
  onShooter: () => void;
  onPenalty: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={describe(e, pname)} onClose={onClose}>
      {own ? (
        <p className="muted small">{whenOf(own, e)}. To change a run or a shot, hold the player on the field.</p>
      ) : (
        <>
      <p className="muted small">
        {PHASES[e.phase]}, beat {e.beat}
      </p>
      <div className="row gap wrap">
        <button className="btn" disabled={e.beat <= 1} onClick={() => onPatch({ beat: e.beat - 1 })}><Ic n="prev" /> Earlier moment</button>
        <button className="btn" onClick={() => onPatch({ beat: e.beat + 1 })}>{e.beat >= maxBeat ? <>New later moment <Ic n="play" /></> : <>Later moment <Ic n="play" /></>}</button>
      </div>
      <div className="row gap wrap">
        {PHASES.map((name, i) => (
          <button key={name} className={'btn seg small-btn' + (e.phase === i ? ' on' : '')} onClick={() => onPatch({ phase: i as Phase, beat: 1 })}>
            {name}
          </button>
        ))}
      </div>
      {e.kind === 'move' && (
        <label className="row gap check-row">
          <input type="checkbox" checked={!!e.shooting} onChange={(ev) => onPatch({ shooting: ev.target.checked || undefined })} />
          Moving while shooting
        </label>
      )}
        </>
      )}
      <div className="sheet-actions">
        <button className="btn danger" onClick={onDelete}>Delete</button>
        {e.kind === 'out' && <button className="btn" onClick={onShooter}>Shooter / how</button>}
        {e.kind === 'penalty' && <button className="btn" onClick={onPenalty}>Penalty details</button>}
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

/**
 * Shoot (Goldy, Dec 16): hold it with a thumb, and a line drawn from a player is their shot. It turns on only
 * after a short hold, like Next beat, so a thumb resting on it while holding the iPad does nothing.
 */
function ShootButton({ onChange, ms = 250 }: { onChange: (on: boolean) => void; ms?: number }) {
  const timer = useRef(0);
  const [state, setState] = useState<'off' | 'arming' | 'on'>('off');
  const stop = () => {
    window.clearTimeout(timer.current);
    setState('off');
    onChange(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      className={'thumb shoot' + (state === 'off' ? '' : ' ' + state)}
      style={{ ['--hold' as string]: ms + 'ms' }}
      aria-pressed={state === 'on'}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setState('arming');
        timer.current = window.setTimeout(() => {
          setState('on');
          onChange(true);
          (navigator as Navigator & { vibrate?: (n: number) => void }).vibrate?.(15);
        }, ms);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <b><Ic n="target" /></b>
      Shoot
      <small>{state === 'on' ? 'on: draw' : 'hold'}</small>
    </button>
  );
}

/**
 * A button that fires only after a short hold, so a thumb resting on it while holding the iPad does nothing.
 * Enter or Space still fire it at once for keyboards.
 */
function HoldButton({ className, onFire, children, ms = 250 }: { className: string; onFire: () => void; children: React.ReactNode; ms?: number }) {
  const timer = useRef(0);
  const [arming, setArming] = useState(false);
  const stop = () => {
    window.clearTimeout(timer.current);
    setArming(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <button
      className={className + (arming ? ' arming' : '')}
      style={{ ['--hold' as string]: ms + 'ms' }}
      onPointerDown={(e) => {
        e.preventDefault();
        stop();
        setArming(true);
        timer.current = window.setTimeout(() => {
          setArming(false);
          onFire();
        }, ms);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onFire();
        }
      }}
    >
      {children}
    </button>
  );
}
