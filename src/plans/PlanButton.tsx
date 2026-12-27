import { DM_ICON } from '../components/DodgyMenu';
import { isTeamCopy } from '../lib/teamCopy';
import { tooNew } from './format';
import { usePlans } from './plans';
import { newer } from './sync';
import './plans.css';

/**
 * The button on Home that gets every newer plan and opens Team plans. It says what the tap does, so it never looks like an
 * announcement (Goldy, Dec 26). With nothing to do, nothing shows.
 */
export default function PlanButton({ onOpen }: { onOpen: (get: boolean) => void }) {
  const s = usePlans(120_000);
  if (!s?.reach) return null;
  const fresh = newer(s);
  const away = s.reach !== 'ok';
  const [text, get] =
    s.told.length || s.waiting.some((i) => i.refused && i.by === s.list?.me)
      ? ['Check your plan', false]
      : away
        ? [s.links.some((l) => isTeamCopy(l.local)) ? 'Try to update' : '', true]
        : [!fresh.length ? '' : fresh.some((p) => !tooNew(p.needs)) ? 'Update plans' : 'See new plans', true];
  if (!text) return null;
  return (
    <button className={'tp-update' + (away ? ' old' : '')} onClick={() => onOpen(get)}>
      {get && DM_ICON.refresh}
      {text}
    </button>
  );
}
