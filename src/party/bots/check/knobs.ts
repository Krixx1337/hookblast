import * as tuning from '../../sim/tuning';
import { HABITS } from '../habits';
import { SKILLS } from '../skill';
import { RANGES } from '../temper';

/** Everything that can be tried without editing, by path: `habits.sly.tricks`, `normal.reaction`, `temper.range.low`, `SLASH.reach`. */
const ROOTS: Record<string, unknown> = { habits: HABITS, ...SKILLS, temper: RANGES, ...tuning };
/** These had a character of their own once. */
const NAMES = ['pip', 'zest', 'mochi', 'taffy'];

export type Settings = Record<string, number>;

/** Has to run before anything of the game is loaded, as some of it works things out from these only once. */
export function turn(settings: Settings): void {
  for (const [path, value] of Object.entries(settings)) {
    const names = path.split('.');
    if (NAMES.includes(names[0])) throw new Error(`no such number: ${path}. Every bot rolls a temper now, so set what they can roll: temper.range.low, temper.range.high, or temper.range for both`);
    const last = names.pop()!;
    const home = names.reduce<unknown>((at, name) => (at as Record<string, unknown> | undefined)?.[name], ROOTS) as Record<string, unknown> | undefined;
    // The whole range at once: all bots get the same.
    if (home === RANGES && Object.hasOwn(RANGES, last) && Number.isFinite(value)) {
      home[last] = { low: value, high: value };
      continue;
    }
    if (!names.length || typeof home?.[last] !== 'number' || !Number.isFinite(value)) throw new Error(`no such number: ${path}=${value}. It starts with one of: ${Object.keys(ROOTS).filter(key => typeof ROOTS[key] === 'object').join(' ')}`);
    home[last] = value;
  }
  for (const [trait, { low, high }] of Object.entries(RANGES)) if (low > high) throw new Error(`temper.${trait} runs from ${low} to ${high}. Its low end has to be the lower one`);
}
