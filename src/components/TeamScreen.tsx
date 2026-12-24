import { SECTION_ICON } from '../lib/sectionIcons';
import { ExpensesRow } from './ExpensesRow';
import { LogisticsRow, MessagesRow } from './LogisticsRow';

/** Our own team's page, from Home's Team bar (Goldy, Dec 23): messages, logistics, expenses, and our roster in one place. */
export default function TeamScreen({ onHome, onRoster }: { onHome: () => void; onRoster: () => void }) {
  return (
    <div className="home">
      <header className="home-head">
        <div className="brand">
          <button className="fm-back" onClick={onHome}>
            <span aria-hidden="true">‹</span> Home
          </button>
          <h1>Team</h1>
        </div>
      </header>
      <div className="team-list">
        <MessagesRow />
        <LogisticsRow />
        <ExpensesRow />
        <button className="team-row" onClick={onRoster}>
          {SECTION_ICON.profile}
          <span>
            <b>Roster</b>
            <small>Our players and numbers</small>
          </span>
        </button>
      </div>
    </div>
  );
}
