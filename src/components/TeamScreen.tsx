import { useEffect, useRef, useState, type RefObject } from 'react';
import { SECTION_ICON } from '../lib/sectionIcons';
import { LOGISTICS, teamAppUrl } from '../lib/logistics';
import { openedTeamApp } from '../lib/ticker';
import type { TeamMe } from '../lib/teamMe';
import type { TeamPage } from '../shell/modes';
import { homeEvent } from '../events/homeEvent';
import { DM_ICON, useDodgyItems } from './DodgyMenu';
import PageHead, { PageUp } from './PageHead';

const PAGES: Record<TeamPage, { title: string; tab: string; add?: { label: string; act: string } }> = {
  trip: { title: 'Trip', tab: 'team', add: { label: 'Add my travel', act: 'trip' } },
  info: { title: 'My info', tab: 'me', add: { label: 'Add my travel', act: 'trip' } },
  chat: { title: 'Chat', tab: 'messages' },
  money: { title: 'Money', tab: 'expenses', add: { label: 'Add an expense', act: 'expense' } },
};

/** What the team's app says about the person using it. */
interface TeamState {
  /** Signed in, so they have a profile and travel of their own. */
  signedIn: boolean;
  /** On the team, so they can see everyone's trip and add expenses. */
  approved: boolean;
  /** Can invite people. */
  owner: boolean;
  /** The trip's name. */
  title: string;
  /** Whose profile is open on Trip. */
  person?: string;
  /** The few things about them that Dodgy uses. */
  me?: TeamMe;
}

/** How long the team's app gets to say something before Dodgy says it can't be reached. */
const QUIET_MS = 10_000;

/**
 * Our own team's pages (Goldy, Dec 23): the trip, the chat, and the money. They are the team's own app, shown under
 * Dodgy's header and run from Dodgy's menu, so it looks like one app (Goldy, Dec 26). Our roster is the fourth page.
 */
export default function TeamScreen({ page, onPage, onMe, first }: {
  page: TeamPage;
  onPage: (p: TeamPage) => void;
  /** Who is signed in, each time the app says so. Undefined when nobody is. */
  onMe: (me?: TeamMe) => void;
  /** Something to ask for once they're signed in, then forgotten: Your profile opens my info ready to edit. */
  first: RefObject<string | undefined>;
}) {
  const [online, setOnline] = useState(navigator.onLine);
  const [state, setState] = useState<TeamState | null>(null);
  /** The app hasn't said a word in a while, though this device says it's online. It may still come. */
  const [quiet, setQuiet] = useState(false);
  const [tries, setTries] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const p = PAGES[page];
  // Later pages switch inside the open app, so it loads once.
  const [src] = useState(() => teamAppUrl(p.tab, document.documentElement.dataset.tone === 'dark'));
  const tell = (tab: string, act?: string, trip?: string) => frame.current?.contentWindow?.postMessage({ dodgy: { tab, act, trip } }, new URL(LOGISTICS).origin);
  /** The picked event's trip, if it was sent to the team (null: it wasn't). The app opens on it, once: after that, people pick there. */
  const [trip, setTrip] = useState<string | null>();
  const toldTrip = useRef(false);
  useEffect(() => void homeEvent().then(({ ev }) => setTrip(ev?.teamTrip?.version ? ev.teamTrip.id : null), () => setTrip(null)), []);

  useEffect(() => {
    openedTeamApp();
    const on = () => setOnline(true);
    const hear = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.origin === new URL(LOGISTICS).origin && e.data?.logistics) setState(e.data.logistics);
    };
    window.addEventListener('online', on);
    window.addEventListener('message', hear);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('message', hear);
    };
  }, []);
  useEffect(() => {
    if (!online || state) return;
    setQuiet(false);
    const t = window.setTimeout(() => setQuiet(true), QUIET_MS);
    return () => window.clearTimeout(t);
  }, [online, state, tries]);
  // Again each time the app speaks up: it may have been loading, or waiting for signal, when the page changed.
  useEffect(() => {
    if (trip === undefined) return;
    tell(p.tab, state?.signedIn ? first.current : undefined, toldTrip.current ? undefined : (trip ?? undefined));
    if (!state) return;
    if (state.signedIn) toldTrip.current = true;
    if (state.signedIn) first.current = undefined;
    onMe(state.signedIn ? state.me : undefined);
  }, [p.tab, state, trip]);
  // On an iPad, Trip's list is beside My info too.
  const person = page === 'trip' || page === 'info' ? state?.person : undefined;

  const go = (to: TeamPage, act?: string) => {
    onPage(to);
    tell(PAGES[to].tab, act);
  };
  useDodgyItems(
    state?.signedIn
      ? [
          { key: 'travel', label: 'My travel', icon: SECTION_ICON.trip, onClick: () => go('info', 'travel') },
          { key: 'info', label: 'My info', icon: SECTION_ICON.profile, onClick: () => go('info', 'top') },
          ...(state.approved ? [{ key: 'house', label: 'The house', icon: SECTION_ICON.home, onClick: () => go('trip', 'house') }] : []),
          ...(state.owner ? [{ key: 'people', label: 'Who can get in', icon: DM_ICON.lock, as: 'row' as const, onClick: () => go('trip', 'people') }, { key: 'usage', label: 'Dodgy use', icon: SECTION_ICON.stats, as: 'row' as const, onClick: () => go('trip', 'usage') }] : []),
        ]
      : null,
  );
  const canAdd = p.add?.act === 'expense' ? state?.approved : state?.signedIn;
  return (
    <div className="tm-page">
      <PageHead
        title={person || p.title}
        sub={person ? <PageUp to="Trip" onClick={() => go('trip', 'list')} /> : page === 'info' ? <PageUp to="Trip" onClick={() => go('trip')} /> : state?.title}
        add={p.add && canAdd && !person ? { label: p.add.label, onClick: () => tell(p.tab, p.add!.act) } : undefined}
      />
      {online && quiet && !state && (
        <div className="tm-quiet">
          <p>Can’t reach the team’s app. The signal may be weak.</p>
          <button className="btn" onClick={() => setTries(tries + 1)}>Try again</button>
        </div>
      )}
      {online ? <iframe key={tries} ref={frame} src={src} title="Our team" allow="clipboard-write" /> : <p>This page needs internet. It opens here once you have signal.</p>}
    </div>
  );
}
