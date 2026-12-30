// Field Day's files are for anyone, so none of this may be in them, even where no screen shows it. Its build stops if
// any is (vite.config.ts). Found Dec 29: the whole Uprising list was in the first file every visitor downloads.
import { UPRISING } from '../track/uprising.ts';

const PRIVATE = [...UPRISING.players, ...UPRISING.coaches, ...UPRISING.staff, 'Seattle Uprising', 'Goldy', 'logistics.sewmischief.com', 'e.g. Viper'];

/** The private words in a file's text. */
export const privateIn = (text: string): string[] => PRIVATE.filter((w) => text.includes(w));
