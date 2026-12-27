import { useEffect } from 'react';
import { canChange, tooNew } from './format';
import { usePlans } from './plans';
import { newer } from './sync';
import { when } from './when';
import './plans.css';

/**
 * On a team copy, over the field: whose plan it is and whether it's the newest. It never changes the plan on screen;
 * a tap opens Team plans, where the newer one is.
 */
export default function PlanBar({ local, onAccess, onOpen }: {
  local: string;
  /** Whether this person may change the plan. Anyone else draws on a copy of their own. */
  onAccess: (can: boolean) => void;
  onOpen: () => void;
}) {
  const s = usePlans(120_000);
  const link = s?.links.find((l) => l.local === local);
  const can = !!s?.list && !!link && !link.gone && canChange(link.info, s.list);
  useEffect(() => {
    if (s) onAccess(can);
  }, [!!s, can]);
  if (!s || !link) return null;
  const p = link.info;
  const next = newer(s).find((x) => x.id === link.id);
  const [state, text] = link.gone
    ? ['old', 'Removed from the team’s plans']
    : next
      ? ['new', tooNew(next.needs) ? 'Newer one: update Dodgy first' : 'Newer one: tap to get it']
      : s.reach === 'away' || s.reach === 'signed-out'
        ? ['old', `May be old, checked ${s.list ? when(s.list.at) : 'never'}`]
        : ['', `${p.by}, ${when(p.at)}`];
  return (
    <button className={'tp-bar ' + state} onClick={onOpen}>
      <b>{p.game ? 'Game plan' : p.name}</b>
      <small>{text}</small>
    </button>
  );
}
