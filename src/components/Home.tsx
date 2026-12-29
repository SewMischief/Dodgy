import { lazy, Suspense, useContext, useState } from 'react';
import PageHead from './PageHead';
import { ThemeContext } from './PageTools';
import { useDodgyItems } from './DodgyMenu';
import { SECTION_ICON } from '../lib/sectionIcons';
import { lookById } from '../lib/look';
import { blankEvent, saveEventInfo } from '../events/store';
import { pickEvent } from '../events/pick';
import type { EventHomeProps } from './EventHome';

const EventHome = lazy(() => import('./EventHome'));
const EventSheet = lazy(() => import('./EventSheet'));

/** Prep's first page, and Scout's Now while an event is Live: the current event and what it needs. */
export default function Home({ live, events }: { live: boolean; events: Omit<EventHomeProps, 'theme' | 'onNew' | 'onOver'> }) {
  const { theme } = useContext(ThemeContext);
  const [adding, setAdding] = useState(false);
  /** A new event shows as soon as it's made. */
  const [made, setMade] = useState(0);
  /** The page shows a finished event, which isn't next up. */
  const [over, setOver] = useState(false);
  useDodgyItems([{ key: 'events', label: 'All events', icon: SECTION_ICON.events, onClick: events.onBuild }]);
  return (
    <div className="menu">
      <PageHead page="home" title={live ? 'Now' : over ? 'Finished' : 'Next up'} add={{ label: 'New event', onClick: () => setAdding(true) }} />
      <Suspense fallback={<div className="ev-home" />}>
        <EventHome key={made} theme={lookById(theme).id} onNew={() => setAdding(true)} onOver={setOver} {...events} />
      </Suspense>
      {adding && (
        <Suspense fallback={null}>
          <EventSheet
            event={blankEvent()}
            isNew
            onSave={async (e) => {
              await saveEventInfo(e);
              pickEvent(e);
              setAdding(false);
              setMade(made + 1);
            }}
            onTeam={events.onTrip}
            onClose={() => setAdding(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
