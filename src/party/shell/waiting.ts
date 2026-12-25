import { isStuck } from '../sim/ice';
import { finalCatch, isGone } from '../sim/queries';
import type { Round, Seat } from '../sim/types';

/** Seconds to take in your own splash before the rest hurries by. */
const BEAT = 1.3;
/** Whoever goes down shooting doesn't mean to stay. */
const REFLEX = 0.5;
const HOLD_TO_SKIP = 0.3;
const FAST = 8;
/** Whoever is caught may be back in any moment, so they have to be able to follow it. */
const BRISK = 3;

/** Why no person is playing right now: they are `out` for good, or `caught` (in a bubble or in frost) and may still be freed. */
export type Absence = 'out' | 'caught';

export interface Watching {
  /** Nothing while somebody still plays. */
  absence?: Absence;
  /** One person against bots. Nobody else could want to see it at normal speed. */
  alone: boolean;
  /** Somebody floats in the water, with balloons to throw. */
  duck: boolean;
  jump: boolean;
  fire: boolean;
}

export function absenceOf(round: Round, people: readonly Seat[]): Absence | undefined {
  const players = people.map((seat) => round.players[seat]);
  if (players.length === 0 || players.some((player) => !isGone(player) && !player.caught && !isStuck(round, player))) return undefined;
  return players.some((player) => !isGone(player)) && !finalCatch(round) ? 'caught' : 'out';
}

/** What to offer: `stay` to join in as a duck, or `skip` with how far the button has been held, 0 to 1. */
export type Offer = { kind: 'stay' } | { kind: 'skip'; held: number };

/** What happens to the clock while the round goes on without any people in it. */
export class Waiting {
  offer?: Offer;
  private speed = 1;
  private since = 0;
  private held = 0;
  private stays = false;
  /** Buttons may still be down from the fall itself. Only a new press counts. */
  private jumpReady = false;
  private fireReady = false;

  reset(): void {
    this.offer = undefined;
    this.speed = 1;
    this.since = this.held = 0;
    this.stays = this.jumpReady = this.fireReady = false;
  }

  /** Returns how many times faster the round should run. */
  update(seconds: number, now: Watching): number {
    if (now.absence) this.speed = this.watch(seconds, now) ? (now.absence === 'caught' ? BRISK : FAST) : 1;
    else this.reset();
    return this.speed;
  }

  /** Whether a frame may go on after a step. A fast one ends as soon as somebody is back in, so they start at normal speed. */
  carriesOn(absence: Absence | undefined): boolean {
    return this.speed === 1 || absence !== undefined;
  }

  /** Returns whether to hurry. */
  private watch(seconds: number, { alone, duck, jump, fire }: Watching): boolean {
    this.since += seconds;
    this.jumpReady ||= !jump;
    this.fireReady ||= !fire && this.since > REFLEX;
    this.held = this.jumpReady && jump ? this.held + seconds : 0;
    if (duck && fire && this.fireReady) this.stays = true;
    const skipping = this.held >= HOLD_TO_SKIP;
    if (alone && !this.stays) {
      this.offer = duck ? { kind: 'stay' } : undefined;
      return skipping || this.since > BEAT;
    }
    this.offer = { kind: 'skip', held: Math.min(1, this.held / HOLD_TO_SKIP) };
    return skipping;
  }
}
