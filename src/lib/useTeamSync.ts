import { useCallback, useEffect, useRef, useState } from 'react';
import type { Layout, LayoutNote, Settings } from './types';
import { applyRemote, deleteTeamNotes, onlineReady, sendTeamNotes, teamCodeOk, teamDiff, watchTeamNotes, type SyncStatus } from './teamSync';

/**
 * Keeps one layout's team notes in sync while Online is on.
 * apply() folds incoming notes into the layout (no Undo step); push() sends what the user changed.
 */
export function useTeamSync(layout: Layout | null, settings: Settings, apply: (fn: (notes: LayoutNote[]) => LayoutNote[]) => void) {
  const [status, setStatus] = useState<SyncStatus>('off');
  const team = settings.team ?? '';
  const on = !!settings.online && teamCodeOk(team) && onlineReady();
  const name = layout?.name ?? '';
  const notesRef = useRef<LayoutNote[]>([]);
  notesRef.current = layout?.notes ?? [];
  const applyRef = useRef(apply);
  applyRef.current = apply;

  useEffect(() => {
    if (!on || !name) {
      setStatus('off');
      return;
    }
    let uploaded = false;
    const stop = watchTeamNotes(
      team,
      name,
      (remote, fromServer) => {
        applyRef.current((notes) => applyRemote(notes, remote));
        // Once connected, send team notes written here before Online was on.
        if (fromServer && !uploaded) {
          uploaded = true;
          const there = new Set(remote.map((r) => r.id));
          void sendTeamNotes(team, name, notesRef.current.filter((n) => n.team && !there.has(n.id))).catch(() => setStatus('error'));
        }
      },
      setStatus,
    );
    const net = () => setStatus((s) => (s === 'off' || s === 'error' ? s : navigator.onLine ? 'connecting' : 'waiting'));
    window.addEventListener('online', net);
    window.addEventListener('offline', net);
    return () => {
      stop();
      window.removeEventListener('online', net);
      window.removeEventListener('offline', net);
    };
  }, [on, team, name]);

  const push = useCallback(
    (before: LayoutNote[], after: LayoutNote[]) => {
      if (!on || !name) return;
      const d = teamDiff(before, after);
      if (d.changed.length) void sendTeamNotes(team, name, d.changed).catch(() => setStatus('error'));
      if (d.removed.length) void deleteTeamNotes(team, name, d.removed).catch(() => setStatus('error'));
    },
    [on, team, name],
  );

  return { status, push, on };
}
