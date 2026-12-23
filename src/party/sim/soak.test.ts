import { vec } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { ARENAS, createRound, step } from '.';
import { setup } from './fixtures';
import { random, type State } from './state';
import { terrainOf } from './terrain';
import { SKY, TUNING } from './tuning';
import { WIDTH, type Input } from './types';

/** Mashes buttons, holding each choice for a random while. */
function masher(seed: number): () => Input {
  const state = { random: seed * 7919 };
  let left = 0;
  let input: Input;
  return () => {
    if (left-- <= 0) {
      left = Math.floor(random(state) * 30);
      const angle = random(state) * Math.PI * 2;
      input = {
        move: Math.floor(random(state) * 3) - 1, aim: vec(Math.cos(angle), Math.sin(angle)),
        jump: random(state) < 0.4, fire: random(state) < 0.4, hook: random(state) < 0.5,
      };
    }
    return input;
  };
}

function check(round: State): void {
  const terrain = terrainOf(round);
  for (const { position, velocity, out, wobble, holding, heldBy, seat, caught } of round.players) {
    const numbers = [position.x, position.y, velocity.x, velocity.y, wobble];
    if (!numbers.every(Number.isFinite)) throw new Error(`Seat ${seat} is at ${numbers}`);
    if (!out && !caught && terrain.overlapsBox(position, TUNING.bodyHalfSize)) throw new Error(`Seat ${seat} is inside a block at ${numbers}`);
    if (holding !== undefined && round.players[holding].heldBy === undefined) throw new Error(`Seat ${seat} holds a rival who is free`);
    if (heldBy !== undefined && round.players[heldBy].holding !== seat) throw new Error(`Seat ${seat} is held by nobody`);
  }
  for (const shot of round.shots) if (!Number.isFinite(shot.position.x + shot.position.y)) throw new Error('Lost a shot');
}

const LONGEST = { dry: 60 * 60, volley: 85 * 60, fuse: 85 * 60, football: 128 * 60, catch: 100 * 60, paint: 60 * 60, playground: 40 * 60 };

it.each(ARENAS)('survives button mashing on $id, and ends', ({ id, event }) => {
  for (let seed = 0; seed < 40; seed++) {
    const round = createRound(setup(event, id, seed)) as State;
    const mashers = [0, 1, 2, 3].map(seat => masher(seed * 4 + seat + 1));
    while (!round.over && round.tick < LONGEST[event]) {
      step(round, mashers.map(mash => mash()));
      try {
        check(round);
      } catch (error) {
        throw new Error(`${id}, seed ${seed}, tick ${round.tick}: ${error}`);
      }
    }
    const { winners, score } = structuredClone(round);
    for (let i = 0; round.over && i < 240; i++) {
      step(round, mashers.map(mash => mash()));
      check(round);
    }
    expect(round).toMatchObject({ winners, score });
    expect(round.over).toBe(event !== 'playground');
    expect(round.players.every(({ position }) => position.x > -2000 && position.x < WIDTH + 2000 && position.y >= SKY)).toBe(true);
  }
});
