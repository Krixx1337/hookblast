import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { floorAt } from '../bots/survey';
import { createRound, step } from '.';
import { ARENAS } from './arenas';
import { mirror } from './arenas/arena';
import { gridOf, hanging, slab } from './arenas/grid';
import type { Disc } from './boomerangs';
import { groundsOf } from './explore';
import { FLOOR, idle, only, room, run, setup } from './fixtures';
import { goalOf, serveOf } from './beachball';
import { bare } from './paint';
import { SIZED } from './sizes';
import { floorOf, roofOf } from './sides';
import type { State } from './state';
import { terrainOf } from './terrain';
import { BODY_HALF, BODY_RADIUS, FOOTBALL, TILE } from './tuning';
import type { EventId, Size } from './types';

const SCREENS = { width: 5760, height: 1620 };

/** Three screens of floor, and somebody at either end. */
function wide(event: EventId = 'playground', size: Size = SCREENS): State {
  const round = room([vec(300, 606), vec(5000, 606)], [{ ...FLOOR, width: SCREENS.width }], event);
  return Object.assign(round, { size, water: undefined });
}

const sizedRound = (event: EventId, name: string): State => {
  const { arena } = SIZED.find(one => one.event === event && one.name === name)!;
  return createRound(setup(event, arena)) as State;
};

