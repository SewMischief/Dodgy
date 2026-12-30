import { useEffect, useState } from 'react';
import type { Match, Tournament } from './types';
import { loadMatch, loadTournaments } from './store';
import { Ic } from '../lib/lineIcons';
import { useUnsaved } from './unsaved';

/**
 * Shown on a game's Review page right after Game over (Plan B step 2): the game is saved on this device,
 * Back to Live is one tap, and a backup of just this game is one more (part of finishing, never a reminder).
 */
export default function GameOverBar({ matchId, onLive }: { matchId: string; onLive: (tourId: string) => void }) {
  const [game, setGame] = useState<{ m: Match; t: Tournament } | null>(null);
  const [msg, setMsg] = useState('');
  const unsaved = useUnsaved();
  useEffect(() => {
    void Promise.all([loadMatch(matchId), loadTournaments(true)]).then(([m, ts]) => {
      const t = m && ts.find((x) => x.id === m.tournamentId);
      if (m && t) setGame({ m, t });
    });
  }, [matchId]);
  if (!game) return null;
  const backup = async () => {
    const { exportMatch } = await import('./io');
    const r = await exportMatch(game.m, game.t, true);
    setMsg(r === 'cancelled' ? '' : 'This game is backed up, with its notes and recordings.');
  };
  return (
    <div className="game-over" role="status">
      <div className="game-over-said">
        <b>Game over</b>
        {!unsaved && <span className="saved-badge"><Ic n="check" /> Saved on this device</span>}
      </div>
      <div className="game-over-do">
        {msg ? <span className="muted small">{msg}</span> : <button className="btn" onClick={() => void backup()}>Back up this game</button>}
        <button className="btn primary" onClick={() => onLive(game.t.id)}>Back to Live</button>
      </div>
    </div>
  );
}
