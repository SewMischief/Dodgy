import { useEffect, useMemo, useState } from 'react';
import { TeamBadge } from './badges';
import { norm } from '../lib/names';
import { loadTeamFile, recordOf, teamDirectory } from './teams';
import type { Match, Tournament } from './types';
import './rosters.css';

/** Stats › Teams: every team we've seen, tap one to open its page. */
export default function TeamsGrid({ tours, tourId, matches, onOpen }: { tours: Tournament[]; tourId: string; matches: Match[]; onOpen: (key: string) => void }) {
  const [q, setQ] = useState('');
  const dir = useMemo(() => teamDirectory(tours, matches), [tours, matches]);
  const [notes, setNotes] = useState<Record<string, { n: number; photo?: string }>>({});
  useEffect(() => {
    void Promise.all(dir.map(async (e) => [e.key, await fileInfo(e.key)] as const)).then((r) => setNotes(Object.fromEntries(r)));
  }, [dir]);
  const inTour = tourId ? dir.filter((e) => e.seen.some((s) => s.tour.id === tourId)) : dir;
  const list = inTour.filter((e) => !q.trim() || e.key.includes(norm(q)));
  if (!dir.length) return <p className="muted pad">No teams yet. Add them in Build › Rosters.</p>;
  return (
    <div className="tp-grid-wrap">
      <div className="row gap wrap">
        <input className="tp-search" value={q} placeholder="Find a team" onChange={(e) => setQ(e.target.value)} />
        <span className="muted small">{inTour.length} teams{tourId ? ' in this tournament' : ''} · tap one for its page and notes</span>
      </div>
      <div className="tp-grid">
        {list.map((e) => {
          const vsUs = e.games.filter((g) => g.vsUs);
          return (
            <button key={e.key} className={'tp-card' + (e.ours ? ' ours' : '')} onClick={() => onOpen(e.key)}>
              <TeamBadge name={e.name} size={52} photo={notes[e.key]?.photo} />
              <span className="tp-card-text">
                <span className="tp-card-name">{e.ours ? '★ ' : ''}{e.name}</span>
                <span className="muted small">
                  {[e.games.length ? recordOf(e.games) : '', vsUs.length ? `${vsUs.length} vs us` : '', e.tracked.length ? `${e.tracked.length} tracked` : ''].filter(Boolean).join(' · ') || e.seen[0]?.tour.name}
                </span>
              </span>
              {notes[e.key]?.n ? <span className="tp-card-notes" title="Notes">📝 {notes[e.key].n}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

async function fileInfo(key: string) {
  const f = await loadTeamFile(key);
  return { n: f.notes.length + (f.plan?.trim() ? 1 : 0) + Object.values(f.players ?? {}).reduce((a, p) => a + p.notes.length, 0), photo: f.photo };
}

