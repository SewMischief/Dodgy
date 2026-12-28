import { lazy, Suspense, useEffect, useState } from 'react';
import type { BunkerType } from '../lib/types';
import type { TrackPrefs } from './types';
import { loadPrefs, savePrefs } from './store';
import TrackHome from './TrackHome';
import TournamentScreen from './TournamentScreen';
import MatchScreen from './MatchScreen';
import BreakoutEditor from './BreakoutEditor';
import GameOverBar from './GameOverBar';
import { outdoorChanged } from './outdoor';
import './track.css';

const StatsScreen = lazy(() => import('./StatsScreen'));
const CombinedGame = lazy(() => import('../review/CombinedGame'));
const TeamProfile = lazy(() => import('./TeamProfile'));

import type { TrackScreen } from './screen';

export default function TrackApp({ library, start, title, onScreen, onExit }: { library: BunkerType[]; start?: TrackScreen; title?: string; onScreen: (s: TrackScreen) => void; onExit: () => void }) {
  const [screen, setScreen] = useState<TrackScreen>(start ?? { name: 'home' });
  const [prefs, setPrefs] = useState<TrackPrefs | null>(null);

  useEffect(() => {
    void loadPrefs().then(setPrefs);
  }, []);
  useEffect(() => {
    // The app saves where Track is as part of its one saved place, so it reopens right here.
    onScreen(screen);
  }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  // During a match the side bar steps aside so the field gets the whole screen.
  const focus = screen.name === 'match';
  useEffect(() => {
    if (!focus) return;
    document.documentElement.dataset.focus = 'match';
    return () => {
      delete document.documentElement.dataset.focus;
    };
  }, [focus]);

  const updatePrefs = (p: TrackPrefs) => {
    setPrefs(p);
    outdoorChanged(!!p.highContrast);
    void savePrefs(p);
  };

  const go = setScreen;
  const exit = onExit;

  if (!prefs) return <div className="loading">Loading…</div>;
  const hc = prefs.highContrast ? ' hc' : '';

  return (
    <div className={'track' + hc}>
      {screen.name === 'home' && <TrackHome title={title} prefs={prefs} onPrefs={updatePrefs} go={go} onExit={exit} />}
      {screen.name === 'tour' && <TournamentScreen key={screen.id} id={screen.id} tab={screen.tab ?? 'matches'} prefs={prefs} go={go} />}
      {screen.name === 'match' && (
        <MatchScreen key={screen.id} id={screen.id} library={library} prefs={prefs} onPrefs={updatePrefs} go={go} onBack={() => go(screen.back ?? { name: 'home' })} />
      )}
      {screen.name === 'breakout' && <BreakoutEditor key={screen.id} layoutId={screen.layoutId} id={screen.id} library={library} onBack={() => go(screen.back)} />}
      {screen.name === 'stats' && (
        <Suspense fallback={<div className="loading">Loading stats…</div>}>
          {screen.ended && screen.matchId && <GameOverBar matchId={screen.matchId} onLive={(id) => go({ name: 'tour', id })} />}
          <StatsScreen library={library} prefs={prefs} startMatch={screen.matchId} startTab={screen.tab} startTour={screen.tourId} onBack={() => (screen.back ? go(screen.back) : exit())} go={go} self={screen} />
        </Suspense>
      )}
      {screen.name === 'combined' && (
        <Suspense fallback={<div className="loading">Loading…</div>}>
          <CombinedGame key={screen.key} gameKey={screen.key} library={library} up={{ to: 'Stats', go: () => go(screen.back ?? { name: 'stats' }) }} />
        </Suspense>
      )}
      {screen.name === 'team' && (
        <Suspense fallback={<div className="loading">Loading team…</div>}>
          <TeamProfile
            key={screen.team}
            teamKey={screen.team}
            player={screen.player}
            editable={false}
            prefs={prefs}
            onBack={() => go(screen.player ? { ...screen, player: undefined } : screen.back ?? { name: 'stats', tab: 'teams' })}
            onTeam={(team) => go({ name: 'team', team, back: screen })}
            onPlayer={(player) => go({ ...screen, player })}
            onReplay={(matchId) => go({ name: 'stats', matchId, back: screen })}
          />
        </Suspense>
      )}
    </div>
  );
}
