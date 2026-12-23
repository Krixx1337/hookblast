import type { State } from '../state';
import type { EventId } from '../types';
import { catching } from './catch';
import { dry } from './dry';
import { football } from './football';
import { fuse } from './fuse';
import { paint } from './paint';
import { playground } from './playground';
import { volley } from './volley';

export interface GameEvent {
  countdown: number;
  start?(round: State): void;
  /** Runs before anyone moves. */
  prepare?(round: State): void;
  /** Judges the tick, after everything has moved. */
  judge(round: State): void;
  /** Takes over from `judge` once the round is decided, while the last knockout plays out. */
  epilogue?(round: State): void;
}

export const EVENTS: Readonly<Record<EventId, GameEvent>> = { dry, volley, fuse, football, catch: catching, paint, playground };
