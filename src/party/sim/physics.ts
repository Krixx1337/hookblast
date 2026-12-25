import type { PhysicsTuning, Vec2 } from '@hookblast/physics';
import { MODS } from './mods';
import { BALLOON, BLAST, GRENADE, HAMMER, HITS, LASER, SPEAR, TUNING, YANK } from './tuning';
import type { ModId, Round } from './types';

/** The numbers a mode, twist or recipe may change, under `physics` in its rules. Everything else is the same everywhere. */
export interface Physics {
  /** Movement and hook. */
  move: Readonly<PhysicsTuning>;
  grenade: Readonly<typeof GRENADE>;
  hammer: Readonly<typeof HAMMER>;
  laser: Readonly<typeof LASER>;
  balloon: Readonly<typeof BALLOON>;
  yank: Readonly<typeof YANK>;
  spear: Readonly<typeof SPEAR>;
  /** A grenade's blast. */
  blast: Readonly<typeof BLAST>;
  /** How hard each weapon throws. `Rules.knock` turns all of them up or down. */
  hits: Readonly<typeof HITS>;
}

/** Maps, weapons and tiles are built around the size of a body, so that and how two of them bump stays. */
type Fixed = 'bodyHalfSize' | 'referenceTickRate' | `characterCollision${string}`;
const FIXED = /^(bodyHalfSize|referenceTickRate|characterCollision)/;
type Some<T> = { readonly [K in Exclude<keyof T, Fixed>]?: T[K] extends number ? number : Some<T[K]> };
/** Only what is different: `{ move: { gravity: 500 } }`. */
export type PhysicsChange = Some<Physics>;

/** What Party plays with: Teeworlds, and what `tuning.ts` does differently. */
export const PARTY: Physics = { move: TUNING, grenade: GRENADE, hammer: HAMMER, laser: LASER, balloon: BALLOON, yank: YANK, spear: SPEAR, blast: BLAST, hits: HITS };

/** The same numbers with some replaced. */
export function changed<T extends object>(numbers: T, change: object): T {
  const result = { ...numbers } as Record<string, unknown>;
  for (const [key, value] of Object.entries(change)) {
    const old = result[key];
    if (typeof old !== typeof value || FIXED.test(key)) throw new Error(`physics has no ${key} to change`);
    result[key] = typeof value === 'object' ? changed(old as object, value) : value;
  }
  return result as T;
}

const mixes = new WeakMap<Physics, WeakMap<PhysicsChange, Physics>>();

/** `changed`, but worked out only once, as this gets asked many times a tick. */
function mixed(physics: Physics, change: PhysicsChange): Physics {
  let known = mixes.get(physics);
  if (!known) mixes.set(physics, known = new WeakMap());
  let mix = known.get(change);
  if (!mix) known.set(change, mix = changed(physics, change));
  return mix;
}

/** The numbers that count at this spot, now. A weapon or shot's modifier takes precedence over local changes. */
export function physicsAt({ physics, spell, tick, areas }: Pick<Round, 'physics' | 'spell' | 'tick' | 'areas'>, spot: Vec2, mod?: ModId): Physics {
  let numbers = spell && tick >= spell.from && tick < spell.until ? mixed(physics, spell.change) : physics;
  // Area changes come after the spell. Later areas can override earlier ones where they overlap.
  for (const { x, y, radius, change } of areas) {
    if ((spot.x - x) ** 2 + (spot.y - y) ** 2 <= radius ** 2) numbers = mixed(numbers, change);
  }
  const change = mod && MODS[mod].change;
  return change ? mixed(numbers, change) : numbers;
}

/** How fast a spear flies, wound up this far. A click takes a few ticks too, so speed comes slowly at first, and a tap stays a tap. */
export const paceOf = ({ speed, fast }: Physics['spear'], charge = 0): number => speed + (fast - speed) * charge ** 2;

/** How many layers of breakable tiles a spear goes through, wound up this far. */
export const layersOf = ({ pins, layers }: Physics['spear'], charge = 0): number =>
  (charge < pins ? 0 : 1 + Math.floor((layers - 1) * (charge - pins) / (1 - pins) + 1e-6));
