import { describe, expect, it } from 'vitest';
import { RectCollisionWorld } from '@hookblast/physics';
import { MOMENTUM_ROOM } from './room';
import { gap, insideSolid, run } from './test-support';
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
    const world = new RectCollisionWorld(room.solids);
    const bare: string[] = [];
    for (let x = 96; x < 3520; x += 64) {
      for (let y = 96; y < 1792; y += 64) {
        if (insideSolid(room, { x, y }, 14)) continue;
        let reachable = false;
        for (let degrees = 10; degrees <= 170 && !reachable; degrees += 5) {
          const angle = degrees * Math.PI / 180;
          reachable = world.castSegment({ x, y }, { x: x + Math.cos(angle) * 520, y: y - Math.sin(angle) * 520 }) !== undefined;
        }
        if (!reachable) bare.push(`${x},${y}`);
      }
    }
    expect(bare).toEqual([]);
  });

  it('has a pit you can fall into and come back from', () => {
    const world = new World();
    (world.player as { position: unknown }).position = { x: 1792, y: 1700 };
    const events = run(world, 80);
    expect(events.some((event) => event.type === 'fell')).toBe(true);
    expect(events.some((event) => event.type === 'respawn')).toBe(true);
  });
});
