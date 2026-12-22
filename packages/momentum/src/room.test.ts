import { describe, expect, it } from 'vitest';
import { RectCollisionWorld } from '@hookblast/physics';
import { MOMENTUM_ROOM } from './room';
import { gap, insideSolid, run, UP } from './test-support';
import { TUNING } from './tuning';
import { World } from './world';

const room = MOMENTUM_ROOM;

describe('momentum room', () => {
  it('sits on the 32 px grid', () => {
    for (const solid of room.solids) {
      for (const value of [solid.x, solid.y, solid.width, solid.height]) expect(value % 32).toBe(0);
    }
  });

  it('keeps every spawn clear of solids, with one to spare per kind', () => {
    const kinds = [['drone', room.droneSpawns], ['bruiser', room.bruiserSpawns], ['crate', room.crateSpawns]] as const;
    expect(insideSolid(room, room.playerSpawn, 14)).toBe(false);
    for (const [kind, spawns] of kinds) {
      expect(spawns.length).toBeGreaterThan(TUNING.bodies[kind].count);
      for (const spawn of spawns) expect(insideSolid(room, spawn, TUNING.bodies[kind].radius), `${kind} ${spawn.x},${spawn.y}`).toBe(false);
    }
  });

  it('starts with the full cast', () => {
    const { bodies } = new World();
    expect(bodies.filter((body) => body.kind === 'drone')).toHaveLength(6);
    expect(bodies.filter((body) => body.kind === 'bruiser')).toHaveLength(2);
    expect(bodies.filter((body) => body.kind === 'crate')).toHaveLength(8);
  });

  it('keeps bruisers away from the player spawn', () => {
    for (const spawn of room.bruiserSpawns) expect(gap(spawn, room.playerSpawn)).toBeGreaterThanOrEqual(1200);
  });

  it('shows a drone and a crate from the first screen on every seed', () => {
    const world = new RectCollisionWorld(room.solids);
    for (let seed = 1; seed <= 300; seed += 1) {
      const { bodies } = new World(undefined, seed);
      for (const kind of ['drone', 'crate']) {
        const seen = bodies.some((body) => body.kind === kind && gap(body.position, room.playerSpawn) <= 700
          && !world.castSegment(room.playerSpawn, body.position));
        expect(seen, `${kind}, seed ${seed}`).toBe(true);
      }
      expect(bodies).toHaveLength(16);
    }
  });

  it('always has something to hook above the player', () => {
    // A preview goes through the same code as a launch, so this is what a player can really hook.
    const bare: string[] = [];
    const world = new World({ ...room, droneSpawns: [], bruiserSpawns: [], crateSpawns: [] });
    for (let x = 80; x < 3520; x += 32) {
      for (let y = 80; y < 1792; y += 32) {
        if (insideSolid(room, { x, y }, 14)) continue;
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
    const world = new World({ ...room, droneSpawns: [], bruiserSpawns: [], crateSpawns: [] });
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

  it('has a pit you can fall into and come back from', () => {
    const world = new World();
    (world.player as { position: unknown }).position = { x: 1792, y: 1700 };
    const events = run(world, 80);
    expect(events.some((event) => event.type === 'fell')).toBe(true);
    expect(events.some((event) => event.type === 'respawn')).toBe(true);
  });
});
