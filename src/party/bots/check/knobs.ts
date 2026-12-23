import * as tuning from '../../sim/tuning';
import { HABITS } from '../habits';
import { PERSONALITIES } from '../personalities';
import { SKILLS } from '../skill';

/** Everything that can be tried without editing, by path: `habits.sly.tricks`, `normal.reaction`, `pip.likes.slash`, `SLASH.reach`. */
const ROOTS: Record<string, unknown> = { habits: HABITS, ...SKILLS, ...PERSONALITIES, ...tuning };

export type Settings = Record<string, number>;

/** Has to run before anything of the game is loaded, as some of it works things out from these only once. */
export function turn(settings: Settings): void {
  for (const [path, value] of Object.entries(settings)) {
    const names = path.split('.');
    const last = names.pop()!;
    const home = names.reduce<unknown>((at, name) => (at as Record<string, unknown> | undefined)?.[name], ROOTS) as Record<string, unknown> | undefined;
    if (!names.length || typeof home?.[last] !== 'number' || !Number.isFinite(value)) throw new Error(`no such number: ${path}=${value}. It starts with one of: ${Object.keys(ROOTS).filter(key => typeof ROOTS[key] === 'object').join(' ')}`);
    home[last] = value;
  }
}
