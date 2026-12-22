import { describe, expect, it } from 'vitest';
import { TILE_SIZE, type LevelDefinition } from './heist-types';
import { Random } from './random';
import { createWorld, drawn, gap, insideSolid, snapshot } from './test-support';
import type { PlayerInput } from './types';
import { WEAPON_ORDER } from './weapons';

const ARENA_MAP = `
########################################
#......................................#
#..r.......*......t......*.........r...#
#.......bbbb.............bbbb..........#
#.......b$$b.............b$$b..........#
#..#....bbbb.....###.....bbbb......#...#
#......................................#
#.....o..........P..............o......#
#...............###....................#
#..r......t..............t.........r...#
#......bbbbbbbb.....bbbbbbbb...........#
#......................................#
#...^...o...................o.....^....#
########################################
`;

function soakLevel(): LevelDefinition {
  return drawn(ARENA_MAP, {
    kind: 'rush',
    name: 'soak-arena',
    theme: 'rush',
    lasers: [{
      from: { x: 1 * TILE_SIZE, y: 6.5 * TILE_SIZE },
      to: { x: 39 * TILE_SIZE, y: 6.5 * TILE_SIZE },
      periodSeconds: 4, onSeconds: 1, offsetSeconds: 0,
    }],
    enemies: [
      { kind: 'drone', position: { x: 6 * TILE_SIZE, y: 6 * TILE_SIZE } },
      { kind: 'drone', position: { x: 32 * TILE_SIZE, y: 6 * TILE_SIZE } },
      { kind: 'bruiser', position: { x: 10 * TILE_SIZE, y: 12 * TILE_SIZE } },
      { kind: 'crate', position: { x: 20 * TILE_SIZE, y: 7 * TILE_SIZE } },
      { kind: 'crate', position: { x: 24 * TILE_SIZE, y: 7 * TILE_SIZE } },
    ],
  });
}

function randomInputs(seed: number): () => PlayerInput {
  const random = new Random(seed);
  let input: PlayerInput = { moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false };
  return () => {
    if (random.next() < 0.14) {
      const pick = random.next();
      input = {
        moveX: pick < 0.4 ? 1 : pick < 0.8 ? -1 : random.between(-1, 1),
        aim: pick > 0.98 ? { x: 0, y: 0 } : { x: random.between(-1, 1), y: random.between(-1, 0.8) },
        jump: random.next() < 0.4,
        fire: random.next() < 0.4,
        hook: random.next() < 0.6,
        aimAssist: random.next() < 0.5,
        ...(random.next() < 0.5 && { selectWeapon: WEAPON_ORDER[Math.floor(random.next() * WEAPON_ORDER.length)] }),
      };
    }
    return input;
  };
}

const allFinite = (value: unknown): boolean => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value && typeof value === 'object') return Object.values(value).every(allFinite);
  return true;
};

describe('soak', () => {
  it.each([1, 2, 3])('five minutes of random input stays sane (seed %i)', (seed) => {
    const level = soakLevel();
    const width = level.columns * TILE_SIZE;
    const height = level.rows * TILE_SIZE;
    const world = createWorld(level, {
      seed,
      health: 50,
      maxHealth: 50,
      mods: { shellBounces: 1, clusterBlasts: 1, volatile: true, chainLightning: 1, echo: true, meteor: true },
    });
    const next = randomInputs(seed * 77);
    const seen: Record<string, number> = {};
    const problems: string[] = [];
    let attached = 0;

    for (let tick = 0; tick < 18000 && problems.length < 5; tick += 1) {
      const events = world.step(next());
      for (const event of events) seen[event.type] = (seen[event.type] ?? 0) + 1;
      const { player, bodies, shells, vortices, pickups, bolts, lasers, state } = world;
      if (!allFinite([player, bodies, shells, vortices, pickups, bolts, lasers, state, events])) {
        problems.push(`${tick}: not finite`);
      }
      if (player.alive && insideSolid(world, player.position, 14)) problems.push(`${tick}: player in solid`);
      for (const body of bodies) {
        if (insideSolid(world, body.position, body.radius)) problems.push(`${tick}: ${body.kind} in solid`);
        if (body.position.x < 0 || body.position.x > width || body.position.y < 0 || body.position.y > height) {
          problems.push(`${tick}: ${body.kind} outside`);
        }
      }
      if (player.position.x < 0 || player.position.x > width || player.position.y < 0 || player.position.y > height) {
        problems.push(`${tick}: player outside`);
      }
      attached = player.hook.phase === 'attached' && player.hook.bodyId !== undefined ? attached + 1 : 0;
      const slack = attached <= 13 ? 40 : 0;
      if (attached > 0 && gap(player.position, player.hook.position) > 380.001 + slack) {
        problems.push(`${tick}: hook past its range`);
      }
      if (bodies.length > 90 || bolts.length > 60) problems.push(`${tick}: too many entities`);
    }
    expect(problems).toEqual([]);
    for (const type of ['kill', 'explosion', 'trace', 'vortex-pop', 'weapon-switch', 'body-spawn', 'tiles-broken', 'blink']) {
      expect(seen[type] ?? 0, type).toBeGreaterThan(0);
    }
  });

  it('the same seed and inputs give an identical state, and another seed does not', () => {
    const play = (seed: number): string => {
      const world = createWorld(soakLevel(), { seed, health: 20, maxHealth: 20 });
      const next = randomInputs(5);
      let events = '';
      for (let tick = 0; tick < 3000; tick += 1) {
        const step = world.step(next());
        if (tick % 10 === 0) events += JSON.stringify(step);
      }
      return snapshot(world) + events;
    };
    const first = play(9);
    expect(play(9)).toBe(first);
    expect(play(10)).not.toBe(first);
  });

  it('runs well within the 60 Hz tick budget', () => {
    const world = createWorld(soakLevel(), {
      seed: 42,
      health: 50,
      maxHealth: 50,
      mods: { echo: true, volatile: true, clusterBlasts: 1, shellBounces: 1 },
    });
    const next = randomInputs(42);
    const ticks = 6000;
    const start = performance.now();
    for (let tick = 0; tick < ticks; tick += 1) world.step(next());
    const elapsedMs = performance.now() - start;
    // 60 Hz budget is 16.67 ms/tick; simulation should stay far below 2 ms/tick even under heavy chaos.
    expect(elapsedMs / ticks).toBeLessThan(2);
  });
});
