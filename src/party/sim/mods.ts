import type { PhysicsChange } from './physics';
import { BLAST, LASER, SPEAR } from './tuning';
import type { ModId, WeaponId } from './types';

interface Mod {
  name: string;
  weapons: readonly WeaponId[];
  change?: PhysicsChange;
  /** How much farther its hits throw than the usual ones of the round. */
  harder?: number;
  effect?: 'freeze' | 'giant' | 'triple' | 'bomb' | 'kick' | 'bounce' | 'pull';
}

export const MODS: Readonly<Record<ModId, Mod>> = {
  freeze: { name: 'Freeze', weapons: ['grenade', 'hammer', 'boomerang', 'laser', 'spear'], effect: 'freeze' },
  strong: { name: 'Strong', weapons: ['hammer'], change: { hammer: { lunge: 350, lungeCap: 800 } }, harder: 1.5 },
  big: {
    name: 'Big',
    weapons: ['grenade', 'hammer', 'boomerang', 'spear'],
    change: {
      hammer: { range: 190 },
      blast: { radius: Math.round(BLAST.radius * 1.45), core: Math.round(BLAST.core * 1.45), bite: Math.round(BLAST.bite * 1.45) },
      spear: { cut: Math.round(SPEAR.cut * 1.5), radius: Math.round(SPEAR.radius * 1.5) },
    },
    effect: 'giant',
  },
  quick: {
    name: 'Quick',
    weapons: ['grenade', 'hammer', 'boomerang', 'laser', 'spear'],
    change: {
      grenade: { reload: 20 },
      hammer: { reload: 20 },
      laser: { reload: 30 },
      spear: { reload: Math.round(SPEAR.reload * 0.65), windUp: Math.round(SPEAR.windUp * 0.65) },
    },
  },
  triple: { name: 'Triple', weapons: ['grenade', 'boomerang', 'laser', 'spear'], effect: 'triple' },
  bomb: { name: 'Bomb', weapons: ['boomerang'], effect: 'bomb' },
  kick: { name: 'Kick', weapons: ['grenade', 'hammer', 'boomerang', 'laser', 'spear'], effect: 'kick' },
  bounce: {
    name: 'Bounce',
    weapons: ['grenade', 'boomerang', 'laser', 'spear'],
    change: { laser: { bounces: LASER.bounces + 2 } },
    effect: 'bounce',
  },
  pull: { name: 'Pull', weapons: ['grenade', 'hammer', 'boomerang', 'laser'], effect: 'pull' },
};

export const effectOf = (mod?: ModId): Mod['effect'] => mod && MODS[mod].effect;
