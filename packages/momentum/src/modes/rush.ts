import type { SimBody } from '../bodies';
import { DT } from '../tuning';
import type { BodyKind } from '../types';
import type { World } from '../world';
import { alive, reinforce } from './reinforcements';
import type { Mode } from './types';

export const RUSH = {
  seconds: 180,
  /** The first kill adds this much time, and each one after it a little less, so every run ends. */
  bonusSeconds: 2.4,
  bonusKeep: 0.985,
  /** Too little to show or matter. */
  leastBonus: 0.1,
  /** Bodies in the arena: this many at first, one more every `growEvery` seconds, up to `most`. */
  first: 7,
  growEvery: 9,
  most: 26,
  every: 0.7,
  crates: 5,
  /** Who comes from which second on, how often compared to the rest, and how many at once. */
  cast: [
    { kind: 'drone', from: 0, weight: 6, most: 12 },
    { kind: 'popper', from: 15, weight: 3, most: 6 },
    { kind: 'hunter', from: 30, weight: 2.5, most: 6 },
    { kind: 'bruiser', from: 50, weight: 1.5, most: 4 },
  ] as readonly { kind: BodyKind; from: number; weight: number; most: number }[],
} as const;

/** Three minutes in one arena. The floor breaks the chain, and the chain is what pays. */
export class Rush implements Mode {
  readonly goal = undefined;
  private bonus: number = RUSH.bonusSeconds;
  private nextIn = 0;

  constructor(private readonly world: World) {
    world.state.timeLeft = RUSH.seconds;
  }

  step(): void {
    const { world } = this;
    const { state } = world;
    if (world.control.awaitingInput) return;
    state.timeLeft = Math.max(0, (state.timeLeft ?? 0) - DT);
    if (state.timeLeft === 0) {
      world.vitals.finish('time-up');
      return;
    }
    this.nextIn -= DT;
    if (this.nextIn > 0) return;
    this.nextIn = RUSH.every;
    if (alive(world, 'crate') < RUSH.crates && reinforce(world, 'crate')) return;
    const wanted = Math.min(RUSH.most, RUSH.first + Math.floor(state.time / RUSH.growEvery));
    if (world.bodies.length - alive(world, 'crate') >= wanted) return;
    const kind = this.pick();
    if (kind) reinforce(world, kind);
  }

  killed(body: SimBody): void {
    const { world } = this;
    const seconds = this.bonus;
    this.bonus *= RUSH.bonusKeep;
    if (seconds < RUSH.leastBonus || world.state.timeLeft === undefined) return;
    world.state.timeLeft += seconds;
    world.emit({ type: 'time-bonus', position: { ...body.position }, seconds });
  }

  private pick(): BodyKind | undefined {
    const { world } = this;
    const cast = RUSH.cast.filter(({ kind, from, most }) => world.state.time >= from && alive(world, kind) < most);
    let left = world.random.next() * cast.reduce((sum, { weight }) => sum + weight, 0);
    return cast.find(({ weight }) => (left -= weight) < 0)?.kind;
  }
}
