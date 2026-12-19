import { fontId, setFont } from '../lib/font';
import { separateLocalStorage } from './storage';
separateLocalStorage();

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import FieldApp from './FieldApp';
import { CrashScreen } from '../components/CrashScreen';
import { holdUpdates, startUpdates } from '../lib/update';
import { startPageZoom } from '../shell/pageZoom';
import '../fonts.css';
import '../styles.css';

startUpdates();
// Nothing in the field program is ever "live", so a new version goes in the next time it's out of sight.
holdUpdates(false);
startPageZoom();

// The picked font (Lexend unless Public Sans was picked) goes on the page before the first draw.
setFont(fontId());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <FieldApp />
    </CrashScreen>
  </StrictMode>,
);
