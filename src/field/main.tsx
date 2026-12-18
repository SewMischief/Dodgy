import { separateLocalStorage } from './storage';
separateLocalStorage();

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import FieldApp from './FieldApp';
import { CrashScreen } from '../components/CrashScreen';
import { holdUpdates, startUpdates } from '../lib/update';
import { startPageZoom } from '../shell/pageZoom';
import '../styles.css';

startUpdates();
// Nothing in the field program is ever "live", so a new version goes in the next time it's out of sight.
holdUpdates(false);
startPageZoom();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <FieldApp />
    </CrashScreen>
  </StrictMode>,
);
