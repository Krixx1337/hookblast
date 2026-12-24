import type { Vec2 } from '@hookblast/physics';
import { mayTake, type Disc } from '../sim/boomerangs';
import { borrowed, sameKit } from '../sim/rules';
import type { Body, State } from '../sim/state';
import type { Player, Round } from '../sim/types';
import type { Mind } from './mind';

/** Something lying about, or on its way down. */
export interface Loot {
  position: Vec2;
  falling?: boolean;
}

/** What this player would like to have: crates for whoever has a grenade launcher or a hammer or laser of their own, or runs from the bomb, and boomerangs that others left lying. */
export function lootFor(round: Round, self: Player): readonly Loot[] {
  const { weapon, mod, seat } = self;
  // Hands are free for one while somebody else has the bomb.
  if (round.bomb) return round.bomb.holder !== seat && weapon === self.own.weapon ? round.crates : [];
  if (weapon !== 'grenade' && weapon !== 'boomerang') return borrowed(self) ? [] : round.crates.filter(crate => !sameKit(crate, self));
  const crates = weapon === 'grenade' ? round.crates : mod && borrowed(self) ? [] : round.crates.filter(crate => crate.weapon === 'boomerang' && crate.mod);
  const strays = round.shots.filter(shot => shot.stray && shot.owner !== seat && mayTake(round as State, self as Body, shot as Disc));
  return strays.length ? [...crates, ...strays] : crates;
}

/** Something stuck behind a block never arrives. */
const PATIENCE = 90;

/** Keep pulling in what the hook caught, but not forever. */
export function reelsIn(round: Round, mind: Mind, { reeling }: Body): boolean {
  if (reeling === undefined) {
    mind.reelSince = undefined;
    return false;
  }
  mind.reelSince ??= round.tick;
  if (round.tick - mind.reelSince < PATIENCE) return true;
  mind.crateAt = round.tick + PATIENCE * 2;
  return false;
}
