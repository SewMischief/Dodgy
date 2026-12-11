import { lazy, Suspense, useEffect, useState } from 'react';
import HomeButton from '../components/HomeButton';
import PageTools from '../components/PageTools';
import { combineAll } from './merge';
import { listMatches, loadMatches, loadPrefs, loadTournaments } from './store';
import TeamsGrid from './TeamsGrid';
import type { Match, Tournament, TrackPrefs } from './types';
import './track.css';

const TeamProfile = lazy(() => import('./TeamProfile'));

interface Spot {
  team: string;
  player?: string;
}
const K_SPOT = 'dodgy:build:teams';

/** Build › Teams: the same team and player pages as Stats, but everything can be changed here. */
export default function TeamsScreen({ start, onBack }: { start?: string; onBack: () => void }) {
  const [stack, setStack] = useState<Spot[]>(() => {
    if (start) return [{ team: start }];
    try {
      return JSON.parse(localStorage.getItem(K_SPOT) ?? '[]') as Spot[];
    } catch {
      return [];
    }
  });
  const [tours, setTours] = useState<Tournament[] | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [prefs, setPrefs] = useState<TrackPrefs>();
  const [tourId, setTourId] = useState('');
  const spot = stack[stack.length - 1];

  useEffect(() => localStorage.setItem(K_SPOT, JSON.stringify(stack)), [stack]);
  useEffect(() => {
    if (spot) return;
    // Reload the list each time we come back to it, so renames and photos show.
    void (async () => {
      const t = await loadTournaments();
      setTours(t);
      setTourId((id) => id || t[0]?.id || '');
      const idx = await listMatches();
      setMatches(combineAll(await loadMatches(idx.map((m) => m.id))).map((c) => c.match));
      setPrefs(await loadPrefs());
    })();
  }, [spot]);

  if (spot) {
    return (
      <div className="track">
        <Suspense fallback={<div className="loading">Loading team…</div>}>
          <TeamProfile
            key={spot.team}
            teamKey={spot.team}
            player={spot.player}
            editable
            prefs={prefs}
            onBack={() => setStack((s) => (spot.player ? [...s.slice(0, -1), { team: spot.team }] : s.slice(0, -1)))}
            onTeam={(team) => setStack((s) => [...s, { team }])}
            onPlayer={(player) => setStack((s) => [...s.slice(0, -1), { team: spot.team, player }])}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="track">
      <div className="stats-page">
        <header className="topbar">
          <HomeButton />
          <button className="btn" onClick={onBack}>‹ Back</button>
          <h1>Teams</h1>
          <span className="tp-mode edit">✏️ Editing in Build</span>
          <PageTools page="team-pages" />
        </header>
        {!tours ? (
          <div className="loading">Loading…</div>
        ) : (
          <div className="stats-body">
            <div className="filters">
              <select value={tourId} onChange={(e) => setTourId(e.target.value)}>
                <option value="">Every tournament</option>
                {tours.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <TeamsGrid tours={tours} tourId={tourId} matches={matches} onOpen={(team) => setStack([{ team }])} />
          </div>
        )}
      </div>
    </div>
  );
}
