import { add, clampLength, length, normalizeOrZero, scale, type Vec2 } from '@hookblast/physics';
import { keepHand, noteTurn } from '../boomerangs';
import { effectOf } from '../mods';
import { alive, emit, type Body, type State } from '../state';
import { physicsAt, type Physics } from '../physics';
import { draw } from '../pools';
import { hasWeapon, kitOf, sameKit, type Pool } from '../rules';
import { KICK } from '../tuning';
import type { Input, ModId, WeaponId } from '../types';
import { boomerang, oneThrowMod } from './boomerang';
import { grenade } from './grenade';
import { hammer } from './hammer';
import { laser } from './laser';
import { spear } from './spear';

export interface Weapon {
  /** Ticks until the next shot. */
  reload(physics: Physics, mod?: ModId): number;
  /** Shots in a crate. */
  shots: number;
  /** Can recover a spent shot and handles running out itself. */
  returnsAmmo?: boolean;
  fire(round: State, player: Body): void;
  /** Takes over the trigger, for weapons that do more than go off. Returns true to fire. `pressed` on the tick it goes down. */
  hold?(round: State, player: Body, pressed: boolean): boolean;
}

export const turned = ({ x, y }: Vec2, angle: number): Vec2 =>
  ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });

/** Recoil impulse opposite aim for `kick`-modded weapons, preserving existing momentum. */
export function applyKick(round: State, player: Body, weapon: WeaponId, aim: Vec2, mod = player.mod): void {
  if (effectOf(mod) !== 'kick') return;
  const dir = normalizeOrZero(aim);
  const max = Math.max(physicsAt(round, player.position, mod).move.maxVelocity, length(player.velocity));
  player.velocity = clampLength(add(player.velocity, scale(dir, -KICK[weapon])), max);
}

export const WEAPONS: Readonly<Record<WeaponId, Weapon>> = { grenade, hammer, boomerang, laser, spear };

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
    const { weapon, mod, position, aim } = player;
    const { reload, fire, hold, returnsAmmo } = WEAPONS[weapon];
    if (hold ? !hold(round, player, pressed) : !input.fire || player.cooldown) continue;
    player.cooldown = player.reload = reload(physicsAt(round, position, mod), mod);
    // Whoever attacks can be hit again.
    player.safeUntil = undefined;
    emit(round, { type: 'fire', seat: player.seat, weapon, ...(mod && { mod }), position: { ...position }, aim: { ...aim }, ...(player.charge !== undefined && { charge: player.charge }) });
    fire(round, player);
    applyKick(round, player, weapon, aim, mod);
    if (--player.ammo <= 0 && !returnsAmmo) arm(round, player);
  }
}

export function equip(player: Body, weapon: WeaponId, mod?: ModId): void {
  if (weapon !== player.weapon) {
    player.charge = player.swing = player.turns = undefined;
    player.hand = weapon === 'boomerang' ? 1 : undefined;
    // Holding fire while the weapon changes is no reason to throw the new one.
    if (player.trigger === 'down') player.trigger = 'spent';
  }
  if (mod !== player.mod && (mod === 'freeze' || player.mod === 'freeze')) player.swing = undefined;
  player.weapon = weapon;
  player.mod = mod;
  player.kitUntil = undefined;
  player.ammo = WEAPONS[weapon].shots;
}

/** Everyone gets a kit of their own. No kit comes up twice before all have, and seats 0 and 2 face each other with the same one in teams, like 1 and 3. */
export function deal(round: State): void {
  const { loadout, teams, deal } = round.rules;
  const left: Pool[number][] = [];
  const kits = Array.from({ length: deal === 'same' ? 1 : teams ? 2 : round.players.length }, () => {
    if (!left.length) left.push(...loadout);
    const choice = draw(round, left);
    left.splice(left.indexOf(choice), 1);
    return kitOf(choice);
  });
  for (const player of round.players) {
    player.own = kits[player.seat % kits.length];
    arm(round, player);
  }
}

/** Hand over the kit they were dealt. */
export function arm({ rules }: State, player: Body): void {
  equip(player, player.own.weapon, player.own.mod);
  if (rules.endless) player.ammo = Infinity;
}

/** Restore the starting kit as timed pickups expire. */
export function rearm(round: State): void {
  for (const player of alive(round)) {
    if (player.kitUntil === undefined) {
      if (!round.rules.endless) continue;
      if (oneThrowMod(player) && player.weapon === player.own.weapon && !sameKit(player, player.own)) continue;
    } else if (round.tick < player.kitUntil) continue;
    arm(round, player);
  }
}
