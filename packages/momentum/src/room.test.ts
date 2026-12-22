import { describe, expect, it } from 'vitest';
import { ENEMIES } from './enemies';
import { TILE, TILE_SIZE, type LevelDefinition } from './heist-types';
import { MOMENTUM_ROOM } from './room';
import { createWorld, fill, gap, insideSolid, run, UP } from './test-support';

const room = MOMENTUM_ROOM;

function roomLevel(): LevelDefinition {
  const columns = room.width / TILE_SIZE;
  const rows = room.height / TILE_SIZE;
  const tiles = new Uint8Array(columns * rows);
  for (const solid of room.solids) {
    const height = Math.min(solid.height, room.height - solid.y);
    if (height > 0) fill(tiles, columns, { ...solid, height }, TILE.steel);
  }
  return {
    kind: 'training', name: room.name, theme: 'training', columns, rows, tiles, playerSpawn: room.playerSpawn,
    enemies: [], reinforcements: [], pickups: [], lasers: [], hints: [], parSeconds: 60,
  };
}

describe('momentum room', () => {
  it('sits on the 32 px grid', () => {
    for (const solid of room.solids) {
      for (const value of [solid.x, solid.y, solid.width, solid.height]) expect(value % 32).toBe(0);
    }
  });

  it('keeps every spawn clear of solids', () => {
    const world = createWorld(roomLevel());
    const kinds = [['drone', room.droneSpawns], ['bruiser', room.bruiserSpawns], ['crate', room.crateSpawns]] as const;
    expect(insideSolid(world, room.playerSpawn, 14)).toBe(false);
    for (const [kind, spawns] of kinds) {
      for (const spawn of spawns) {
        expect(insideSolid(world, spawn, ENEMIES[kind].radius), `${kind} ${spawn.x},${spawn.y}`).toBe(false);
      }
    }
  });

  it('keeps bruisers away from the player spawn', () => {
    for (const spawn of room.bruiserSpawns) expect(gap(spawn, room.playerSpawn)).toBeGreaterThanOrEqual(1200);
  });

  it('always has something to hook above the player', () => {
    // A preview goes through the same code as a launch, so this is what a player can really hook.
    const bare: string[] = [];
    const world = createWorld(roomLevel());
    for (let x = 80; x < 3520; x += 32) {
      for (let y = 80; y < 1792; y += 32) {
        if (insideSolid(world, { x, y }, 14)) continue;
        world.player.position = { x, y };
        let reachable = false;
        for (let degrees = 15; degrees <= 165 && !reachable; degrees += 5) {
          const angle = degrees * Math.PI / 180;
          reachable = world.previewHook({ x: Math.cos(angle), y: -Math.sin(angle) }, false) !== undefined;
        }
        if (!reachable) bare.push(`${x},${y}`);
      }
    }
    expect(bare).toEqual([]);
  });

  it.each([1, -1])('can be crossed over the pit on the hook alone (direction %i)', (heading) => {
    const world = createWorld(roomLevel());
    world.player.position = { x: 1792 - heading * 640, y: 1300 };
    world.player.velocity = { x: heading * 300, y: -300 };
    let aim = UP;
    let hook = false;
    let landed = false;
    let ticks = 0;
    while ((world.player.position.x - 1792) * heading < 560 && ticks < 300) {
      const { hook: { phase, position: anchor }, position, velocity } = world.player;
      if (hook && (phase === 'retracting' || (phase === 'attached' && (position.x - anchor.x) * heading > 0))) hook = false;
      else if (!hook && velocity.y > -150) {
        const next = [50, 40, 60, 30, 70, 80]
          .map((degrees) => degrees * Math.PI / 180)
          .map((angle) => ({ x: heading * Math.cos(angle), y: -Math.sin(angle) }))
          .find((ray) => world.previewHook(ray, false));
        hook = next !== undefined;
        aim = next ?? aim;
      }
      run(world, 1, () => ({ moveX: heading, hook, aim }));
      landed ||= world.player.grounded;
      ticks += 1;
    }
    expect(ticks).toBeLessThan(150);
    expect(landed).toBe(false);
  });

  it('treats outside the grid as steel so the bottom of the pit catches the player', () => {
    const world = createWorld(roomLevel());
    world.player.position = { x: 1792, y: 1700 };
    run(world, 80);
    expect(world.player.alive).toBe(true);
    expect(world.player.position.y).toBeCloseTo(room.height - 14, 1);
  });
});
