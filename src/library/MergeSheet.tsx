// Plan B step 5: two Library teams or two people with the same PBLeagues number. Both are shown side by side and
// nothing merges until you pick which one to keep. "They're different" stops the question for that pair.
import { Sheet } from '../components/Sheet';
import { Avatar, TeamBadge } from '../track/badges';
import type { PlayerAt } from '../lib/pbl';
import type { LibraryTeam } from './types';
import { divisionOf } from './store';

export type Same = { kind: 'team'; a: LibraryTeam; b: LibraryTeam } | { kind: 'player'; a: PlayerAt; b: PlayerAt };

export const sameIds = (s: Same): [string, string] => (s.kind === 'team' ? [s.a.id, s.b.id] : [s.a.player.pid ?? s.a.player.id, s.b.player.pid ?? s.b.player.id]);
export const sameName = (s: Same, side: 'a' | 'b') => (s.kind === 'team' ? s[side].name : s[side].player.name || 'No name');

function TeamCard({ t }: { t: LibraryTeam }) {
  return (
    <>
      <TeamBadge name={t.name} size={44} />
      <b>{t.name}</b>
      <span className="muted small">{divisionOf(t)}{t.home ? ` · ${t.home}` : ''}</span>
      <span className="small">{t.players.length} players{t.former?.length ? `, ${t.former.length} former` : ''}</span>
    </>
  );
}

function PlayerCard({ p }: { p: PlayerAt }) {
  return (
    <>
      <Avatar p={p.player} size={44} />
      <b>#{p.player.number || '–'} {p.player.name || 'No name'}</b>
      <span className="muted small">{p.team.name}{p.former ? ' (former)' : ''}</span>
      {p.player.position && <span className="small">{p.player.position}</span>}
    </>
  );
}

export default function MergeSheet({ same, left, onKeep, onApart, onClose }: { same: Same; left: number; onKeep: (keep: 'a' | 'b') => void; onApart: () => void; onClose: () => void }) {
  const what = same.kind === 'team' ? 'team' : 'person';
  const num = same.kind === 'team' ? same.a.pbl : same.a.player.pbl;
  return (
    <Sheet title={`Same ${what}?`} onClose={onClose}>
      <p className="muted">Both have PBLeagues number {num}. Keep one and the other folds into it: every note, page, and game stays, and you can undo it in Your profile › Undo a data move.</p>
      <div className="merge-pair">
        {(['a', 'b'] as const).map((side) => (
          <div key={side} className="merge-card">
            {same.kind === 'team' ? <TeamCard t={same[side]} /> : <PlayerCard p={same[side]} />}
            <button className="btn primary" onClick={() => onKeep(side)}>Keep this one</button>
          </div>
        ))}
      </div>
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>Ask me later</button>
        <button className="btn" onClick={onApart}>They’re different</button>
      </div>
      {left > 1 && <p className="muted small">{left - 1} more after this.</p>}
    </Sheet>
  );
}
