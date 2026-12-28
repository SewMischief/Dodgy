import { useEffect, useState } from 'react';
import { useTeamPick } from '../events/teamPick';
import type { DodgyEvent } from '../events/types';
import { Ic } from '../lib/lineIcons';
import { TEAM_DEFAULT, TEAM_DEFAULT_EVENT } from '../lib/teamDefault';
import { tickerState } from '../lib/ticker';

const load = () => import('../events/teamTournament');
type App = Awaited<ReturnType<typeof load>>;

/**
 * Makes this event the tournament everyone's Dodgy leads with (Goldy, Dec 28: "Make that a button for me somewhere, that i
 * can click at my leisure"). Only someone who may send trips sees it, and nothing switches for anyone until it's tapped. It's
 * also what shows and hides the tournament: until then, teammates aren't offered it, and going back takes it away again.
 */
export default function TeamDefault({ event, onLook, say }: {
  event: DodgyEvent;
  /** The team doesn't have it the way it is here: shows what goes first. */
  onLook: () => void;
  say: (text: string) => void;
}) {
  const { id, can } = useTeamPick();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (tickerState()) void load().then((m) => m.askTeam());
  }, []);
  // A team's app from before it kept a default gives none.
  if (!can || id === undefined) return null;
  const pick = async (go: (m: App) => ReturnType<App['makeDefault']>) => {
    setBusy(true);
    const m = await load();
    const a = await go(m);
    setBusy(false);
    if (a === 'look') onLook();
    else if (!a.ok) say(m.whyNot(a));
  };
  if (id ? event.teamTrip?.id !== id : !event.layoutIds.includes(TEAM_DEFAULT!)) {
    return <button className="btn" disabled={busy} onClick={() => void pick((m) => m.makeDefault(event))}>Make it everyone’s default</button>;
  }
  return (
    <>
      <p><b><Ic n="check" /> Everyone’s default</b></p>
      {id && <button className="btn" disabled={busy} onClick={() => void pick((m) => m.setDefault(''))}>Go back to {TEAM_DEFAULT_EVENT}</button>}
    </>
  );
}
