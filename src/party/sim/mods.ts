import type { PhysicsChange } from './physics';
import type { ModId, WeaponId } from './types';

interface Mod {
  name: string;
  weapons: readonly WeaponId[];
  change?: PhysicsChange;
  /** How much farther its hits throw than the usual ones of the round. */
  harder?: number;
  effect?: 'freeze' | 'giant' | 'triple' | 'bomb';
}

export const MODS: Readonly<Record<ModId, Mod>> = {
  freeze: { name: 'Freeze', weapons: ['grenade', 'hammer', 'boomerang', 'laser'], effect: 'freeze' },
  strong: { name: 'Strong', weapons: ['hammer'], change: { hammer: { lunge: 350, lungeCap: 800 } }, harder: 1.5 },
  big: { name: 'Big', weapons: ['hammer', 'boomerang'], change: { hammer: { range: 190 } }, effect: 'giant' },
  quick: { name: 'Quick', weapons: ['grenade', 'hammer', 'laser'], change: { grenade: { reload: 20 }, hammer: { reload: 20 }, laser: { reload: 30 } } },
  triple: { name: 'Triple', weapons: ['boomerang'], effect: 'triple' },
  bomb: { name: 'Bomb', weapons: ['boomerang'], effect: 'bomb' },
};

export const effectOf = (mod?: ModId): Mod['effect'] => mod && MODS[mod].effect;
