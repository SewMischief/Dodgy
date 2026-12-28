// Review › Games by bracket (Goldy, Dec 26): our games and our bracket in their own box, then everyone else's brackets
// and the finals, folded, one open at a time. Tracked games have a play button and open in Replay, or in the
// combined game when more than one scout logged them.
import { useState } from 'react';
import { SECTION_ICON } from '../lib/sectionIcons';
import { LINE_ICON } from '../lib/lineIcons';
import { TeamBadge } from '../track/badges';
import Standings from '../track/Standings';
import type { Tournament } from '../track/types';
import type { BracketView, GameGroup, GameLine } from './brackets';
import type { GameRow } from './games';

export default function GamesByBracket({ tour, view, onOpen }: { tour: Tournament; view: BracketView; onOpen: (r: GameRow) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const { ours, brackets, finals, other } = view;
  const name = (id: string) => tour.teams.find((t) => t.id === id)?.name ?? '?';

  const line = (l: GameLine, us = false) => {
    const [x, y] = l.score ?? [0, 0];
    const names = us ? `vs ${name(l.teams[1])}` : (
      <>
        <span className={x < y ? 'lost' : ''}>{name(l.teams[0])}</span> v <span className={y < x ? 'lost' : ''}>{name(l.teams[1])}</span>
      </>
    );
    const r = l.row;
    const info = [us && !/^bracket /i.test(l.round) && l.round, l.when, r && `${r.points} ${r.points === 1 ? 'point' : 'points'}`, r && r.copies > 1 && `${r.copies} scouts`, r && r.notes > 0 && `${r.notes} ${r.notes === 1 ? 'note' : 'notes'}`, r && r.toSettle > 0 && `${r.toSettle} to settle`].filter(Boolean).join(' · ');
    const body = (
      <>
        <span className={'rv-result' + (us && l.score ? (x > y ? ' win' : x < y ? ' loss' : '') : '')}>{l.score ? `${x}–${y}` : '–'}</span>
        <span className="rv-names">
          {names}
          {info && <small>{info}</small>}
        </span>
      </>
    );
    return r ? (
      <button key={l.key} className="rv-line" onClick={() => onOpen(r)}>
        {body}
        {SECTION_ICON.review}
      </button>
    ) : (
      <div key={l.key} className="rv-line">{body}</div>
    );
  };

  const group = (g: GameGroup, title = g.name) => {
    const replays = g.lines.filter((l) => l.row).length;
    const on = open === title;
    return (
      <div key={title} className="rv-group">
        <button className="fm-fold" onClick={() => setOpen(on ? null : title)} aria-expanded={on}>
          <b>
            {title} <small>{[g.lines.length === 1 ? '1 game' : `${g.lines.length} games`, replays > 0 && (replays === 1 ? '1 replay' : `${replays} replays`)].filter(Boolean).join(' · ')}</small>
          </b>
          <span className={on ? 'up' : ''}>{LINE_ICON.down}</span>
        </button>
        {on && (
          <div className="rv-open">
            <Standings tour={tour} teams={g.teams} />
            {g.lines.map((l) => line(l))}
          </div>
        )}
      </div>
    );
  };

  const everyone = brackets.length + finals.length + other.length > 0;
  return (
    <div className={'rv-cols' + (ours && everyone ? ' two' : '')}>
      {ours && (
        <section className="rv-ours">
          <div className="rv-us">
            <TeamBadge name={name(ours.teamId)} size={44} />
            <h2>
              {name(ours.teamId)}
              {ours.bracket && <small>{ours.bracket.name}</small>}
            </h2>
            <b>{ours.record}</b>
          </div>
          {ours.lines.map((l) => line(l, true))}
          {ours.bracket && (
            <>
              <div className="ro-sec">{ours.bracket.name}</div>
              <Standings tour={tour} teams={ours.bracket.teams} />
              {ours.bracket.lines.length > 0 && group(ours.bracket, `Rest of ${ours.bracket.name}`)}
            </>
          )}
        </section>
      )}
      {everyone && (
        <section>
          {brackets.length > 0 && <div className="ro-sec">{ours ? 'Other brackets' : 'Brackets'}</div>}
          {brackets.map((g) => group(g))}
          {finals.length > 0 && <div className="ro-sec">Finals</div>}
          {finals.map((g) => group(g))}
          {other.length > 0 && (brackets.length > 0 || finals.length > 0 || ours) && <div className="ro-sec">Other games</div>}
          {other.map((l) => line(l))}
        </section>
      )}
    </div>
  );
}
