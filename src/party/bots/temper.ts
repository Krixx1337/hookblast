import { distance } from '@hookblast/physics';
import { floorUnder } from '../sim/queries';
import { random } from '../sim/state';
import type { Player, Round, Seat } from '../sim/types';

/** How a bot plays. The skills are shared and say how well; this only says what it likes to do with them. */
export interface Temper {
  /** Distance it likes to fight from. */
  range: number;
  /** How hard it presses on until it is that close, 1 being normal. */
  drive: number;
  /** Pull of broad, high, quiet ground, 0–1. */
  caution: number;
  /** Pull of weapon crates, 0–1. */
  crates: number;
  /** How keen it is to hook rivals, 0–1. */
  grabs: number;
  /** Share of its shots meant for the floor instead of the body. */
  floorShots: number;
  /** Scales the pause between shots. Below 1 is trigger-happy. */
  rest: number;
  /** How keen it is on blast jumps, 0–1. */
  blasts: number;
  /** How keen it is on what a boomerang can do, 1 being normal. */
  likes: Readonly<Record<'throw' | 'slash' | 'parry' | 'curve' | 'orbit', number>>;
  /** How much it wants to go after a rival, about 0–1. */
  prey(round: Round, self: Player, rival: Player): number;
}

/** What a roll can come to, evenly from low to high. Try others without editing: `npm run bots -- dry --set temper.range.low=200`. */
export const RANGES = {
  range: { low: 130, high: 400 },
  drive: { low: 1, high: 2.8 },
  caution: { low: 0.35, high: 1 },
  crates: { low: 0.15, high: 0.7 },
  grabs: { low: 0.1, high: 1 },
  floorShots: { low: 0, high: 1 },
  rest: { low: 0.75, high: 1.2 },
  blasts: { low: 0.1, high: 1 },
  slash: { low: 0.7, high: 1.7 },
  parry: { low: 0.6, high: 1.7 },
  curve: { low: 0.3, high: 1.7 },
  orbit: { low: 0.6, high: 1.7 },
};
export type Trait = keyof typeof RANGES;
export const TRAITS = Object.keys(RANGES) as Trait[];

/** Match points first, then whoever is in the best shape right now. */
export function strength(round: Round, { seat, wobble, weapon }: Player): number {
  const points = round.setup.standings ?? [];
  const best = Math.max(1, ...points);
  return (points[seat] ?? 0) / best * 0.6 - Math.min(wobble, 1.5) * 0.35 + (weapon === 'grenade' ? 0 : 0.2);
}

/** Who it goes after. */
const PREY = {
  leader(round, self, rival) {
    const rivals = round.players.filter(player => player !== self && !player.out);
    return strength(round, rival) >= Math.max(...rivals.map(player => strength(round, player))) - 0.02 ? 1 : 0;
  },
  // Whoever is in reach, best of all already in the air.
  near: (round, self, { position }) =>
    Math.max(0, 1 - distance(self.position, position) / 700) + (floorUnder(round, position) ? 0 : 0.4),
  // Whoever stands on floor that can be shot out from under them.
  floor: (round, _self, { position }) => (floorUnder(round, position)?.block.kind === 'brittle' ? 0.6 : 0.1),
  wobbly(round, self, rival) {
    const wobbliest = Math.max(0.15, ...round.players.map(player => (player === self || player.out ? 0 : player.wobble)));
    return 1.3 * (rival.wobble / wobbliest) ** 2;
  },
} satisfies Record<string, Temper['prey']>;
export type PreyId = keyof typeof PREY;
export const PREYS = Object.keys(PREY) as PreyId[];

/** What a number comes to: the same one always the same. */
export function rollOf(seed: number): { after: PreyId; traits: Record<Trait, number> } {
  const dice = { random: seed };
  // The prey first, so that another trait at the end of the list leaves the rest of a roll alone.
  const after = PREYS[Math.floor(random(dice) * PREYS.length)];
  const traits = Object.fromEntries(TRAITS.map(trait => {
    const { low, high } = RANGES[trait];
    return [trait, low + (high - low) * random(dice)];
  })) as Record<Trait, number>;
  return { after, traits };
}

export function temperOf(seed: number): Temper {
  const { after, traits: { slash, parry, curve, orbit, ...rest } } = rollOf(seed);
  return { ...rest, likes: { throw: 1, slash, parry, curve, orbit }, prey: PREY[after] };
}

/** The number of whoever sits here. A match gives every bot its own; without one it is another every round and seat. */
export function seedOf({ players, setup }: Round, seat: Seat): number {
  const { driver } = players[seat];
  // Not what the bot's own generator starts from: its first chances would go with its traits.
  return driver.kind === 'bot' && driver.temper !== undefined ? driver.temper : Math.imul(setup.seed + 1, 0xc2b2ae35) ^ Math.imul(seat + 1, 0x27d4eb2f);
}
