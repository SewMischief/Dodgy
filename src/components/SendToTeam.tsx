import { useEffect, useState } from 'react';
import { intoEvent, teamsHere } from '../events/fromTrip';
import { loadEvent, saveEvent } from '../events/store';
import { compare, infoOf, listTrips, matchTrip, offered, sameTrip, sendTrip, tripInfo, tripProblem, whyNot, type Match, type Part, type TeamTrip, type TripList } from '../events/teamTrip';
import { setDefault } from '../events/teamTournament';
import type { DodgyEvent, TripInfo } from '../events/types';
import { formatDates } from '../lib/marks';
import { listText } from '../lib/names';
import { Sheet } from './Sheet';

const datesOf = (t: TripInfo) => formatDates(t.start || undefined, t.end || undefined) || t.end;
const valueOf = (t: TripInfo, part: Part) => (part === 'dates' ? datesOf(t) : t[part]);

/**
 * Send to team: shows exactly what the team's trip and this event will both have, and does it only on a tap. The two are
 * mixed (events/teamTrip.ts), so nothing the trip has is lost, and what only the trip has comes into the event too.
 */
export default function SendToTeam({ event, asDefault, onEvent, onTrip, onClose }: {
  event: DodgyEvent;
  /** And then makes it everyone's default tournament (events/teamTournament.ts). */
  asDefault: boolean;
  /** The event as saved, now that it knows its trip. */
  onEvent: (e: DodgyEvent) => void;
  /** Opens Team › Trip, which signs people in too. */
  onTrip: () => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<TripList | null>(null);
  const [here, setHere] = useState<Awaited<ReturnType<typeof teamsHere>>>();
  /** The trip picked by hand when the name didn't settle it: null is a new one. */
  const [picked, setPicked] = useState<TeamTrip | null>();
  /** A new trip's id, the same until that one is gone, so sending twice can't make two. */
  const [fresh, setFresh] = useState(() => crypto.randomUUID());
  /** Where the event's own is used, though the trip has something else. */
  const [ours, setOurs] = useState<Part[]>([]);
  const [say, setSay] = useState('');
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(true);
  const [done, setDone] = useState('');

  const refused = (a: { status: number; error: string }) => {
    setSignIn(a.status === 401);
    setSay(whyNot(a));
  };
  const keep = async (teamTrip: DodgyEvent['teamTrip']) => {
    const now = await loadEvent(event.id);
    if (!now) return;
    const next = { ...now, teamTrip };
    await saveEvent(next);
    onEvent(next);
  };
  /** Asks for the team's trips again. */
  const look = async (): Promise<TeamTrip[] | undefined> => {
    const [a, now = event] = await Promise.all([listTrips(), loadEvent(event.id)]);
    const found = await teamsHere(now);
    setHere(found);
    if (!a.ok) {
      refused(a);
      return undefined;
    }
    const trips = offered(a.value, now.teamTrip?.id);
    setList({ ...a.value, trips });
    const m = matchTrip(now, trips);
    if (m.kind === 'found') {
      const { id, version } = m.trip;
      const had = now.teamTrip?.id === id ? now.teamTrip : undefined;
      // When the two are the same, the next change starts from there. Otherwise this only learns that a send whose answer
      // was lost did get there: a trip found by its name isn't this event's until someone taps.
      if (compare(now, found.teams, m.trip, found.stays).same) {
        if (had?.version !== version) await keep({ id, version, was: { ...infoOf(m.trip), teams: tripInfo(now, found.teams).teams } });
      } else if (had?.version === 0) await keep({ ...had, version });
    }
    return trips;
  };
  const start = () => {
    setSay('');
    setBusy(true);
    void look().finally(() => setBusy(false));
  };
  useEffect(start, []);

  const match: Match | null = picked ? { kind: 'found', trip: picked } : picked === null ? { kind: 'new', id: fresh } : list && matchTrip(event, list.trips);
  const trip = match?.kind === 'found' ? match.trip : undefined;
  const mine = tripInfo(event, here?.teams ?? []);
  const both = trip && here && compare(event, here.teams, trip, here.stays, ours);
  // What it will be, so the page shows exactly what the team gets.
  const info = both?.info ?? mine;
  const problem = tripProblem(info);
  const some = (c?: { more: string[]; off: string[] }) => !!c && c.more.length + c.off.length > 0;
  const sends = !!list?.canSend && (match?.kind === 'new' || some(both?.forTeam));
  const brings = some(both?.forEvent);
  const same = !!trip && !sends && !brings;

  /** Sends it, and gives the trip as the team has it now. Nothing when it didn't go, and the page says why. */
  const send = async (): Promise<TeamTrip | undefined> => {
    const to = trip?.id ?? (match?.kind === 'new' ? match.id : undefined) ?? fresh;
    if (!trip) {
      // Another device may have sent it since this page opened.
      const seen = list?.trips ?? [];
      const trips = await look();
      if (!trips) return undefined;
      if (trips.some((t) => !seen.some((s) => s.id === t.id) && (t.id === to || sameTrip(event, t)))) {
        setPicked(undefined);
        setSay('The team already has this trip. Check what’s new.');
        return undefined;
      }
      // Kept before it goes: if the answer is lost, sending again reaches the same trip.
      await keep({ id: to, version: 0, was: info });
    }
    const a = await sendTrip(to, info, trip?.version ?? 0);
    if (a.ok) return a.value;
    if (a.status !== 409) {
      refused(a);
      return undefined;
    }
    if (!trip) {
      // An earlier send got there after all. If the trip isn't in the list now, it was taken off, and its id can't be used again.
      await keep({ id: to, version: 1, was: info });
      setFresh(crypto.randomUUID());
    }
    setPicked(undefined);
    setOurs([]);
    if ((await look())?.some((t) => t.id === to)) setSay('It changed on the team’s side just now. Check it again.');
    return undefined;
  };
  const go = async () => {
    setBusy(true);
    setSay('');
    const now = sends ? await send() : trip;
    if (now) {
      const next = await intoEvent(event.id, info, now);
      if (next) onEvent(next);
      if (!asDefault) setDone(sends ? 'Sent. The team sees it on Team › Trip.' : 'Added. This event has all of it now.');
      else {
        const a = await setDefault(now.id);
        if (a.ok) return onClose();
        // What went is there, so trying again only has to make it the default.
        setHere(await teamsHere(next ?? event));
        setList((l) => l && { ...l, trips: [...l.trips.filter((t) => t.id !== now.id), now] });
        setPicked(undefined);
        if (sends) setSay('The team has this now, but it isn’t the default yet. Try again.');
        else refused(a);
      }
    }
    setBusy(false);
  };
  const sure = !!trip || match?.kind === 'new';

  const row = (label: string, value: string, part?: Part) => (
    <p>
      <span className="muted small">{label}</span>
      <br />
      {value || <span className="muted">Not set yet</span>}
      {part && trip && both?.clash.includes(part) && (
        <>
          <br />
          <button className="btn small" onClick={() => setOurs(ours.includes(part) ? ours.filter((p) => p !== part) : [...ours, part])}>
            {ours.includes(part) ? `Use the trip’s: ${valueOf(trip, part)}` : `Use this event’s: ${valueOf(mine, part)}`}
          </button>
        </>
      )}
    </p>
  );
  const news = (label: string, words: string[] = []) => words.length > 0 && <p><b>{label}</b> {listText(words)}.</p>;
  return (
    <Sheet title={asDefault ? 'Make it everyone’s default' : 'Send to team'} onClose={onClose}>
      {done ? (
        <p role="status"><b>{done}</b></p>
      ) : (
        <>
          {(sends || !trip) && <p className="muted">This is all that goes. Rosters, notes, and to-dos stay on this device.</p>}
          {row('Name', info.name, 'name')}
          {row('Place', info.place, 'place')}
          {row('Dates', datesOf(info), 'dates')}
          {row(`Teams (${info.teams.length})`, info.teams.join(', '))}
          {match?.kind === 'ask' && list && (
            <>
              <p><b>Which trip is this?</b></p>
              <div className="event-pick">
                {list.trips.map((t) => <button key={t.id} className="btn big" onClick={() => setPicked(t)}>{t.name}</button>)}
                {list.canSend && <button className="btn big" onClick={() => setPicked(null)}>A new trip</button>}
              </div>
            </>
          )}
          {match?.kind === 'removed' && list?.canSend && (
            <p>This trip was removed from the team’s app. <button className="btn small" onClick={() => setPicked(null)}>Send it as a new one</button></p>
          )}
          {list && !list.canSend && <p>You can see trips on Team › Trip, but you can’t send them.</p>}
          {sends && news('New for the team:', both?.forTeam.more)}
          {sends && news('Comes off the trip:', both?.forTeam.off)}
          {news('New in this event:', both?.forEvent.more)}
          {news('Comes off this event:', both?.forEvent.off)}
          {trip && sends && <p className="muted small">Flights and the house stay as they are.</p>}
          {same && list?.canSend && <p>The team already has this.</p>}
          {problem && <p className="error">{problem}</p>}
        </>
      )}
      {say && !same && <p className="error" role="alert">{say}</p>}
      <div className="sheet-actions">
        {done || signIn || (same && list?.canSend && !asDefault) ? (
          <button className="btn primary" onClick={onTrip}>{signIn ? 'Open Team' : 'Open Trip'}</button>
        ) : !list && !busy ? (
          <button className="btn primary" onClick={start}>Try again</button>
        ) : (
          <button className="btn primary" disabled={busy || (sends && !!problem) || (asDefault ? !sure : !sends && !brings)} onClick={() => void go()}>
            {busy ? (!list ? 'Checking…' : sends ? 'Sending…' : 'Saving…') : asDefault ? 'Make it the default' : trip ? (sends || !brings ? 'Update the trip' : 'Add it here') : 'Send to team'}
          </button>
        )}
      </div>
    </Sheet>
  );
}