describe('the size of a map', () => {
  it('is what the arena says, and everything on it starts inside', () => {
    for (const { id, event, size } of ARENAS) {
      const round = createRound(setup(event, id)) as State;
      expect(round.size, id).toEqual({ width: size.cols * TILE, height: size.rows * TILE });
      for (const { x, y } of [...round.players.map(({ position }) => position), ...round.crateSpots.map(x => ({ x, y: 0 }))]) {
        expect(x > 0 && x < round.size.width && y >= 0 && y < round.size.height, `${id} ${x}, ${y}`).toBe(true);
      }
    }
  });

  it.each(SIZED)('hides no floor from bots: $event on a $name map', ({ event, arena }) => {
    const round = createRound(setup(event, arena)) as State;
    const grounds = groundsOf(round);
    expect(grounds.length).toBeGreaterThan(0);
    for (const { left, right, y } of grounds) {
      const spots = Array.from({ length: Math.floor((right - left) / TILE) }, (_, i) => vec(left + (i + 0.5) * TILE, y - BODY_RADIUS - 1));
      const free = spots.filter(spot => !terrainOf(round).overlapsBox(spot, BODY_HALF));
      expect(free.length).toBeGreaterThan(0);
      for (const spot of free) expect(floorAt(round, spot), `${spot.x}, ${y}`).toBeDefined();
    }
  });

  it('is how far crates and boomerangs get', () => {
    const left = (size?: Size) => {
      const round = wide('playground', size);
      round.crates.push({ id: 99, weapon: 'hammer', position: vec(4000, 590), falling: false });
      const disc: Disc = { id: 98, kind: 'boomerang', owner: 0, position: vec(4200, 500), velocity: vec(300, 0), age: 5, charge: 1, turnAt: 60, bounces: 0, struck: [] };
      round.shots.push(disc);
      run(round, 2);
      return { crates: round.crates.length, shots: round.shots.length };
    };
    expect(left()).toEqual({ crates: 1, shots: 1 });
    expect(left({ width: 1920, height: 1080 })).toEqual({ crates: 0, shots: 0 });
  });

  it('is what layouts turn around in', () => {
    const size = { cols: 100, rows: 50 };
    expect(gridOf(size).both([slab(0, 40, 10)]).map(({ x }) => x / TILE)).toEqual([0, 90]);
    expect(mirror({ blocks: [], spawns: [vec(32, 0)] }, size).spawns).toEqual([vec(99 * TILE, 0)]);
  });

  it('gives every tile of bamboo a number of its own, past the 60th column too', () => {
    const { bamboo } = gridOf({ cols: 100, rows: 50 });
    const stems = [...bamboo(hanging(5, 3, 4)), ...bamboo(hanging(65, 2, 4))].flatMap(({ stem }) => stem ?? []);
    expect(new Set(stems).size).toBe(stems.length);
  });

  it('makes everybody look towards its middle', () => {
    expect(createRound(setup('dry', SIZED.find(({ event, name }) => event === 'dry' && name === 'wide')!.arena)).players
      .every(({ position, aim }) => (75 * TILE - position.x) * aim.x > 0)).toBe(true);
  });

  it('puts a goal at either end, and the ball in the middle', () => {
    const round = sizedRound('football', 'wide');
    const { width } = round.size;
    const middle = { x: width / 2, y: floorOf(round) - FOOTBALL.serve };
    expect(round.ball!.position).toEqual(middle);
    for (const [x, team] of [[width - 100, 0], [100, 1]] as const) {
      while (round.tick < round.ball!.servedAt) step(round, []);
      Object.assign(round.ball!, { position: vec(x, goalOf(round).bottom - 124), velocity: vec() });
      expect(only(run(round, 1), 'point')).toMatchObject([{ team }]);
      run(round, FOOTBALL.celebrate);
      expect(round.ball!.position).toEqual(middle);
    }
  });

  it('measures goals and kick-off from the floor of the pitch, clear of its roof', () => {
    expect(goalOf(createRound(setup('football', 'pitch')))).toEqual({ depth: 160, top: 608, bottom: 864 });
    expect(serveOf(createRound(setup('football', 'pitch')))).toEqual({ x: 960, y: 300 });
    for (const name of ['small', 'wide', 'tall', 'large']) {
      const round = sizedRound('football', name);
      const floor = round.size.height - 3 * TILE;
      expect(floorOf(round), name).toBe(floor);
      expect(goalOf(round), name).toEqual({ depth: 160, top: floor - 384, bottom: floor - 128 });
      const { position, radius } = round.ball!;
      expect(position.y, name).toBeGreaterThanOrEqual(roofOf(round) + radius);
      expect(floor - position.y, name).toBeLessThanOrEqual(692);
      expect(name === 'small' || floor - position.y === 692, name).toBe(true);
    }
  });

  it('takes no platform, and nothing that moves, breaks or hangs, for the floor or the roof', () => {
    const round = sizedRound('football', 'tall');
    const [floor, roof, { width, height }] = [floorOf(round), roofOf(round), round.size];
    const extra = { ...round.blocks[0], x: 0, width };
    round.blocks.unshift(
      { ...extra, y: floor - 200, height: 64 }, { ...extra, y: floor - 100, height: height, kind: 'brittle' }, { ...extra, y: floor - 100, height: height, velocity: vec(10, 0) },
      { ...extra, y: floor - 100, height: height, load: 1 }, { ...extra, y: floor - 100, height: height, width: 200 }, { ...extra, y: 0, height: 300, kind: 'brittle' }, { ...extra, y: 100, height: 64 },
    );
    expect([floorOf(round), roofOf(round)]).toEqual([floor, roof]);
  });

  it('puts the serve over the net, under the roof, and keeps teams on their halves', () => {
    for (const name of ['small', 'wide', 'tall', 'large']) {
      const round = sizedRound('volley', name);
      const { x, y } = round.ball!.position;
      expect(x).toBe(round.size.width / 2);
      expect(y).toBeGreaterThanOrEqual(roofOf(round) + round.ball!.radius);
      round.tick = round.startsAt;
      round.players[0].position.x = x + 100;
      step(round, []);
      expect(round.players[0].position.x).toBeLessThan(x);
    }
  });

  it('keeps the paint of one row apart from the next', () => {
    const round = wide('paint');
    round.blocks[0].y = 640;
    round.blocks[0].height = 64;
    round.paint = bare(round);
    // Top and bottom. The ends are at the sides, where nobody gets.
    expect(round.paint.edges).toHaveLength(SCREENS.width / TILE * 2);
    round.players[1].position = vec(5000, 626);
    run(round, 30);
    const painted = round.paint.edges.filter(({ owner }) => owner === 1);
    expect(painted.length).toBeGreaterThan(0);
    expect(painted.every(({ x, side }) => side === 0 && Math.abs(x - 5000) < 100)).toBe(true);
  });

  it('is how far ducks paddle, and where the water brings a winner back to', () => {
    const round = wide('dry');
    round.water = 672;
    round.blocks = [];
    round.players[0].position = vec(5600, 660);
    round.players[1].position = vec(5900, 300);
    step(round, []);
    expect(round).toMatchObject({ over: true, winners: [1] });
    run(round, 240, [{ ...idle, move: 1 }]);
    expect(round.players[0].position.x).toBe(SCREENS.width - 40);
    expect(round.players[1].position.x).toBeCloseTo(SCREENS.width - BODY_RADIUS);
  });

  it('lets the river flow to its end', () => {
    const round = createRound(setup('dry', 'river')) as State;
    Object.assign(round, { size: SCREENS });
    const raft = round.blocks.find(({ velocity }) => velocity && velocity.x > 0)!;
    raft.x = 3000;
    step(round, []);
    expect(raft.x).toBeGreaterThan(3000);
    raft.x = SCREENS.width + 80;
    step(round, []);
    expect(raft.x).toBeLessThan(SCREENS.width);
  });
});
