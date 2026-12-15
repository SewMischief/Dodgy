// A player's heat maps on their Scouting tab (Plan B step 6a): where they go off the break and where they get
// shot, on the newest tracked tournament's layout. Loaded only when the tab shows it.
import { useEffect, useState } from 'react';
import { loadLayout, loadLibrary } from '../lib/store';
import type { BunkerType, Layout } from '../lib/types';
import HeatField from './HeatField';
import type { HeatPt } from './stats';

export default function PlayerHeat({ breakout, shotAt, layoutId }: { breakout: HeatPt[]; shotAt: HeatPt[]; layoutId?: string }) {
  const [layout, setLayout] = useState<Layout | undefined>();
  const [library, setLibrary] = useState<BunkerType[] | null>(null);
  useEffect(() => {
    void (async () => {
      if (layoutId) setLayout(await loadLayout(layoutId));
      setLibrary(await loadLibrary());
    })();
  }, [layoutId]);
  if (!library) return null;
  return (
    <div className="profile-maps">
      <div>
        <h4>Where they go off the break ({breakout.length})</h4>
        <HeatField pts={breakout} layout={layout} library={library} dots small />
      </div>
      <div>
        <h4>Where they get shot ({shotAt.length})</h4>
        <HeatField pts={shotAt} layout={layout} library={library} small />
      </div>
    </div>
  );
}
