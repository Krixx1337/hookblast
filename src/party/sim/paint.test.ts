import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { block, type Place } from './arenas/arena';
import { explode } from './combat';
import { idle, only, room, run, setup } from './fixtures';
import { bare } from './paint';
import type { State } from './state';
import { PAINT } from './tuning';
import type { Input } from './types';

const FLOOR = block('solid', 0, 640, 1920, 64);

/** Two players far apart on a clean floor. */
function studio(places: readonly Place[] = [FLOOR]): State {
  const round = room([vec(208, 626), vec(1712, 626)], places, 'paint');
  round.paint = bare(round);
  return round;
}

/** By owner, straight from the edges. */
const tally = ({ paint, players }: State) => players.map(({ seat }) => paint!.edges.filter(({ owner }) => owner === seat).length);

function blast(round: State, x: number, y: number, owner: number): void {
  // A shot about to land, so that it goes off inside the step like any other.
  round.shots.push({ id: round.nextId++, kind: 'grenade', owner, position: vec(x, y - 30), velocity: vec(0, 1200), age: 10 });
  run(round, 3);
}

describe('Paint Fight', () => {
  it('has one edge per tile side in the open', () => {
    // Both sides of 60 tiles of floor, less 2 under a pillar that adds 2 x 3 sides and 2 on top.
    expect(studio([FLOOR, block('solid', 960, 544, 64, 96)]).paint!.edges).toHaveLength(120 - 2 + 6 + 2);
  });

  it('paints with a blast, and steals with the next one', () => {
    const round = studio();
    blast(round, 976, 640, 0);
    const mine = tally(round)[0];
    expect(mine).toBeGreaterThanOrEqual(6);
    blast(round, 976, 640, 1);
    expect(tally(round)).toEqual([1, mine]);
    expect(round.paint!.counts).toEqual([1, mine]);
  });

  it('does not paint through walls', () => {
    const round = studio([FLOOR, block('solid', 960, 448, 64, 192)]);
    blast(round, 930, 640, 0);
    const painted = round.paint!.edges.filter(({ owner, x }) => owner === 0 && x > 800);
    expect(painted.some(({ side }) => side === 3)).toBe(true);
    expect(painted.every(({ x }) => x <= 960)).toBe(true);
  });

  it('paints only the tile underfoot, and the wall next to you', () => {
    const round = studio([FLOOR, block('solid', 960, 448, 64, 192)]);
    run(round, 1);
    expect(tally(round)).toEqual([1, 1]);
    Object.assign(round.players[0].position, vec(946, 500));
    const events = only(run(round, 2, [{ ...idle, move: 1 }]), 'paint').filter(({ seat }) => seat === 0);
    expect(events.flatMap(({ edges }) => edges).map(i => round.paint!.edges[i].side)).toEqual([3]);
  });

  it('paints what a hook bites', () => {
    const round = studio([FLOOR, block('solid', 0, 320, 1920, 64)]);
    run(round, 25, [{ ...idle, aim: vec(0, -1), hook: true }]);
    expect(round.paint!.edges.some(({ side, owner }) => side === 2 && owner === 0)).toBe(true);
  });

  it('bursts in the attacker’s colour where a victim lands, further than a shot paints', () => {
    const round = studio();
    round.players[1].position = vec(1000, 626);
    run(round, 5);
    explode(round, vec(960, 626), 0, 'grenade');
    // Outside a step nothing is painted yet; hand the hit over as one would.
    round.paint!.soaked[1] = { by: 0, tick: round.tick };
    const drops = only(run(round, 90), 'paint').filter(({ how }) => how === 'drop');
    expect(drops).toHaveLength(1);
    expect(drops[0].seat).toBe(0);
    const wall = studio();
    blast(wall, 976, 640, 0);
    expect(drops[0].edges.length).toBeGreaterThan(tally(wall)[0]);
    expect(round.players[1].wobble).toBeGreaterThan(0);
    round.players[1].wobble = 5;
    run(round, 1);
    expect(round.players[1].wobble).toBe(PAINT.wobble);
  });

  it('pops a rival in the attacker’s colour where one hit is enough, also from the air', () => {
    const round = studio();
    Object.assign(round.rules, { strike: 'out', away: 60 });
    const spot = vec(1000, 500);
    round.players[1].position = spot;
    round.shots.push({ id: round.nextId++, kind: 'grenade', owner: 0, position: vec(960, 500), velocity: vec(1200, 0), age: 10 });
    const events = run(round, 10);
    expect(only(events, 'splash')).toMatchObject([{ seat: 1, by: 0 }]);
    const bursts = only(events, 'paint').filter(({ how }) => how === 'burst');
    expect(bursts).toHaveLength(1);
    expect(bursts[0].seat).toBe(0);
    // Gone means gone: no paint until they are back, and then only underfoot.
    const mine = tally(round)[1];
    run(round, 40);
    expect(round.players[1].out).toBeDefined();
    expect(tally(round)[1]).toBe(mine);
    const back = only(run(round, 40), 'paint');
    expect(round.players[1].out).toBeUndefined();
    expect(back.every(({ how }) => how === 'touch')).toBe(true);
    expect(round.paint!.counts).toEqual(tally(round));
  });

  it('bursts out of smashed ice, but not when it freezes or melts', () => {
    const round = studio();
    round.players[1].position = vec(1000, 626);
    run(round, 5);
    const shoot = (mod?: 'freeze') => {
      round.shots.push({ id: round.nextId++, kind: 'grenade', owner: 0, position: vec(960, 600), velocity: vec(600, 600), age: 10, ...(mod && { mod }) });
      return run(round, 10);
    };
    const first = shoot('freeze');
    expect(only(first, 'freeze')).toHaveLength(1);
    expect(only(first, 'paint').some(({ how }) => how === 'burst')).toBe(false);
    const second = shoot();
    expect(only(second, 'smash')).toHaveLength(1);
    expect(only(second, 'paint').filter(({ how }) => how === 'burst')).toMatchObject([{ seat: 0 }]);
  });

  it('splashes further in the last seconds', () => {
    const [early, late] = [PAINT.hurry + 100, PAINT.hurry - 100].map(clock => {
      const round = studio();
      round.clock = clock;
      blast(round, 976, 640, 0);
      return tally(round)[0];
    });
    expect(late).toBeGreaterThan(early);
  });

  it('keeps the counts right, ends on time, and gives ties to everybody', () => {
    const round = createRound(setup('paint', 'canvas', 3)) as State;
    const total = round.paint!.edges.length;
    while (!round.over && round.tick < 60 * 60) {
      const inputs = round.players.map(({ seat }): Input => {
        const angle = round.tick * 0.031 * (seat + 1);
        return { move: Math.sign(Math.sin(angle)), aim: vec(Math.cos(angle * 3), Math.sin(angle * 3)), jump: round.tick % 50 < 5, fire: true, hook: round.tick % 90 < 40 };
      });
      step(round, inputs);
      if (round.tick % 60 === 0) expect(round.paint!.counts).toEqual(tally(round));
    }
    expect(round.tick).toBe(round.startsAt + PAINT.seconds * 60);
    expect(tally(round).reduce((a, b) => a + b)).toBeGreaterThan(total * 0.3);
    const still = structuredClone(round.paint!.counts);
    run(round, 60, round.players.map(() => ({ ...idle, move: 1 })));
    expect(round.paint!.counts).toEqual(still);

    // Nobody moves: one tile each.
    const tied = studio();
    tied.clock = 5;
    run(tied, 5);
    expect(tied).toMatchObject({ over: true, winners: [0, 1] });
  });
});
