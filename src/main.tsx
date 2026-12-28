import { fontId, setFont } from './lib/font';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { CrashScreen } from './components/CrashScreen';
import TeamLock from './components/TeamLock';
import { startUpdates } from './lib/update';
import { holdDays } from './lib/usage';
import { startPageZoom } from './shell/pageZoom';
import './fonts.css';
import './styles.css';

startUpdates(holdDays);
startPageZoom();

// The picked font (Lexend unless Public Sans was picked) goes on the page before the first draw.
setFont(fontId());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <TeamLock>
        <App />
      </TeamLock>
    </CrashScreen>
  </StrictMode>,
);
