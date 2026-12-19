// The watcher page (Plan B step 8): its own small page, so fans in the stands don't load the whole app.
import { createRoot } from 'react-dom/client';
import WatchApp from './WatchApp';
import '../fonts.css';
import './watch.css';

createRoot(document.getElementById('root')!).render(<WatchApp />);
