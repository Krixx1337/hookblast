import { length, normalizeOrZero } from '@hookblast/physics';
import { alive, emit, type Body, type State } from '../state';
import { hasWeapon } from '../rules';
import type { Input, WeaponId } from '../types';
import { boomerang } from './boomerang';
import { grenade } from './grenade';
import { hammer } from './hammer';
import { laser } from './laser';
import { scatter } from './scatter';
import { vortex } from './vortex';

export interface Weapon {
  /** Ticks until the next shot. */
  reload: number;
  /** Shots in a crate. */
  shots: number;
  fire(round: State, player: Body): void;
}

export const WEAPONS: Readonly<Record<WeaponId, Weapon>> = { grenade, scatter, vortex, hammer, boomerang, laser };

export function useWeapons(round: State, inputs: readonly Input[]): void {
  for (const player of round.players) {
    const input = inputs[player.seat];
    if (length(input.aim) > 0) player.aim = normalizeOrZero(input.aim);
    if (player.cooldown > 0) player.cooldown -= 1;
    if (player.out || player.caught || !input.fire || player.cooldown || !hasWeapon(round, player.seat)) continue;
    const { weapon, position, aim } = player;
    const { reload, fire } = WEAPONS[weapon];
    player.cooldown = player.reload = reload;
    emit(round, { type: 'fire', seat: player.seat, weapon, position: { ...position }, aim: { ...aim } });
    fire(round, player);
    if (--player.ammo <= 0) arm(round, player);
  }
}

export function equip(player: Body, weapon: WeaponId): void {
  player.weapon = weapon;
  player.ammo = WEAPONS[weapon].shots;
}

/** Hand over the mode's own weapon. */
export function arm({ rules }: State, player: Body): void {
  equip(player, rules.weapon);
  if (rules.endless) player.ammo = Infinity;
}

/** Where the usual weapon is endless, anything else goes away once its time is up. */
export function rearm(round: State): void {
  for (const player of alive(round)) {
    if (player.powerUntil !== undefined && round.tick < player.powerUntil) continue;
    player.powerUntil = undefined;
    arm(round, player);
  }
}
