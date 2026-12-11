import { useEffect, useState } from 'react';
import HomeButton from './HomeButton';
import PageTools from './PageTools';
import type { Game, Tournament } from '../track/types';

/**
 * The sixth home tile ("Our schedule"), and the Build page that sets what it shows.
 * Settings live on this iPad (localStorage), so the tile shows right away on launch.
 */

export type TilePart = 'next' | 'results' | 'record' | 'note';

export interface TileSettings {
  title: string;
  /** '' = the newest tournament that has us in it. */
  tourId: string;
  /** Which parts show, in this order. */
  parts: TilePart[];
  /** Most games listed in "Next games" and in "Latest scores". */
  lines: number;
  /** Show day, time and field on each game (when the schedule has them). */
  showWhen: boolean;
  note: string;
  /** Where a tap goes. */
  opens: 'schedule' | 'stats' | 'rosters';
}

export const PART_NAMES: Record<TilePart, string> = {
  next: 'Next games',
  results: 'Latest scores',
  record: 'Our record',
  note: 'My note',
};
const ALL_PARTS: TilePart[] = ['next', 'results', 'record', 'note'];

export const DEFAULT_TILE: TileSettings = { title: 'Our schedule', tourId: '', parts: ['next', 'results'], lines: 4, showWhen: true, note: '', opens: 'schedule' };

/** Ready-made widgets, like on an iPhone home screen. Each just fills in the settings below it. */
const WIDGETS: { icon: string; name: string; title: string; parts: TilePart[]; lines?: number }[] = [
  { icon: '📅', name: 'Schedule', title: 'Our schedule', parts: ['next', 'results'], lines: 4 },
  { icon: '⏭️', name: 'Next game', title: 'Next game', parts: ['next'], lines: 1 },
  { icon: '🏆', name: 'Our record', title: 'Our record', parts: ['record', 'results'], lines: 3 },
  { icon: '📝', name: 'Note', title: 'Note', parts: ['note'] },
];

const KEY = 'dodgy:hometile';

