import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { loadLayout } from '../lib/store';
import type { BunkerType, Layout, Settings } from '../lib/types';
import { loadOwnLogos, loadPicks, NO_PICKS, SET_LOGOS, wornLogos, type LogoPic } from '../lib/logos';
import { LOGO_UPLOADS, SOLO } from '../lib/solo';
import { useKeep } from '../lib/wouldLose';
import { used } from '../lib/usage';
import { addSlide } from '../slides/store';
import type { LaneShot, LaneStart } from '../lanes/lanes';
import { listFields } from '../sandbox/store';
import type { Taught } from './lessons';
import { COLORS, IN_APP, type AfterTeach, type FromGame, type GoTo, type OpenBreakouts, type OurRun, type PlayField, type PlaySetup, type ToGame } from './setup';

// The breakouts page is Dodgy's: Field Day has no breakouts.
// (Not SOLO here: the build drops a page this way before it reads what's in it.)
const TeachAi = import.meta.env.MODE === 'field' ? null : lazy(() => import('../track/TeachAi'));
const NOTHING: Taught = { lessons: [], lines: [] };
/** The breakouts saved for one field, as the game's players run them. */
const taughtOn = SOLO ? async () => NOTHING : async (id: string) => (await import('../track/taught')).taughtOn(id).catch(() => NOTHING);

/** Shooting a lane: where from, and what saves one. Without `onShot` nothing can be saved (a plan someone sent). */
export interface ShootLane {
  start: LaneStart;
  onShot?: (s: LaneShot) => void;
}

/** An iPhone (index.html marks it): too small for all of the game's buttons. iPads keep theirs. */
const isPhone = () => document.documentElement.classList.contains('phone') && !document.documentElement.classList.contains('tablet');

/** A field with its logos. `pics` has every logo there is, and `used` gathers the ones a field wears. */
async function toField(l: Layout, pics: LogoPic[], used: Set<string>): Promise<PlayField> {
  const picks = await loadPicks(l).catch(() => NO_PICKS);
  const has = (id: string) => pics.some((p) => p.id === id);
  // Play has its own switch between the kits, so it gets both.
  const [logos, dbs] = (['normal', 'dbs'] as const).map((kit) => wornLogos(l.bunkers, picks, has, kit));
  for (const id of [...Object.values(logos), ...Object.values(dbs)]) used.add(id);
  return { id: l.id, name: l.name, bunkers: l.bunkers, startBoxes: l.startBoxes, logos, dbsLogos: dbs, kit: picks.kit };
}

/** Your other fields, to pick from the game's menu. Read only. */
async function otherFields(id: string): Promise<Layout[]> {
  try {
    const { free, inEvents } = await listFields();
    const all = await Promise.all([...free, ...inEvents].filter((f) => f.id !== id).map((f) => loadLayout(f.id)));
    return all.filter((l) => !!l);
  } catch {
    return [];
  }
}

/**
 * Play (Goldy, Dec 25): the first-person game, full screen over the field, on the field as it looks right now. The game
 * is a page of its own (play.html, src/play), so it loads only when it's opened, and closing it frees everything it used.
 * It gets copies, and only ever says how it's doing and "close", so it can't change a field.
 *
 * Until the game is up, its own Close isn't there. So if it fails, or takes this long, the app shows one over it.
 */
const SLOW_MS = 4000;

export default function PlayGame({ layout, library, settings, onClose, onOpen, lane }: { layout: Layout; library: BunkerType[]; settings: Settings; onClose: (to?: GoTo) => void; /** The game is up. */ onOpen?: () => void; /** Opened to shoot a lane. */ lane?: ShootLane }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const now = useRef({ layout, library, settings, onClose, onOpen, lane });
  now.current = { layout, library, settings, onClose, onOpen, lane };

  useEffect(() => {
    if (lane) return;
    if (!SOLO) used('Play');
  }, []);
  useKeep('match');

  /** What the breakouts page is open for, over the game. */
  const [teach, setTeach] = useState<({ layout: string } & OpenBreakouts) | null>(null);
  const tell = (m: ToGame) => frame.current?.contentWindow?.postMessage(m, location.origin);
  const doneTeaching = async (ours: OurRun, go?: AfterTeach) => {
    const { layout } = teach!;
    const taught = await taughtOn(layout);
    tell({ play: 'taught', layout, taught, ours, go });
    setTeach(null);
    frame.current?.focus();
  };

  const [state, setState] = useState<'loading' | 'stuck' | 'open'>('loading');
  useEffect(() => {
    if (state !== 'loading') return;
    // The game loading can hold this timer up until after it said it's open.
    const t = setTimeout(() => setState((s) => (s === 'loading' ? 'stuck' : s)), SLOW_MS);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    // Shooting a lane stays on this field.
    const others = now.current.lane ? Promise.resolve([]) : otherFields(now.current.layout.id);
    const hear = (e: MessageEvent<FromGame>) => {
      const game = frame.current?.contentWindow;
      if (!game || e.source !== game || e.origin !== location.origin) return;
      if (e.data?.play === 'close') now.current.onClose(e.data.to);
      if (e.data?.play === 'open') {
        setState('open');
        now.current.onOpen?.();
      }
      if (e.data?.play === 'failed') setState('stuck');
      if (e.data?.play === 'teach') setTeach(e.data);
      if (e.data?.play === 'shot') now.current.lane?.onShot?.(e.data.shot);
      if (e.data?.play === 'slide') addSlide(e.data.slide, now.current.layout.name);
      if (e.data?.play !== 'ready') return;
      void others.then(async (more) => {
        const pics = [...SET_LOGOS, ...(LOGO_UPLOADS ? await loadOwnLogos().catch(() => []) : [])];
        const used = new Set<string>();
        const fields = await Promise.all([now.current.layout, ...more].map((l) => toField(l, pics, used)));
        const { library: kit, settings: s } = now.current;
        const css = getComputedStyle(document.documentElement);
        const setup: PlaySetup = {
          fields,
          library: kit,
          logos: pics.filter((p) => used.has(p.id)),
          taught: SOLO ? undefined : Object.fromEntries(await Promise.all(fields.map(async (f) => [f.id, await taughtOn(f.id)]))),
          phone: isPhone(),
          lane: now.current.lane?.start,
          look: s.viewStyle,
          body: s.bodyColor,
          cap: s.capColor,
          mirror: s.mirrorColors,
          number: s.me?.staff ? undefined : s.me?.number,
          colors: Object.fromEntries(COLORS.map((c) => [c, css.getPropertyValue(c).trim()])),
        };
        tell({ play: 'setup', setup });
        frame.current?.focus();
      });
    };
    addEventListener('message', hear);
    return () => removeEventListener('message', hear);
  }, []);

  return createPortal(
    <div className="play-game">
      <iframe ref={frame} src={'./play.html' + IN_APP} title={lane ? 'Shoot a lane' : 'Play'} allow="accelerometer; gyroscope; autoplay" />
      {TeachAi && teach && (
        <div className="play-teach">
          <Suspense fallback={<div className="loading">Loading breakouts…</div>}>
            <TeachAi layoutId={teach.layout} library={library} ours={teach.ours} inMatch={teach.inMatch} onDone={(ours, go) => void doneTeaching(ours, go)} />
          </Suspense>
        </div>
      )}
      {state === 'stuck' && (
        <button className="play-close" onClick={() => onClose()}>
          Close
        </button>
      )}
    </div>,
    document.body,
  );
}
