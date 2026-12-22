import { describe, expect, it } from 'vitest';
import { count, DOWN, find, FLOOR, flatRoom, gap, IDLE, launch, RIGHT, run, settled, speed, UP, type InputAt } from './test-support';
import { World } from './world';

function peak(input: InputAt): number {
  const world = settled(flatRoom());
  const start = world.player.position.y;
  let highest = 0;
  run(world, 150, (tick, current) => {
    highest = Math.max(highest, start - current.player.position.y);
    return input(tick, current);
  });
  return highest;
}

describe('running and jumping', () => {
  it('runs at 500 and lets extra ground speed fade gently with a direction held', () => {
    const world = settled(flatRoom());
    run(world, 30, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBeCloseTo(500);
    launch(world, { x: 1200, y: 0 });
    run(world, 15, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBeGreaterThan(900);
    run(world, 300, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBeLessThan(510);
    expect(world.player.velocity.x).toBeGreaterThanOrEqual(500);
  });

  it('has one ground jump and one air jump', () => {
    const world = settled(flatRoom());
    const events = run(world, 40, (tick) => ({ jump: tick % 10 < 5 }));
    expect(count(events, 'jump')).toBe(1);
    expect(count(events, 'air-jump')).toBe(1);
  });

  it('air jump boosts a rising player and rescues a falling one', () => {
    const rising = new World(flatRoom({ playerSpawn: { x: 0, y: 1000 } }));
    launch(rising, { x: 0, y: -900 });
    run(rising, 1, () => ({ jump: true }));
    expect(rising.player.velocity.y).toBeLessThan(-1100);
    const falling = new World(flatRoom({ playerSpawn: { x: 0, y: 1000 } }));
    launch(falling, { x: 0, y: 900 });
    run(falling, 1, () => ({ jump: true }));
    expect(falling.player.velocity.y).toBe(-600);
  });

  it('an air jump cannot reach slam speed, but never slows a player who is already there', () => {
    for (const velocity of [{ x: 500, y: -500 }, { x: 0, y: -840 }, { x: 840, y: 0 }]) {
      const world = new World(flatRoom({ playerSpawn: { x: 0, y: 1000 } }));
      launch(world, velocity);
      const before = speed(world.player);
      expect(count(run(world, 1, () => ({ jump: true, moveX: 1 })), 'air-jump')).toBe(1);
      expect(world.player.slamming).toBe(false);
      expect(speed(world.player)).toBeGreaterThanOrEqual(before - 1);
      expect(world.player.velocity.y).toBeLessThan(-450);
    }
    const fast = new World(flatRoom({ playerSpawn: { x: 0, y: 1000 } }));
    launch(fast, { x: 900, y: 0 });
    run(fast, 1, () => ({ jump: true, moveX: 1 }));
    expect(speed(fast.player)).toBeGreaterThan(1070);
  });

  it('full force after a jump only lasts ten ticks of shell flight', () => {
    // The shell flies up to a ceiling while the player is held 100 px below it.
    const push = (ceiling: number): { ticks: number; reach: number; force: number } => {
      const world = settled(flatRoom({ blocks: [{ x: -500, y: FLOOR - ceiling - 100, width: 1000, height: 100 }] }));
      const events = run(world, 1, () => ({ aim: UP, jump: true, fire: true }));
      for (let ticks = 1; ticks < 60; ticks += 1) {
        const blast = find(events, 'explosion');
        if (blast) return { ticks, reach: gap(blast.position, world.player.position), force: world.player.velocity.y };
        launch(world, { x: 0, y: 0 }, { x: 0, y: FLOOR - ceiling + 100 });
        events.push(...world.step(IDLE));
      }
      throw new Error('no explosion');
    };
    const quick = push(230);
    expect(quick.ticks).toBeLessThanOrEqual(10);
    expect(quick.force).toBeCloseTo(768 + 1250 / 60, 0);
    const late = push(330);
    expect(late.ticks).toBeGreaterThan(10);
    expect(late.force).toBeCloseTo(768 * (135 - late.reach) / (135 - 48) + 1250 / 60, 0);
  });

  it.each([[0, 1], [5, 1], [6, 0]])('coyote time: %i ticks after the edge gives %i ground jumps', (late, expected) => {
    const world = new World(flatRoom({
      solids: [{ x: -500, y: FLOOR, width: 500, height: 100 }],
      playerSpawn: { x: -100, y: FLOOR - 14 },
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
      const world = new World(flatRoom({ playerSpawn: { x: 0, y: FLOOR - 400 } }));
      run(world, 3);
      run(world, 1, () => ({ jump: true }));
      const probe = run(world, 200);
      expect(count(probe, 'land')).toBe(1);
      const landing = world.stats.longestAirTime * 60;
      const again = new World(flatRoom({ playerSpawn: { x: 0, y: FLOOR - 400 } }));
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
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: 0 } }));
    launch(world, { x: vx, y: 0 });
    return world;
  };

  it('accelerates to 300 and no further', () => {
    const world = airborne(0);
    run(world, 30, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBeCloseTo(300);
  });

  it('never removes speed in the held direction', () => {
    const world = airborne(1400);
    run(world, 60, () => ({ moveX: 1 }));
    expect(world.player.velocity.x).toBe(1400);
    const partial = airborne(250);
    run(partial, 30, () => ({ moveX: 0.3 }));
    expect(partial.player.velocity.x).toBe(250);
  });

  it('brakes when holding the other way', () => {
    const world = airborne(900);
    run(world, 12, () => ({ moveX: -1 }));
    expect(world.player.velocity.x).toBeLessThan(200);
  });

  it('almost keeps fast speed and settles slow speed with nothing held', () => {
    const fast = airborne(1000);
    run(fast, 60);
    expect(fast.player.velocity.x).toBeGreaterThan(770);
    const slow = airborne(250);
    run(slow, 60);
    expect(slow.player.velocity.x).toBeLessThan(25);
  });

  it('caps falling at 1800 and total speed at 2400', () => {
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: -4000 } }));
    run(world, 130);
    expect(world.player.velocity.y).toBe(1800);
    launch(world, { x: 5000, y: -5000 });
    run(world, 1);
    expect(speed(world.player)).toBeLessThanOrEqual(2400.001);
  });
});

