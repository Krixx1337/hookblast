import { length, normalizeOrZero } from '@hookblast/physics';
import { keepHand, noteTurn } from '../boomerangs';
import { alive, emit, type Body, type State } from '../state';
import { physicsAt, type Physics } from '../physics';
import { hasWeapon } from '../rules';
import type { Input, WeaponId } from '../types';
import { boomerang } from './boomerang';
import { grenade } from './grenade';
import { hammer } from './hammer';
import { laser } from './laser';

export interface Weapon {
  /** Ticks until the next shot. */
  reload(physics: Physics): number;
  /** Shots in a crate. */
  shots: number;
  fire(round: State, player: Body): void;
  /** Takes over the trigger, for weapons that do more than go off. Returns true to fire. `pressed` on the tick it goes down. */
  hold?(round: State, player: Body, pressed: boolean): boolean;
}

export const WEAPONS: Readonly<Record<WeaponId, Weapon>> = { grenade, hammer, boomerang, laser };

export function useWeapons(round: State, inputs: readonly Input[]): void {
  for (const player of round.players) {
    const input = inputs[player.seat];
    const before = player.aim;
    if (length(input.aim) > 0) player.aim = normalizeOrZero(input.aim);
    noteTurn(player, before);
    if (player.cooldown > 0) player.cooldown -= 1;
    keepHand(round, player);
    const pressed = input.fire && player.trigger === 'up';
    player.trigger = !input.fire ? 'up' : pressed ? 'down' : player.trigger;
    if (player.out || player.caught || round.over || !hasWeapon(round, player.seat)) {
      player.charge = undefined;
      continue;
    }
    const { weapon, position, aim } = player;
    const { reload, fire, hold } = WEAPONS[weapon];
    if (hold ? !hold(round, player, pressed) : !input.fire || player.cooldown) continue;
    player.cooldown = player.reload = reload(physicsAt(round, position));
    // Whoever attacks can be hit again.
    player.safeUntil = undefined;
    emit(round, { type: 'fire', seat: player.seat, weapon, position: { ...position }, aim: { ...aim }, ...(player.charge !== undefined && { charge: player.charge }) });
    fire(round, player);
    // What comes back is not used up yet.
    if (--player.ammo <= 0 && !hold) arm(round, player);
  }
}

export function equip(player: Body, weapon: WeaponId): void {
  if (weapon !== player.weapon) {
    player.charge = player.power = player.swing = player.turns = undefined;
    player.hand = weapon === 'boomerang' ? 1 : undefined;
    // Holding fire while the weapon changes is no reason to throw the new one.
    if (player.trigger === 'down') player.trigger = 'spent';
  }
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
