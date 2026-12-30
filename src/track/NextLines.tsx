// Who's on next, in the sheet that ends a point (V1, Goldy's pick, Dec 29): each team's five from the point just
// played, and up to two it ran earlier in the game. A tap picks a whole line, and another tap lets it go.
import { Check } from '../components/Check';
import type { Fives, Next } from './lines';
import type { TeamKey } from './types';
import { isUnknown } from './unknown';
import './nextLines.css';

export interface LineTeam {
  k: TeamKey;
  name: string;
  color: string;
  fives: Fives;
}

export default function NextLines({ teams, number, who, next, onNext }: {
  teams: LineTeam[];
  number: (k: TeamKey, pid: string) => string;
  who: (k: TeamKey, pid: string) => string;
  next: Next;
  onNext: (next: Next) => void;
}) {
  return (
    <div className="nl">
      {teams.map(({ k, name, color, fives }) => {
        const rows = [...(fives.now ? [fives.now] : []), ...fives.before];
        return rows.length > 0 && (
          <div key={k} role="group" aria-label={`${name}, next point`}>
            <b>{name}, next point</b>
            {rows.map((ids) => {
              const on = next[k]?.join() === ids.join();
              return (
                <button key={ids.join()} className={'nl-row' + (on ? ' on' : '')} aria-pressed={on} aria-label={ids.map((x) => (isUnknown(x) ? 'someone' : who(k, x))).join(', ')} onClick={() => onNext({ ...next, [k]: on ? undefined : ids })}>
                  {ids.map((x) => (
                    <span key={x} className={'pk-num' + (isUnknown(x) ? ' unk' : '')} style={isUnknown(x) ? undefined : { borderColor: color }}>{isUnknown(x) ? '?' : number(k, x)}</span>
                  ))}
                  <span className="nl-end">{on ? <Check size={24} /> : ids === fives.now ? 'Just on' : ''}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
