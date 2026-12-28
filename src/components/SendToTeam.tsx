import { useEffect, useState } from 'react';
import { loadEvent, saveEvent } from '../events/store';
import { fillIn, listTrips, matchTrip, sameTrip, sendTrip, tripInfo, tripProblem, type Match, type TeamTrip, type TripList } from '../events/teamTrip';
import type { DodgyEvent } from '../events/types';
import { formatDates } from '../lib/marks';
import type { Team } from '../track/types';
import { Sheet } from './Sheet';

const AWAY = 'Couldn’t reach the team’s app. Nothing changed here, so try again with signal.';

/** Send to team: shows exactly what goes to Trip, and sends it only on a tap. Sending again updates the same trip. */
export default function SendToTeam({ event, teams, onEvent, onTrip, onClose }: {
  event: DodgyEvent;
  teams: Team[];
  /** The event as saved, now that it knows its trip. */
  onEvent: (e: DodgyEvent) => void;
  /** Opens Team › Trip, which signs people in too. */
  onTrip: () => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<TripList | null>(null);
  /** The trip picked by hand when the name didn't settle it: null is a new one. */
  const [picked, setPicked] = useState<TeamTrip | null | undefined>(undefined);
  const [say, setSay] = useState('');
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(true);
  const [sent, setSent] = useState(false);

  const refused = (status: number, error: string) => {
    setSignIn(status === 401);
    setSay(status === 401 ? 'Sign in on Team first, then come back.' : status ? error || 'The team’s app said no.' : AWAY);
  };
  const look = async () => {
    setBusy(true);
    const a = await listTrips();
    setBusy(false);
    if (a.ok) {
      setList(a.value);
      // Found: the event remembers its trip, so Trip opens on it, even when a send's answer was lost.
      const m = matchTrip(event, a.value.trips);
      if (m.kind === 'found' && (event.teamTrip?.id !== m.trip.id || !event.teamTrip.version)) await keep(m.trip.id, m.trip.version);
    } else refused(a.status, a.error);
    return a.ok;
  };
  useEffect(() => void look(), []);

  const found: Match | null = list && matchTrip(event, list.trips);
  const match: Match | null = picked ? { kind: 'found', trip: picked } : picked === null ? { kind: 'new' } : found;
  const trip = match?.kind === 'found' ? match.trip : undefined;
  // With gaps filled from the trip, so the page shows exactly what the team will have.
  const info = fillIn(tripInfo(event, teams), trip);
  const problem = tripProblem(info);
  const same = !!trip && sameTrip(trip, info);

  const keep = async (id: string, version: number) => {
    const now = await loadEvent(event.id);
    if (!now) return;
    const next = { ...now, teamTrip: { id, version } };
    await saveEvent(next);
    onEvent(next);
  };
  const send = async () => {
    if (!match || (match.kind !== 'found' && match.kind !== 'new')) return;
    setBusy(true);
    setSay('');
    const to = match.kind === 'found' ? match.trip.id : (match.id ?? crypto.randomUUID());
    // Kept before it goes: if the answer is lost, sending again reaches the same trip.
    if (!trip) await keep(to, 0);
    const a = await sendTrip(to, info, trip?.version ?? 0);
    if (a.ok) {
      await keep(to, a.value.version);
      setSent(true);
    } else if (a.status === 409) {
      setPicked(undefined);
      if (await look()) setSay('It changed on the team’s side just now. Check it, then send again.');
    } else refused(a.status, a.error);
    setBusy(false);
  };

  const row = (label: string, value: string) => (
    <p><span className="muted small">{label}</span><br />{value || <span className="muted">Not set yet</span>}</p>
  );
  return (
    <Sheet title="Send to team" onClose={onClose}>
      {sent ? (
        <p role="status"><b>Sent.</b> The team sees it on Team › Trip.</p>
      ) : (
        <>
          <p className="muted">This is all that goes. Rosters, notes, and to-dos stay on this device.</p>
          {row('Name', info.name)}
          {row('Place', info.place)}
          {row('Dates', formatDates(info.start || undefined, info.end || undefined))}
          {row(`Teams (${info.teams.length})`, info.teams.join(', '))}
          {match?.kind === 'ask' && list?.canSend && (
            <>
              <p><b>Which trip is this?</b></p>
              <div className="event-pick">
                {list.trips.map((t) => <button key={t.id} className="btn big" onClick={() => setPicked(t)}>{t.name}</button>)}
                <button className="btn big" onClick={() => setPicked(null)}>A new trip</button>
              </div>
            </>
          )}
          {match?.kind === 'removed' && list?.canSend && (
            <p>This trip was removed from the team’s app. <button className="link-btn" onClick={() => setPicked(null)}>Send it as a new one</button></p>
          )}
          {list && !list.canSend && <p>You can see trips on Team › Trip, but you can’t send them.</p>}
          {list?.canSend && trip && (same ? <p>The team already has this.</p> : (
            <p>
              This replaces “{trip.name}”{trip.by && `, last changed by ${trip.by}`}. The team sees now: {[trip.place || 'no place', formatDates(trip.start || undefined, trip.end || undefined) || 'no dates', `${trip.teams.length} ${trip.teams.length === 1 ? 'team' : 'teams'}`].join(', ')}. Flights and the house stay as they are.
            </p>
          ))}
          {problem && <p className="error">{problem}</p>}
        </>
      )}
      {say && <p className="error" role="alert">{say}</p>}
      <div className="sheet-actions">
        {sent || same || signIn ? (
          <button className="btn primary" onClick={onTrip}>{signIn ? 'Open Team' : 'Open Trip'}</button>
        ) : !list && !busy ? (
          <button className="btn primary" onClick={() => { setSay(''); void look(); }}>Try again</button>
        ) : (
          <button className="btn primary" disabled={busy || !!problem || !list?.canSend || (match?.kind !== 'found' && match?.kind !== 'new')} onClick={() => void send()}>
            {busy ? (list ? 'Sending…' : 'Checking…') : trip ? 'Update the trip' : 'Send to team'}
          </button>
        )}
      </div>
    </Sheet>
  );
}
