import { describe, expect, it } from 'vitest';
import { MotionTracker, sampleTrack } from './interpolation';
import { createTestBody, createTestWorld } from './testWorld';

const at = (track: Parameters<typeof sampleTrack>[0], alpha: number) => sampleTrack(track, alpha, { x: 0, y: 0 });

describe('MotionTracker', () => {
  it('blends between ticks although the world mutates in place', () => {
    const world = createTestWorld();
    const tracker = new MotionTracker(world);
    world.player.position.x = 40;
    tracker.afterTick(world, []);
    expect(at(tracker.player, 0.5)).toEqual({ x: 20, y: 0 });
  });

  it('snaps on respawn, even a short one', () => {
    const world = createTestWorld();
    const tracker = new MotionTracker(world);
    world.player.position.x = 50;
    tracker.afterTick(world, [{ type: 'respawn', position: { x: 50, y: 0 } }]);
    expect(at(tracker.player, 0)).toEqual({ x: 50, y: 0 });
  });

  it('snaps when the player dies or comes back', () => {
    const world = createTestWorld();
    const tracker = new MotionTracker(world);
    world.player.alive = false;
    world.player.position.x = 60;
    tracker.afterTick(world, []);
    expect(at(tracker.player, 0).x).toBe(60);
  });

  it('starts new and respawned bodies in place, and forgets dead ones', () => {
    const world = createTestWorld();
    const tracker = new MotionTracker(world);
    world.bodies.push(createTestBody(1, 100, 100));
    tracker.afterTick(world, []);
    expect(at(tracker.bodies.get(1)!, 0)).toEqual({ x: 100, y: 100 });

    world.bodies[0] = createTestBody(1, 160, 100);
    tracker.afterTick(world, [{ type: 'body-spawn', bodyId: 1, position: { x: 160, y: 100 } }]);
    expect(at(tracker.bodies.get(1)!, 0)).toEqual({ x: 160, y: 100 });

    world.bodies.length = 0;
    tracker.afterTick(world, []);
    expect(tracker.bodies.size).toBe(0);
  });

  it('launches shells from the player, then follows them', () => {
    const world = createTestWorld();
    const tracker = new MotionTracker(world);
    const shell = { id: 1, weapon: 'grenade' as const, position: { x: 30, y: 0 }, velocity: { x: 1000, y: 0 } };
    world.shells.push(shell);
    tracker.afterTick(world, []);
    expect(at(tracker.shells.get(1)!, 0)).toEqual({ x: 0, y: 0 });
    expect(at(tracker.shells.get(1)!, 1)).toEqual({ x: 30, y: 0 });
    shell.position.x = 50;
    tracker.afterTick(world, []);
    expect(at(tracker.shells.get(1)!, 0)).toEqual({ x: 30, y: 0 });
  });

  it('launches the hook from the player rather than the previous hook position', () => {
    const world = createTestWorld();
    const { player } = world;
    const tracker = new MotionTracker(world);
    player.hook.phase = 'retracting';
    player.hook.position = { x: 90, y: 0 };
    tracker.afterTick(world, []);
    player.hook.phase = 'flying';
    player.hook.position = { x: -40, y: 0 };
    tracker.afterTick(world, [{ type: 'hook-launch', position: { x: 0, y: 0 } }]);
    expect(at(tracker.hook, 0)).toEqual({ x: 0, y: 0 });
    expect(at(tracker.hook, 1)).toEqual({ x: -40, y: 0 });
  });
});
