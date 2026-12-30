import { teach, type Taught } from '../play/lessons';
import { asOneRun } from './breakoutPlay';
import { isPlanBreakout, loadBreakouts } from './store';

/** What Play's computer players learn on a layout: its breakouts that were picked in Teach the AI. */
export const taughtOn = async (layoutId: string): Promise<Taught> => teach((await loadBreakouts(layoutId)).map((b) => (isPlanBreakout(b) ? asOneRun(b) : b)));
