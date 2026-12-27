import { DM_ICON } from '../components/DodgyMenu';
import { planNews } from './news';
import { usePlans } from './plans';

/** The menu's row for newer plans while the Dodgy is red: what's new, and one tap to get it. */
export default function PlanNews({ onOpen }: { onOpen: (get: boolean) => void }) {
  const s = usePlans(false);
  const n = s && planNews(s);
  if (!n) return null;
  return (
    <button className="fm-news" onClick={() => onOpen(n.get)}>
      {n.get ? DM_ICON.refresh : DM_ICON.note}
      <span><b>{n.title}</b><small>{n.detail}</small></span>
    </button>
  );
}
