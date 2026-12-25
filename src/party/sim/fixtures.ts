import { createCharacterState, vec, type Vec2 } from '@hookblast/physics';
import { createRound, step } from '.';
import { block, type Place } from './arenas/arena';
import type { State } from './state';
import { terrainOf } from './terrain';
import { BODY_HALF } from './tuning';
import type { ArenaId, EventId, Input, RoundEvent, RoundSetup } from './types';

/** Helpers for tests. */

export const idle: Input = { move: 0, aim: vec(1, 0), jump: false, hook: false, fire: false };
export const shoot: Input = { ...idle, fire: true };
/** How big a `room` is. */
const ROOM = { width: 1920, height: 1080 };
export const FLOOR = block('solid', 0, 620, ROOM.width, 50);

export function setup(event: EventId, arena: ArenaId, seed = 1, seats = 4): RoundSetup {
  return { event, arena, seed, difficulty: 'normal', drivers: Array.from({ length: seats }, () => ({ kind: 'human' })) };
}

/** A last-one-dry round on a floor of your choice, past the countdown and long before the tide. */
export function room(positions: readonly Vec2[], places: readonly Place[] = [FLOOR], event: EventId = 'dry'): State {
  const arena = { dry: 'raft', volley: 'court', fuse: 'dome', football: 'pitch', catch: 'range', paint: 'canvas', playground: 'playground' } as const;
  const round = createRound(setup(event, arena[event], 1, positions.length)) as State;
  round.tick = round.startsAt;
  round.nextCrate = Infinity;
  if (round.water !== undefined) round.water = 672;
  round.nextId = 1;
  round.returns = [];
  Object.assign(round, { size: ROOM });
  round.pendulums = [];
  round.geysers = [];
  round.areas = [];
  round.frost = [];
  round.blocks = places.map(place => ({ ...place, id: round.nextId++, broken: false }));
  round.players.forEach((player, seat) => Object.assign(player, createCharacterState(positions[seat]), { immuneUntil: 0 }));
  return round;
}

/** Run some ticks with the same inputs and collect everything that happened. */
export function run(round: State, ticks: number, inputs: readonly (Input | undefined)[] = []): RoundEvent[] {
  const events: RoundEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    step(round, inputs);
    events.push(...round.events);
  }
  return events;
}

export function only<T extends RoundEvent['type']>(events: readonly RoundEvent[], type: T): Extract<RoundEvent, { type: T }>[] {
  return events.filter((event): event is Extract<RoundEvent, { type: T }> => event.type === type);
}

/** Throws when a round has got itself into a state that makes no sense. */
export function check(round: State): void {
  const terrain = terrainOf(round);
  for (const { position, velocity, out, wobble, holding, heldBy, seat, caught } of round.players) {
    const numbers = [position.x, position.y, velocity.x, velocity.y, wobble];
    if (!numbers.every(Number.isFinite)) throw new Error(`Seat ${seat} is at ${numbers}`);
    if (!out && !caught && terrain.overlapsBox(position, BODY_HALF)) throw new Error(`Seat ${seat} is inside a block at ${numbers}`);
    if (holding !== undefined && round.players[holding].heldBy === undefined) throw new Error(`Seat ${seat} holds a rival who is free`);
    if (heldBy !== undefined && round.players[heldBy].holding !== seat) throw new Error(`Seat ${seat} is held by nobody`);
  }
  for (const shot of round.shots) if (!Number.isFinite(shot.position.x + shot.position.y)) throw new Error('Lost a shot');
}
