import { describe, expect, it } from 'vitest';
import {
  count, createWorld, DOWN, find, flat, FLOOR, gap, IDLE, launch, MIDDLE, on, RIGHT, run, settled, speed, UP, type InputAt,
} from './test-support';
import type { World } from './world';

function peak(input: InputAt): number {
  const world = settled();
  const start = world.player.position.y;
  let highest = 0;
  run(world, 150, (tick, current) => {
    highest = Math.max(highest, start - current.player.position.y);
    return input(tick, current);
  });
  return highest;
}

describe('running and jumping', () => {
  it('runs at 500 and never loses extra speed while holding the direction of travel', () => {
    const world = settled();
    run(world, 30, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBeCloseTo(500);
    launch(world, { x: 1200, y: 0 });
    run(world, 60, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBe(1200);
    run(world, 30);
    expect(world.player.velocity.x).toBe(0);
  });

  it('has one ground jump and one air jump', () => {
    const world = settled();
    const events = run(world, 40, (tick) => ({ jump: tick % 10 < 5 }));
    expect(count(events, 'jump')).toBe(1);
    expect(count(events, 'air-jump')).toBe(1);
  });

  it('air jump boosts a rising player and rescues a falling one', () => {
    const rising = createWorld(flat({ spawn: on(0, 1000) }));
    launch(rising, { x: 0, y: -900 });
    run(rising, 1, () => ({ jump: true }));
    expect(rising.player.velocity.y).toBeLessThan(-1100);
    const falling = createWorld(flat({ spawn: on(0, 1000) }));
    launch(falling, { x: 0, y: 900 });
    run(falling, 1, () => ({ jump: true }));
    expect(falling.player.velocity.y).toBe(-600);
  });

  it('air-jump clamp is gone, yet air-jump lift never triggers or powers a slam', () => {
    for (const velocity of [{ x: 500, y: -500 }, { x: 0, y: -840 }, { x: 840, y: 0 }]) {
      const world = createWorld(flat({ spawn: on(0, 1000) }));
      launch(world, velocity);
      const before = speed(world.player);
      expect(count(run(world, 1, () => ({ jump: true, moveX: 1 })), 'air-jump')).toBe(1);
      expect(world.player.slamming).toBe(false);
      expect(speed(world.player)).toBeGreaterThanOrEqual(before - 1);
      expect(world.player.velocity.y).toBeLessThan(-550);
    }
    // Air-jumping from { x: 840, y: 0 } reaches > 1030 px/s without being clamped, yet does NOT slam a drone.
    const noSlam = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(42, 970) }],
    }));
    launch(noSlam, { x: 840, y: 0 });
    const events = run(noSlam, 6, (tick) => ({ jump: tick === 0, moveX: 1 }));
    expect(count(events, 'air-jump')).toBe(1);
    expect(noSlam.stats.topSpeed).toBeGreaterThan(1000);
    expect(count(events, 'kill')).toBe(0);
    expect(noSlam.bodies[0]?.health).toBe(50);

    // Already at slam speed: air-jumping keeps slamming and kills a drone.
    const fast = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(45, 970) }],
    }));
    launch(fast, { x: 900, y: 0 });
    const fastEvents = run(fast, 6, (tick) => ({ jump: tick === 0, moveX: 1 }));
    expect(fast.stats.topSpeed).toBeGreaterThan(1070);
    expect(find(fastEvents, 'kill')).toMatchObject({ kind: 'drone', source: 'slam' });
  });

  it('full force after a jump only lasts ten ticks of shell flight', () => {
    // The shell flies up to a ceiling while the player is held 100 px below it.
    const push = (ceiling: number): { ticks: number; reach: number; force: number } => {
      const world = settled({ blocks: [{ x: MIDDLE - 512, y: FLOOR - ceiling - 96, width: 1024, height: 96 }] });
      const events = run(world, 1, () => ({ aim: UP, jump: true, fire: true }));
      for (let ticks = 1; ticks < 60; ticks += 1) {
        const blast = find(events, 'explosion');
        if (blast) return { ticks, reach: gap(blast.position, world.player.position), force: world.player.velocity.y };
        launch(world, { x: 0, y: 0 }, on(0, FLOOR - ceiling + 100));
        events.push(...world.step(IDLE));
      }
      throw new Error('no explosion');
    };
    const quick = push(224);
    expect(quick.ticks).toBeLessThanOrEqual(10);
    expect(quick.force).toBeCloseTo(768 + 1250 / 60, 0);
    const late = push(320);
    expect(late.ticks).toBeGreaterThan(10);
    expect(late.force).toBeCloseTo(768 * (135 - late.reach) / (135 - 48) + 1250 / 60, 0);
  });

  it.each([[0, 1], [5, 1], [6, 0]])('coyote time: %i ticks after the edge gives %i ground jumps', (late, expected) => {
    const ledgeY = FLOOR - 96;
    const world = createWorld(flat({
      blocks: [{ x: MIDDLE - 512, y: ledgeY, width: 512, height: 96 }],
      spawn: on(-96, ledgeY - 14),
    }));
    let airborne = -1;
    const events = run(world, 60, (_, current) => {
      if (airborne >= 0 || !current.player.grounded) airborne += current.tick > 5 ? 1 : 0;
      return { moveX: 1, jump: airborne === late };
    });
    expect(count(events, 'jump')).toBe(expected);
    expect(count(events, 'air-jump')).toBe(1 - expected);
  });

  it('buffers a jump pressed just before landing', () => {
    const drop = (early: number): number => {
      const world = createWorld(flat({ spawn: on(0, FLOOR - 400) }));
      run(world, 3);
      run(world, 1, () => ({ jump: true }));
      const probe = run(world, 200);
      expect(count(probe, 'land')).toBe(1);
      const landing = world.stats.longestAirTime * 60;
      const again = createWorld(flat({ spawn: on(0, FLOOR - 400) }));
      return count(run(again, 220, (tick) => ({ jump: tick === 3 || tick === Math.round(landing) - early })), 'jump');
    };
    expect(drop(4)).toBe(1);
    expect(drop(12)).toBe(0);
  });

  it('blast and jump in either order within the window reach a similar height', () => {
    const jumpOnly = peak((tick) => ({ jump: tick === 0 }));
    const heights: number[] = [];
    for (let delay = 0; delay <= 6; delay += 1) {
      heights.push(peak((tick) => ({ aim: DOWN, fire: tick === 0, jump: tick === delay })));
      heights.push(peak((tick) => ({ aim: DOWN, jump: tick === 0, fire: tick === delay })));
    }
    expect(jumpOnly).toBeGreaterThan(165);
    expect(jumpOnly).toBeLessThan(190);
    expect(Math.min(...heights)).toBeGreaterThan(jumpOnly * 3.5);
    expect(Math.max(...heights) / Math.min(...heights)).toBeLessThan(1.2);
  });
});

