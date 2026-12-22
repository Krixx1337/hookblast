import { TICK_RATE } from '../tuning';
import type { WeaponId } from '../types';
import { blink } from './blink';
import { gatling } from './gatling';
import { grenade } from './grenade';
import { shotgun } from './shotgun';
import type { WeaponDefinition } from './types';
import { vortex } from './vortex';

/** Slot order. Typed by id, so a new WeaponId doesn't compile until its definition is listed here. */
const BY_ID: Record<WeaponId, WeaponDefinition> = { grenade, shotgun, gatling, vortex, blink };

export const WEAPON_DEFINITIONS: readonly WeaponDefinition[] = Object.values(BY_ID);
export const WEAPON_ORDER: readonly WeaponId[] = WEAPON_DEFINITIONS.map(({ id }) => id);

export interface WeaponInfo {
  readonly id: WeaponId;
  readonly name: string;
  /** Seconds. */
  readonly reload: number;
}

export const WEAPONS: readonly WeaponInfo[] = WEAPON_DEFINITIONS.map(({ id, name, reloadTicks }) => ({
  id, name, reload: reloadTicks / TICK_RATE,
}));
