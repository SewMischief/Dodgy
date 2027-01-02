// What Play gets when it runs on its own page, with no app around it: the built-in fields in Lodge by day.
import { DEFAULT_LIBRARY } from '../lib/library';
import type { PlaySetup } from './setup';

export const alone: PlaySetup = {
  fields: [],
  library: DEFAULT_LIBRARY,
  // The same rule as index.html.
  phone: Math.min(screen.width, screen.height) < 600,
  look: 'lodgeday',
  colors: {
    '--bg': '#f3ede1', '--panel': '#fbf7ef', '--panel-2': '#efe7d8', '--line': '#e2d8c6', '--text': '#2e261d', '--muted': '#6f6150',
    '--accent': '#3f5a49', '--primary-bg': '#3f5a49', '--primary-text': '#fff', '--danger': '#b3261e', '--input-bg': '#fffdf8', '--lday-on': '#e2e9dc',
  },
};
