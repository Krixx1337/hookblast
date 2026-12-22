import type { State } from '../state';
import type { EventId } from '../types';
import { dry } from './dry';
import { playground } from './playground';

export interface GameEvent {
  countdown: number;
  start?(round: State): void;
  /** Judges the tick, after everything has moved. */
  judge(round: State): void;
}

export const EVENTS: Readonly<Partial<Record<EventId, GameEvent>>> = { dry, playground };
