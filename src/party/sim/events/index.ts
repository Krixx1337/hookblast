import type { Vec2 } from '@hookblast/physics';
import type { State } from '../state';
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
  /** Judges the tick, after everything has moved. */
  judge(round: State): void;
  /** Takes over from `judge` once the round is decided, while the last knockout plays out. */
  epilogue?(round: State): void;
  /** How a push lands on its ball, if it has one. Ignores what comes while the ball is not in play. */
  push?(round: State, push: Push): void;
}

export const EVENTS: Readonly<Record<EventId, GameEvent>> = { dry, volley, fuse, football, catch: catching, paint, playground };

/** Every weapon moves the ball through here, whatever game it is. */
export const pushBall = (round: State, push: Push): void => EVENTS[round.setup.event].push?.(round, push);
