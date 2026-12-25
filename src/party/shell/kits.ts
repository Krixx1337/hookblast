import { MODS } from '../sim/mods';
import type { Rules } from '../sim/rules';
import type { Kit, ModId, WeaponId } from '../sim/types';

/** Choosing a weapon in the playground. */

export const WEAPON_NAMES: Readonly<Record<WeaponId, string>> = { grenade: 'Grenade', hammer: 'Hammer', boomerang: 'Boomerang', laser: 'Laser', yank: 'Yank Orb', spear: 'Spear' };
/** In the order of their number keys. */
export const WEAPON_IDS = Object.keys(WEAPON_NAMES) as WeaponId[];

/** `slot` is a number key: the weapon, or its next modifier if they hold it already. */
export type Press = { slot: number } | { weapon: 1 | -1 } | { mod: 1 | -1 };

/** What fits a weapon, plain first. Nobody freezes where weapons don't hurt. */
export const modsOf = (weapon: WeaponId, { hurt }: Pick<Rules, 'hurt'>): (ModId | undefined)[] =>
  [undefined, ...(Object.keys(MODS) as ModId[]).filter((mod) => MODS[mod].weapons.includes(weapon) && (hurt || MODS[mod].effect !== 'freeze'))];

const around = <T>(all: readonly T[], now: T, by: number): T => all[(all.indexOf(now) + by + all.length) % all.length];

/** The kit somebody gets for this press. */
export function picked({ weapon, mod }: Kit, press: Press, rules: Pick<Rules, 'hurt'>): Kit | undefined {
  const next = 'slot' in press ? WEAPON_IDS[press.slot] : 'weapon' in press ? around(WEAPON_IDS, weapon, press.weapon) : weapon;
  if (!next) return undefined;
  if (next !== weapon) return { weapon: next };
  const nextMod = around(modsOf(weapon, rules), mod, 'mod' in press ? press.mod : 1);
  return { weapon, ...(nextMod && { mod: nextMod }) };
}

const DIGITS = ['Digit', 'Numpad'];

/** What a key means here. */
export function pressOf(code: string): Press | 'again' | undefined {
  if (code === 'KeyR') return 'again';
  const kind = DIGITS.find((name) => code.startsWith(name));
  const slot = kind ? Number(code.slice(kind.length)) - 1 : -1;
  return WEAPON_IDS[slot] && { slot };
}

/** The same for a controller's buttons: the D-pad, and the small one on the left. */
export const PAD_PRESSES: Readonly<Record<number, Press | 'again'>> = { 8: 'again', 12: { mod: -1 }, 13: { mod: 1 }, 14: { weapon: -1 }, 15: { weapon: 1 } };
