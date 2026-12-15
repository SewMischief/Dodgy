import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { CrashScreen } from './components/CrashScreen';
import { startUpdates } from './lib/update';
import { startPageZoom } from './shell/pageZoom';
import './styles.css';

startUpdates();
startPageZoom();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
);
