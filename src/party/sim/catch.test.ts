import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { catchesOf, createRound, finalCatch, step } from '.';
import { block } from './arenas/arena';
import { arenaOf } from './arenas';
import { idle, only, ROOM, room, run, setup, shoot } from './fixtures';
import { rulesOf } from './rules';
import type { State } from './state';
import { CATCH, LASER, TICK_RATE } from './tuning';
import type { BotId, Difficulty, Driver } from './types';

const HALL = arenaOf('range').build(() => 0).blocks;
/** Standing on the long floor of the real arena, whose left half has nothing in the way. */
const floor = (x: number) => vec(x, 977);
const hall = (...xs: number[]) => room(xs.map(floor), HALL, 'catch');

describe('zCatch', () => {
  it('catches on one hit, holds the victim, and reloads before the next shot', () => {
    const round = hall(100, 500, 800, 1500);
    const events = run(round, 2, [shoot]);
    expect(only(events, 'caught')).toMatchObject([{ seat: 1, by: 0 }]);
    expect(only(events, 'beam')).toHaveLength(1);
    expect(round.players[2].caught).toBeUndefined();
    run(round, LASER.reload, [shoot]);
    expect(catchesOf(round, 0)).toEqual([1, 2]);
    expect(round.over).toBe(false);
  });

  it('catches off a wall', () => {
    const aim = vec(Math.cos(Math.PI / 3), -Math.sin(Math.PI / 3));
    // Up to a low roof and down again: the bounce sits halfway between the two.
    const rise = 977 - 700;
    const round = room([floor(100), floor(100 + 2 * rise / Math.tan(Math.PI / 3))], [block('solid', 0, 992, ROOM.width, 88), block('solid', 0, 600, ROOM.width, 100)], 'catch');
    const [beam] = only(run(round, 1, [{ ...shoot, aim }]), 'beam');
    expect(beam.points).toHaveLength(3);
    expect(Math.abs(beam.points[1].y - 700)).toBeLessThan(1);
    expect(beam.hit).toBe(1);
    expect(round.players[1].caught?.by).toBe(0);
  });

  it('is blocked by cover', () => {
    // The bunker stands between them.
    const round = hall(700, 1200);
    expect(only(run(round, 1, [shoot]), 'beam')[0].hit).toBeUndefined();
    expect(round.players[1].caught).toBeUndefined();
  });

  it('frees everyone a caught catcher had, far from their enemies', () => {
    const round = hall(700, 100, 400, 1500);
    round.players[1].caught = { by: 0, tick: 0 };
    run(round, 1, [idle, idle, shoot]);
    expect(round.players[0].caught?.by).toBe(2);
    const { caught, safeUntil, position } = round.players[1];
    expect(caught).toBeUndefined();
    expect(safeUntil).toBeGreaterThan(round.tick + 40);
    expect(Math.hypot(position.x - 400, position.y - 977)).toBeGreaterThan(500);
  });

  it('protects the freed until time is up or they shoot', () => {
    for (const rash of [false, true]) {
      const round = hall(100, 500, 1500);
      round.players[1].safeUntil = round.tick + 60;
      run(round, 1, [shoot, rash ? { ...shoot, aim: vec(0, -1) } : idle]);
      expect(round.players[1].caught).toBeUndefined();
      run(round, LASER.reload, [shoot]);
      expect(!!round.players[1].caught).toBe(rash);
      run(round, LASER.reload, [shoot]);
      expect(round.players[1].caught?.by).toBe(0);
    }
  });

  it('lets only one of two who hit each other win it, either one', () => {
    const luck = [0, 0];
    for (let seed = 0; seed < 30; seed++) {
      const round = hall(100, 500, 1500);
      round.random = seed * 7919;
      run(round, 1, [shoot, { ...shoot, aim: vec(-1, 0) }]);
      const caught = round.players.filter(player => player.caught);
      expect(caught).toHaveLength(1);
      luck[caught[0].seat]++;
    }
    expect(Math.min(...luck)).toBeGreaterThan(5);
  });

  it('is won by holding everyone, or by holding the most when time is up', () => {
    const full = hall(100, 500, 1500);
    full.players[2].caught = { by: 0, tick: 0 };
    run(full, 1, [shoot]);
    expect(full).toMatchObject({ over: true, winners: [0] });

    const late = hall(100, 500, 800, 1500);
    late.players[1].caught = { by: 0, tick: 0 };
    late.players[2].caught = { by: 3, tick: 0 };
    late.clock = 2;
    run(late, 3);
    expect(late).toMatchObject({ over: true, winners: [0, 3] });
  });

  it('frees nobody in the final: whoever catches a catcher takes over everyone they had', () => {
    // The clock before the tick of the shot. The final starts with the tick that brings it to `final` seconds.
    for (const [clock, final] of [[CATCH.final * TICK_RATE + 2, false], [CATCH.final * TICK_RATE + 1, true], [200, true]] as const) {
      const round = hall(700, 100, 400, 1500);
      round.players[1].caught = { by: 0, tick: 0 };
      round.clock = clock;
      const events = run(round, 1, [idle, idle, shoot]);
      expect(finalCatch(round), `${clock}`).toBe(final);
      expect(only(events, 'freed'), `${clock}`).toHaveLength(final ? 0 : 1);
      expect(catchesOf(round, 0)).toEqual([]);
      expect(catchesOf(round, 2).sort(), `${clock}`).toEqual(final ? [0, 1] : [0]);
      expect(round.over).toBe(false);
    }
  });

  it('is won in the final by whoever took over the most, on time or by holding everyone', () => {
    const take = (clock: number) => {
      const round = hall(700, 100, 400, 1500);
      round.players[1].caught = { by: 0, tick: 0 };
      round.clock = clock;
      run(round, 1, [idle, idle, shoot]);
      return round;
    };
    const late = take(3);
    run(late, 2);
    expect(late).toMatchObject({ over: true, winners: [2] });

    const full = take(300);
    full.players[3].position = floor(700);
    run(full, LASER.reload + 1, [idle, idle, shoot]);
    expect(full).toMatchObject({ over: true, winners: [2] });
    expect(full.clock).toBeGreaterThan(0);
  });

  it('says once when the final begins', () => {
    const round = hall(100, 1500);
    round.clock = CATCH.final * TICK_RATE + 5;
    expect(only(run(round, 4), 'hurry')).toEqual([]);
    expect(finalCatch(round)).toBe(false);
    expect(only(run(round, 1), 'hurry')).toEqual([{ type: 'hurry', seconds: CATCH.final }]);
    expect(finalCatch(round)).toBe(true);
    expect(only(run(round, CATCH.final * TICK_RATE), 'hurry')).toEqual([]);
    expect(round.over).toBe(true);
    expect(finalCatch(round)).toBe(true);
    expect(finalCatch({ ...round, rules: rulesOf({ event: 'volley' }) })).toBe(false);
  });

  it('pulls a hooked rival out of cover, without wobble', () => {
    const round = hall(100, 450);
    run(round, 40, [{ ...idle, hook: true }]);
    expect(round.players[1].position.x).toBeLessThan(350);
    expect(round.players[1].wobble).toBe(0);
  });
});

it.each(['easy', 'normal', 'hard'] as Difficulty[])('bots on %s always finish, repeat exactly, and nobody gets lost', difficulty => {
  const drivers = (['pip', 'zest', 'mochi', 'taffy'] as BotId[]).map((bot): Driver => ({ kind: 'bot', bot }));
  for (let seed = 0; seed < 6; seed++) {
    const [a, b] = [1, 2].map(() => createRound({ ...setup('catch', 'range', seed), drivers, difficulty }) as State);
    while (!a.over) {
      step(a, []);
      if (seed === 0) step(b, []);
      expect(a.tick).toBeLessThanOrEqual(a.startsAt + CATCH.seconds * TICK_RATE + 1);
      for (const { seat, position: { x, y }, caught } of a.players) {
        expect(x > 0 && x < a.size.width && y > 0 && y < a.size.height, `seed ${seed}, seat ${seat} at ${x}, ${y}`).toBe(true);
        // Whoever holds somebody is free themselves, so everyone always has a way back.
        if (caught) expect(a.players[caught.by].caught).toBeUndefined();
      }
    }
    if (seed === 0) expect(b).toEqual(a);
  }
});
