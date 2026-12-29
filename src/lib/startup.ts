// Safe startup (Plan B step 1): the one-time steps that run as Dodgy opens, as one ordered list.
// Each step catches its own errors, so one failure can't stop the rest or leave the app on "Loading…".
// A failed step says so in plain words (on Home) and tries again next launch. Steps that move saved data
// (Plan B steps 4 and 5) are added to this list.
import type { BunkerType, Settings } from './types';

export interface StartupState {
  settings: Settings;
  library: BunkerType[];
}

export interface StartupStep {
  /** Plain words for the message if it fails ("Adding the 2026 NXL layouts"). */
  label: string;
  /** Saved in settings.seeded once the step has run, so it runs once. Leave out for quick checks run every launch. */
  once?: string;
  /** Run only after these steps have run (on this launch or an earlier one). */
  after?: string[];
  /** Nice to have: when it couldn't download on a weak signal, it says nothing and comes next time. */
  extra?: boolean;
  /** Run only when this is true. */
  when?: (s: Settings) => boolean;
  /** Returns whatever it changed. */
  run: (st: StartupState) => Promise<Partial<StartupState> | void> | Partial<StartupState> | void;
}

export interface StartupResult extends StartupState {
  /** Labels of the steps that failed this launch. */
  failed: string[];
}

export const hasFlag = (s: Settings, f: string) => !!s.seeded?.includes(f);
export const withFlags = (s: Settings, add: string[], drop: string[] = []): Settings => ({
  ...s,
  seeded: [...(s.seeded ?? []).filter((f) => !drop.includes(f) && !add.includes(f)), ...add],
});

/** A part of Dodgy that couldn't download, in Chrome's, Safari's, and Firefox's words. */
const noDownload = (e: unknown) => e instanceof TypeError && /dynamically imported module|importing a module script failed/i.test(e.message);

export async function runStartup(
  steps: StartupStep[],
  start: StartupState,
  save: { settings: (s: Settings) => unknown; library: (l: BunkerType[]) => unknown },
): Promise<StartupResult> {
  let st = start;
  const failed: string[] = [];
  for (const step of steps) {
    if (step.once && hasFlag(st.settings, step.once)) continue;
    if (step.after?.some((f) => !hasFlag(st.settings, f))) continue;
    if (step.when && !step.when(st.settings)) continue;
    try {
      const out = (await step.run(st)) ?? {};
      let settings = out.settings ?? st.settings;
      if (step.once) settings = withFlags(settings, [step.once]);
      if (out.library) await save.library(out.library);
      if (settings !== st.settings) await save.settings(settings);
      st = { settings, library: out.library ?? st.library };
    } catch (e) {
      console.warn(`${step.label} did not finish; it will try again next launch.`, e);
      if (!step.extra || !noDownload(e)) failed.push(step.label);
    }
  }
  return { ...st, failed };
}
