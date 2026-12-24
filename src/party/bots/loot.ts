import type { Vec2 } from '@hookblast/physics';
import { mayTake, type Disc } from '../sim/boomerangs';
import { borrowed, sameKit } from '../sim/rules';
import type { Body, State } from '../sim/state';
import type { Player, Round } from '../sim/types';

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