export function loadTile(): TileSettings {
  try {
    return { ...DEFAULT_TILE, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<TileSettings>) };
  } catch {
    return DEFAULT_TILE;
  }
}
function saveTile(s: TileSettings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

// ---- The numbers the tile shows -------------------------------------------------------

type Row = { when: string; vs: string; score?: string; won?: boolean };
export interface TileData {
  tourId: string;
  tour: string;
  next: Row[];
  results: Row[];
  record: string;
}

const oursOf = (t: Tournament) => t.teams.find((tm) => tm.ours)?.id;
const mineOf = (t: Tournament) => (t.games ?? []).filter((g) => g.a === oursOf(t) || g.b === oursOf(t));

/** The newest tournament with us in it: one with games still to play, then with games, then the latest made or named. */
export function pickTour(tours: Tournament[]): Tournament | undefined {
  return [...tours]
    .filter((t) => oursOf(t))
    .sort(
      (x, y) =>
        Number(mineOf(y).some((g) => g.upcoming)) - Number(mineOf(x).some((g) => g.upcoming)) ||
        Number(mineOf(y).length > 0) - Number(mineOf(x).length > 0) ||
        y.createdAt - x.createdAt ||
        y.name.localeCompare(x.name),
    )[0];
}

export function tileData(tours: Tournament[], s: TileSettings): TileData | null {
  const t = (s.tourId && tours.find((x) => x.id === s.tourId)) || pickTour(tours);
  const us = t && oursOf(t);
  if (!t || !us) return null;
  const name = (id: string) => t.teams.find((tm) => tm.id === id)?.name ?? '?';
  const row = (g: Game): Row => {
    const o = g.a === us ? g.sa : g.sb;
    const th = g.a === us ? g.sb : g.sa;
    const when = s.showWhen ? [g.day, g.time, g.field].filter(Boolean).join(' · ') : '';
    return { when: when || g.round, vs: name(g.a === us ? g.b : g.a), score: g.upcoming ? undefined : `${o}–${th}`, won: o > th };
  };
  const mine = mineOf(t);
  const played = mine.filter((g) => !g.upcoming);
  const won = played.filter((g) => (g.a === us ? g.sa > g.sb : g.sb > g.sa)).length;
  return {
    tourId: t.id,
    tour: (t.event ?? t.name) + (t.division ? ' · ' + t.division : ''),
    next: mine.filter((g) => g.upcoming).slice(0, s.lines).map(row),
    results: played.slice(-s.lines).reverse().map(row),
    record: `${won}–${played.length - won}`,
  };
}

function useTours() {
  const [tours, setTours] = useState<Tournament[] | null>(null);
  useEffect(() => {
    void import('../track/store').then(async ({ loadTournaments }) => setTours(await loadTournaments()));
  }, []);
  return tours;
}

// ---- The tile ---------------------------------------------------------------------------

function TileBody({ s, data, loading }: { s: TileSettings; data: TileData | null; loading: boolean }) {
  const Game = ({ r, next }: { r: Row; next?: boolean }) => (
    <span className="qi-row">
      <span>{r.when}</span>
      <b>
        vs {r.vs} {r.score ? <em className={r.won ? 'qi-w' : 'qi-l'}>{r.won ? 'W' : 'L'} {r.score}</em> : next ? <em className="qi-next">Next</em> : null}
      </b>
    </span>
  );
  return (
    <>
      <span className="qi-head">{s.parts[0] === 'record' ? '🏆' : s.parts[0] === 'note' ? '📝' : '📅'} {s.title || 'Our schedule'}</span>
      <span className="qi-tour">{loading ? 'Loading…' : data ? data.tour : 'No tournament yet'}</span>
      {!loading && !data && <span className="qi-empty">Set one up in Build › Rosters and mark ★ Our team.</span>}
      {data &&
        s.parts.map((p, idx) => {
          const big = idx === 0 && (s.parts.length === 1 || p === 'record');
          if (p === 'record') return big ? <span key={p} className="qi-big">{data.record}<small>wins – losses</small></span> : <span key={p} className="qi-row"><span>Our record</span><b>{data.record}</b></span>;
          if (p === 'note') return s.note.trim() ? <span key={p} className={'qi-note' + (big ? ' big' : '')}>{s.note}</span> : <span key={p} className="qi-empty small">Type your note in Build › Home tile.</span>;
          const rows = p === 'next' ? data.next : data.results;
          return (
            <span key={p} className="qi-part">
              <span className="qi-sub">{PART_NAMES[p]}</span>
              {big && rows[0] && p === 'next' ? <span className="qi-big-game"><b>vs {rows[0].vs}</b><span>{rows[0].when}</span></span> : rows.length === 0 ? <span className="qi-empty small">{p === 'next' ? 'No games left on the schedule.' : 'No scores yet.'}</span> : rows.map((r, i) => <Game key={i} r={r} next={p === 'next' && i === 0} />)}
            </span>
          );
        })}
      <span className="qi-more">Tap for {s.opens === 'stats' ? 'Stats' : s.opens === 'rosters' ? 'Rosters' : 'the full schedule'} ›</span>
    </>
  );
}

/** The sixth tile on the home page. */
export function HomeTile({ onOpen }: { onOpen: (where: TileSettings['opens'], tourId?: string) => void }) {
  const [s] = useState(loadTile);
  const tours = useTours();
  const data = tours ? tileData(tours, s) : null;
  return (
    <button className="menu-tile schedule-tile" onClick={() => onOpen(s.opens, data?.tourId)}>
      <TileBody s={s} data={data} loading={!tours} />
    </button>
  );
}

// ---- Build › Home tile ------------------------------------------------------------------

export default function HomeTileScreen({ onBack }: { onBack: () => void }) {
  const [s, setS] = useState(loadTile);
  const tours = useTours();
  const set = (p: Partial<TileSettings>) => {
    const next = { ...s, ...p };
    setS(next);
    saveTile(next);
  };
  const ours = (tours ?? []).filter((t) => oursOf(t));
  const auto = tours ? pickTour(tours) : undefined;
  const move = (p: TilePart, d: -1 | 1) => {
    const i = s.parts.indexOf(p);
    const j = i + d;
    if (j < 0 || j >= s.parts.length) return;
    const parts = [...s.parts];
    [parts[i], parts[j]] = [parts[j], parts[i]];
    set({ parts });
  };
  const toggle = (p: TilePart) => set({ parts: s.parts.includes(p) ? s.parts.filter((x) => x !== p) : [...s.parts, p] });

  return (
    <div className="hometile-page">
      <header className="topbar">
        <HomeButton />
        <button className="btn" onClick={onBack}>‹ Build</button>
        <h1>Home tile</h1>
        <span className="spacer" />
        <PageTools page="home-tile" />
      </header>
      <div className="ht-body">
        <section className="ht-form">
          <p className="muted">Pick what the sixth tile on the home page shows. Changes save right away.</p>

          <div className="ht-field">
            <span className="ro-sec">Widget</span>
            <div className="row gap-s wrap">
              {WIDGETS.map((w) => {
                const on = w.parts.join() === s.parts.join() && (w.lines === undefined || w.lines === s.lines);
                return (
                  <button key={w.name} className={'btn seg ht-widget' + (on ? ' on' : '')} onClick={() => set({ parts: w.parts, lines: w.lines ?? s.lines, title: w.title })}>
                    {w.icon} {w.name}
                  </button>
                );
              })}
            </div>
            <span className="muted small">Pick a ready-made widget, then change anything below.</span>
          </div>

          <label className="ht-field">
            <span className="ro-sec">Title</span>
            <input className="text-input" value={s.title} maxLength={28} placeholder="Our schedule" onChange={(e) => set({ title: e.target.value })} />
          </label>

          <label className="ht-field">
            <span className="ro-sec">Tournament</span>
            <select className="text-input" value={s.tourId} onChange={(e) => set({ tourId: e.target.value })}>
              <option value="">Newest one{auto ? ` (now ${auto.event ?? auto.name}${auto.division ? ' · ' + auto.division : ''})` : ''}</option>
              {ours.map((t) => (
                <option key={t.id} value={t.id}>{(t.event ?? t.name) + (t.division ? ' · ' + t.division : '')}</option>
              ))}
            </select>
          </label>

          <div className="ht-field">
            <span className="ro-sec">What it shows (top to bottom)</span>
            {[...s.parts, ...ALL_PARTS.filter((p) => !s.parts.includes(p))].map((p) => {
              const on = s.parts.includes(p);
              return (
                <div key={p} className={'ht-part' + (on ? ' shown' : '')}>
                  <button className={'btn toggle' + (on ? ' on' : '')} onClick={() => toggle(p)}>
                    <span className="dot" /> {PART_NAMES[p]}
                  </button>
                  <span className="spacer" />
                  {on && (
                    <>
                      <button className="btn icon" aria-label={'Move ' + PART_NAMES[p] + ' up'} disabled={s.parts.indexOf(p) === 0} onClick={() => move(p, -1)}>▲</button>
                      <button className="btn icon" aria-label={'Move ' + PART_NAMES[p] + ' down'} disabled={s.parts.indexOf(p) === s.parts.length - 1} onClick={() => move(p, 1)}>▼</button>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="ht-field">
            <span className="ro-sec">Games listed</span>
            <div className="row gap-s">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button key={n} className={'btn seg' + (s.lines === n ? ' on' : '')} onClick={() => set({ lines: n })}>{n}</button>
              ))}
            </div>
          </div>

          <div className="ht-field">
            <span className="ro-sec">Each game shows</span>
            <div className="row gap-s">
              <button className={'btn seg' + (s.showWhen ? ' on' : '')} onClick={() => set({ showWhen: true })}>Day, time, field</button>
              <button className={'btn seg' + (!s.showWhen ? ' on' : '')} onClick={() => set({ showWhen: false })}>Bracket or round</button>
            </div>
          </div>

          <label className="ht-field">
            <span className="ro-sec">My note</span>
            <textarea className="text-input" rows={3} value={s.note} placeholder="Anything you want on the home page, like “Team meeting 7am at the tent”" onChange={(e) => set({ note: e.target.value, parts: e.target.value.trim() && !s.parts.includes('note') ? [...s.parts, 'note'] : s.parts })} />
          </label>

          <div className="ht-field">
            <span className="ro-sec">Tapping the tile opens</span>
            <div className="row gap-s wrap">
              <button className={'btn seg' + (s.opens === 'schedule' ? ' on' : '')} onClick={() => set({ opens: 'schedule' })}>Full schedule</button>
              <button className={'btn seg' + (s.opens === 'stats' ? ' on' : '')} onClick={() => set({ opens: 'stats' })}>Stats</button>
              <button className={'btn seg' + (s.opens === 'rosters' ? ' on' : '')} onClick={() => set({ opens: 'rosters' })}>Rosters</button>
            </div>
          </div>

          <button className="btn ghost-text" onClick={() => { setS(DEFAULT_TILE); saveTile(DEFAULT_TILE); }}>Put it back to the start</button>
        </section>

        <section className="ht-preview">
          <span className="ro-sec">Preview</span>
          <div className="menu-tile schedule-tile ht-tile">
            <TileBody s={s} data={tours ? tileData(tours, s) : null} loading={!tours} />
          </div>
          <p className="muted small">The schedule itself (games, times, fields) comes from Build › Rosters › 📅 Schedule.</p>
        </section>
      </div>
    </div>
  );
}