describe('terrain hook', () => {
  const ceiling = { x: -5000, y: 700, width: 10000, height: 100 };

  it('misses past its range and needs a new press', () => {
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: 0 } }));
    const events = run(world, 60, () => ({ hook: true, aim: UP }));
    expect(count(events, 'hook-launch')).toBe(1);
    expect(count(events, 'hook-miss')).toBe(1);
    expect(world.player.hook.phase).toBe('idle');
  });

  it('builds speed to 900, never past it', () => {
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: 1200 }, blocks: [ceiling] }));
    let top = 0;
    run(world, 60, (_, current) => {
      top = Math.max(top, speed(current.player));
      return { hook: true, aim: { x: 1, y: -2 } };
    });
    expect(top).toBeGreaterThan(850);
    // Gravity may add a little between pulls.
    expect(top).toBeLessThan(925);
  });

  it('turns a 1500 px/s player without killing their speed', () => {
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: 1200 }, blocks: [ceiling] }));
    launch(world, { x: 1500, y: 0 });
    let turned = -1;
    let turnedSpeed = 0;
    run(world, 45, (tick, current) => {
      const { velocity } = current.player;
      if (turned < 0 && Math.abs(velocity.y) > Math.abs(velocity.x)) {
        turned = tick;
        turnedSpeed = speed(current.player);
      }
      return { hook: true, aim: { x: 1, y: -2 } };
    });
    expect(turned).toBeGreaterThan(0);
    expect(turned).toBeLessThan(35);
    expect(turnedSpeed).toBeGreaterThan(1200);
  });

  it('costs at most about half the speed per second even when pulling straight back', () => {
    const wall = { x: -100, y: -2000, width: 100, height: 4000 };
    const world = new World(flatRoom({ playerSpawn: { x: 60, y: 0 }, blocks: [wall] }));
    run(world, 4, () => ({ hook: true, aim: { x: -1, y: 0 } }));
    expect(world.player.hook.phase).toBe('attached');
    launch(world, { x: 1500, y: 0 }, { x: 60, y: world.player.position.y });
    run(world, 30, () => ({ hook: true, aim: { x: -1, y: 0 } }));
    expect(speed(world.player)).toBeGreaterThan(1500 * 0.68);
  });

  it('lets a slow player hang still', () => {
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: 1100 }, blocks: [ceiling] }));
    run(world, 240, () => ({ hook: true, aim: { x: 0.3, y: -1 } }));
    expect(world.player.hook.phase).toBe('attached');
    expect(speed(world.player)).toBeLessThan(20);
    expect(gap(world.player.position, world.player.hook.position)).toBeLessThan(80);
  });

  it('never drifts out of range at any speed', () => {
    for (const velocity of [{ x: 2400, y: 0 }, { x: 0, y: 2400 }, { x: 1700, y: 1690 }]) {
      const world = new World(flatRoom({ playerSpawn: { x: 0, y: 1200 }, blocks: [ceiling] }));
      let farthest = 0;
      run(world, 8, () => ({ hook: true, aim: UP }));
      launch(world, velocity);
      run(world, 300, (_, current) => {
        const { hook, position } = current.player;
        expect(hook.phase).toBe('attached');
        farthest = Math.max(farthest, gap(position, hook.position));
        return { hook: true, aim: UP };
      });
      expect(farthest).toBeLessThanOrEqual(520.001);
    }
  });

  it('aim assist bends up to 10 degrees to terrain, and only for controllers', () => {
    const post = { x: 380, y: 900, width: 64, height: 64 };
    const hits = (degrees: number, aimAssist: boolean): number => {
      const angle = degrees * Math.PI / 180;
      const world = new World(flatRoom({ playerSpawn: { x: 0, y: 932 }, blocks: [post] }));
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
      const world = new World(flatRoom({ playerSpawn: { x: 0, y: 0 } }));
      launch(world, { x: vx, y: 0 });
      run(world, 1, () => ({ moveX: Math.sign(vx), fire: true, aim: RIGHT }));
      return world.shells[0].velocity.x;
    };
    expect(fired(700)).toBeCloseTo(1700);
    expect(fired(-700)).toBeCloseTo(1000);
  });

  it('explodes after a two second fuse', () => {
    const world = new World(flatRoom({ playerSpawn: { x: 0, y: -20000 } }));
    const events = run(world, 125, (tick) => ({ fire: tick === 0, aim: UP }));
    expect(count(events, 'explosion')).toBe(1);
    expect(world.shells).toHaveLength(0);
  });
});