describe('air control', () => {
  const airborne = (vx: number): World => {
    const world = createWorld(flat({ spawn: on(0, 1000) }));
    launch(world, { x: vx, y: 0 });
    return world;
  };

  it('accelerates to 250 and no further', () => {
    const world = airborne(0);
    run(world, 30, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBeCloseTo(250);
  });

  it('never removes speed in the held direction', () => {
    const world = airborne(1400);
    run(world, 60, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBe(1400);
    const partial = airborne(200);
    run(partial, 30, () => ({ moveX: 0.3 }));
    expect(partial.player.velocity.x).toBe(200);
  });

  it('brakes when holding the other way', () => {
    const world = airborne(900);
    run(world, 12, () => ({ moveX: -1 }));
    expect(world.player.velocity.x).toBeLessThan(200);
  });

  it('loses speed to friction at any speed with nothing held', () => {
    for (const pace of [250, 1000, 2000]) {
      const world = airborne(pace);
      run(world, 30);
      expect(world.player.velocity.x / pace).toBeCloseTo(0.95 ** 25, 5);
    }
  });

  it('caps falling at 1800 and total speed at 2400', () => {
    const world = createWorld(flat({ spawn: on(0, 100) }));
    run(world, 130);
    expect(world.player.velocity.y).toBe(1800);
    launch(world, { x: 5000, y: -5000 });
    run(world, 1);
    expect(speed(world.player)).toBeLessThanOrEqual(2400.001);
  });
});

describe('terrain hook', () => {
  const ceiling = { x: MIDDLE - 4096, y: 704, width: 8192, height: 96 };

  it('misses past its range and needs a new press', () => {
    const world = createWorld(flat({ spawn: on(0, 1000) }));
    const events = run(world, 60, () => ({ hook: true, aim: UP }));
    expect(count(events, 'hook-launch')).toBe(1);
    expect(count(events, 'hook-miss')).toBe(1);
    expect(world.player.hook.phase).toBe('retracting');
    expect(count(run(world, 4, (tick) => ({ hook: tick > 0, aim: UP })), 'hook-launch')).toBe(1);
  });

  it.each([[375, 1], [385, 0]])('a ceiling %i px away is hooked %i times', (away, expected) => {
    const world = createWorld(flat({ spawn: on(0, 800 + away), blocks: [ceiling] }));
    launch(world, { x: 0, y: 0 });
    // Held up against gravity, so only the hook's own reach matters.
    const events = run(world, 10, (_, current) => {
      launch(current, { x: 0, y: -1250 / 60 }, on(0, 800 + away));
      return { hook: true, aim: UP };
    });
    expect(count(events, 'hook-attach')).toBe(expected);
  });

  it('aim assist bends up to 10 degrees to terrain, and only for controllers', () => {
    const post = { x: MIDDLE + 288, y: 896, width: 64, height: 64 };
    const hits = (degrees: number, aimAssist: boolean): number => {
      const angle = degrees * Math.PI / 180;
      const world = createWorld(flat({ spawn: on(0, 928), blocks: [post] }));
      return count(run(world, 12, () => ({ hook: true, aimAssist, aim: { x: Math.cos(angle), y: -Math.sin(angle) } })), 'hook-attach');
    };
    expect(hits(0, false)).toBe(1);
    expect(hits(12, true)).toBe(1);
    expect(hits(12, false)).toBe(0);
    expect(hits(25, true)).toBe(0);
  });
});

describe('grenade shells', () => {
  it('gives a shell the player speed along the aim, never against it', () => {
    const fired = (vx: number): number => {
      const world = createWorld(flat({ spawn: on(0, 1000) }));
      launch(world, { x: vx, y: 0 });
      run(world, 1, () => ({ moveX: Math.sign(vx), fire: true, aim: RIGHT }));
      return world.shells[0].velocity.x;
    };
    expect(fired(700)).toBeCloseTo(1700);
    expect(fired(-700)).toBeCloseTo(1000);
  });

  it('explodes after a two second fuse', () => {
    const world = createWorld(flat({ spawn: on(0, 200) }));
    const events = run(world, 125, (tick) => ({ fire: tick === 0, aim: RIGHT }));
    expect(count(events, 'explosion')).toBe(1);
    expect(world.shells).toHaveLength(0);
  });
});
