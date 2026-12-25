import type { Vec2 } from '@hookblast/physics';
import { random, type State } from '../state';
import type { EventId, Seat, WeaponId } from '../types';
import { catching } from './catch';
import { dry } from './dry';
import { football } from './football';
import { fuse } from './fuse';
import { paint } from './paint';
import { playground } from './playground';
import { volley } from './volley';

/** What a weapon does to the ball: a blast somewhere near it, or a hit that sends it one `way`. At `strength` 1 nothing of its own flight is left. */
export type Push = { by: Seat; weapon: WeaponId } & ({ blast: Vec2 } | { way: Vec2; strength: number });

export interface GameEvent {
  countdown: number;
  start?(round: State): void;
  /** Runs before anyone moves. */
  prepare?(round: State): void;
  /** Judges what the mode brings along, after everything has moved. Who wins is up to the referee, but for the ball games. */
  judge(round: State): void;
  /** Takes over from `judge` once the round is decided, while the last knockout plays out. */
  epilogue?(round: State): void;
  /** Practice: a fresh start, once everybody is back in their places. */
  again?(round: State): void;
  /** How a push lands on its ball, if it has one. Ignores what comes while the ball is not in play. */
  push?(round: State, push: Push): void;
}

export const EVENTS: Readonly<Record<EventId, GameEvent>> = { dry, volley, fuse, football, catch: catching, paint, playground };

/** Every weapon moves the ball through here, whatever game it is. The weapons need this and events need them, so import this file before a single event. */
export function pushBall(round: State, push: Push): void {
  // The last of two hits in a tick would win, and that goes by seat. So luck decides if it counts.
  const earlier = 'way' in push ? round.events.filter(event => event.type === 'touch' && event.weapon).length : 0;
  if (earlier && random(round) * (earlier + 1) >= 1) return;
  EVENTS[round.setup.event].push?.(round, push);
}
