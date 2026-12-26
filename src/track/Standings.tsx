import { TeamBadge } from './badges';
import type { Standing } from './keys';
import type { Tournament } from './types';
import './rosters.css';

/** A bracket's teams with their records, best first. */
export default function Standings({ tour, teams }: { tour: Tournament; teams: Standing[] }) {
  return teams.map((r) => {
    const team = tour.teams.find((t) => t.id === r.id);
    const name = team?.name || 'Unknown team';
    return (
      <div key={r.id} className={'sc-bteam' + (team?.ours ? ' ours' : '')}>
        <TeamBadge name={name} size={24} />
        <span className="sc-bteam-name">{name}</span>
        <span className="muted small">{r.w || r.l ? `${r.w}-${r.l}` : ''}</span>
      </div>
    );
  });
}
