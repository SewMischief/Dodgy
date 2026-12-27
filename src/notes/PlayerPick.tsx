import { useEffect, useState } from 'react';
import { norm } from '../lib/names';
import { loadTournaments } from '../track/store';
import { findTeam, latestRoster, playerKey, teamDirectory, type TeamEntry } from '../track/teams';
import type { Player } from '../track/types';
import { notesTeam } from './box';
import { lastYear, teamsNow } from './teamNotes';

const MOST = 30;

/** Picks the player a quick note is about, from any page: the page's team first (Uprising anywhere else), and a search for everyone else. */
export default function PlayerPick({ team, onPick }: { team?: string; onPick: (place: { team: string; player: string }, name: string) => void }) {
  const [dir, setDir] = useState<TeamEntry[]>();
  const [q, setQ] = useState('');
  useEffect(() => void loadTournaments().then((t) => setDir(teamDirectory(t, []))), []);
  if (!dir) return null;
  const words = norm(q).split(' ').filter(Boolean);
  const now = teamsNow(dir);
  const own = (team ? findTeam(dir, team) : findTeam(now, norm(notesTeam() ?? ''))) ?? now.find((t) => t.ours);
  const of = (t: TeamEntry) => latestRoster(t).filter((p) => p.name.trim()).map((p) => ({ t, p }));
  const has = ({ t, p }: { t: TeamEntry; p: Player }) => words.every((w) => norm(`${p.number} ${p.name} ${t.name}`).includes(w));
  const all = words.length ? now.flatMap(of).filter(has) : own ? of(own) : [];
  return (
    <div className="nt-pick">
      <input className="text-input" type="search" placeholder={`${own?.name ?? 'Player'}, or search anyone`} aria-label="Search players" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="nt-players">
        {all.slice(0, MOST).map(({ t, p }) => (
          <button key={t.key + ' ' + playerKey(p)} className="nt-chip" onClick={() => onPick({ team: t.key, player: playerKey(p) }, p.name)}>
            {p.number && `#${p.number} `}{p.name}
            {t !== own && <small>{t.name}{lastYear(t) < lastYear(now[0]) && ` ${lastYear(t)}`}</small>}
          </button>
        ))}
        {!all.length && <span className="nt-hint">No players found.</span>}
      </div>
    </div>
  );
}
