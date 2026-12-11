import { useState } from 'react';
import { cleanTeamCode, makeTeamCode, teamCodeOk } from '../lib/teamSync';

/** Type or make the team code everyone shares. Used in Notes and by the Sync button. */
export default function TeamCodeBox({ team, action, onUse, onBack }: { team?: string; action: string; onUse: (code: string) => void; onBack: () => void }) {
  const [code, setCode] = useState(team ?? '');
  return (
    <div className="who-box">
      <p className="small">Everyone on the team types the same team code. Make one here, then read it out to the others.</p>
      <div className="row gap-s wrap">
        <input className="text-input team-code-input" placeholder="Team code" autoCapitalize="none" autoCorrect="off" value={code} onChange={(e) => setCode(cleanTeamCode(e.target.value))} />
        <button className="btn" onClick={() => setCode(makeTeamCode())}>Make a new code</button>
      </div>
      <div className="row gap-s">
        <button className="btn primary" disabled={!teamCodeOk(code)} onClick={() => onUse(cleanTeamCode(code))}>{action}</button>
        <button className="btn" onClick={onBack}>Back</button>
      </div>
      {!teamCodeOk(code) && code && <p className="muted small">At least 8 letters or numbers.</p>}
    </div>
  );
}
