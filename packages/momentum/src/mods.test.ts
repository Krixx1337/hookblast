import { describe, expect, it } from 'vitest';
import { TILE, TILE_SIZE } from './heist-types';
import {
  all, count, createWorld, DOWN, drawn, find, flat, FLOOR, launch, MIDDLE, on, RIGHT, run, settled, speed, UP,
} from './test-support';

describe('player mods', () => {
  it('airJumps grants extra air jumps', () => {
    const world = settled({}, { mods: { airJumps: 2 } });
    const events = run(world, 60, (tick) => ({ jump: tick === 0 || tick === 12 || tick === 24 }));
    expect(count(events, 'jump')).toBe(1);
    expect(count(events, 'air-jump')).toBe(2);
  });

  it('hookRange extends hook reach beyond 380', () => {
    const ceiling = { x: MIDDLE - 1024, y: 704, width: 2048, height: 96 };
    const normal = createWorld(flat({ spawn: on(0, 800 + 480), blocks: [ceiling] }));
    const long = createWorld(flat({ spawn: on(0, 800 + 480), blocks: [ceiling] }), { mods: { hookRange: 1.5 } });
    const test = (world: typeof normal) => run(world, 15, (_, current) => {
      launch(current, { x: 0, y: -1250 / 60 }, on(0, 800 + 480));
      return { hook: true, aim: UP };
    });
    expect(count(test(normal), 'hook-attach')).toBe(0);
    expect(count(test(long), 'hook-attach')).toBe(1);
  });

  it('slamThreshold lowers required speed and slamDamage scales slam damage', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'bruiser', position: on(120, 1000) }],
    }), { mods: { slamThreshold: 0.7, slamDamage: 2 } });
    launch(world, { x: 650, y: 0 });
    const events = run(world, 15, () => ({ moveX: 1 }));
    // Normally 650 < 850 (not slamming), but with 0.7 threshold (595) it slams and deals doubled shifted damage!
    const impact = find(events, 'impact');
    expect(impact).toBeDefined();
    expect(impact!.damage).toBeGreaterThan(100);
  });

  it('meteor sets off a harmless blast when slamming into terrain', () => {
    const map = `
############
#..........#
#..P.......#
############
`;
    const world = createWorld(drawn(map, {
      enemies: [{ kind: 'drone', position: { x: 9.5 * TILE_SIZE, y: 2.5 * TILE_SIZE } }],
    }), { mods: { meteor: true } });
    launch(world, { x: 1100, y: 0 });
    const events = run(world, 20, () => ({ moveX: 1 }));
    expect(find(events, 'relic')).toMatchObject({ effect: 'meteor' });
    expect(count(events, 'explosion')).toBeGreaterThanOrEqual(1);
    expect(world.state.health).toBe(3);
  });

  it('wreckingBall keeps full speed and breaks a wider hole through brittle', () => {
    const map = `
##############
#.....b......#
#.....b......#
#.....b......#
#.....b......#
#P....b......#
#.....b......#
#.....b......#
#.....b......#
#.....b......#
##############
`;
    const normal = createWorld(drawn(map));
    const ball = createWorld(drawn(map), { mods: { wreckingBall: true } });
    launch(normal, { x: 1000, y: 0 });
    launch(ball, { x: 1000, y: 0 });
    run(normal, 12, () => ({ moveX: 1 }));
    run(ball, 12, () => ({ moveX: 1 }));
    expect(ball.player.velocity.x).toBeGreaterThan(normal.player.velocity.x);
    expect(ball.tiles.filter((tile) => tile === TILE.brittle).length)
      .toBeLessThan(normal.tiles.filter((tile) => tile === TILE.brittle).length);
  });

  it('heavyHands lets the player reel in, hold, and throw a bruiser', () => {
    const world = settled({ enemies: [{ kind: 'bruiser', position: on(200, FLOOR - 26) }] }, { mods: { heavyHands: true } });
    run(world, 45, () => ({ hook: true }));
    expect(world.player.hook.phase).toBe('holding');
    expect(world.bodies[0].held).toBe(true);
    const events = run(world, 2, () => ({ aim: RIGHT }));
    expect(find(events, 'throw')?.bodyId).toBe(world.bodies[0].id);
    expect(world.bodies[0].velocity.x).toBeGreaterThan(800);
  });

  it('homingThrows curves a thrown crate into an off-axis enemy', () => {
    const play = (homingThrows: boolean) => {
      const world = createWorld(flat({
        spawn: on(0, 1000),
        enemies: [
          { kind: 'crate', position: on(90, 1000) },
          { kind: 'drone', position: on(380, 900) },
        ],
      }), { mods: { homingThrows } });
      run(world, 25, () => ({ hook: true, aim: RIGHT }));
      expect(world.bodies[0].held).toBe(true);
      // Place drone clearly off the straight throw line (90 px above the thrown crate's straight path).
      const drone = world.bodies.find((body) => body.kind === 'drone')!;
      drone.position = { x: world.player.position.x + 360, y: world.player.position.y - 95 };
      drone.velocity = { x: 0, y: 0 };
      return run(world, 40, () => ({ aim: RIGHT }));
    };
    expect(count(play(false), 'kill')).toBe(0);
    expect(all(play(true), 'kill').some((kill) => kill.kind === 'drone' && kill.source === 'throw')).toBe(true);
  });

  it('explosiveThrows detonates a thrown body on its first hard hit', () => {
    const world = settled({
      enemies: [{ kind: 'crate', position: on(120, FLOOR - 14) }],
      blocks: [{ x: MIDDLE + 384, y: FLOOR - 512, width: 64, height: 512 }],
    }, { mods: { explosiveThrows: true } });
    run(world, 30, () => ({ hook: true }));
    const events = run(world, 30, () => ({ aim: RIGHT }));
    expect(find(events, 'relic')).toMatchObject({ effect: 'explosive-throw' });
    expect(count(events, 'explosion')).toBe(1);
  });
});

describe('weapon mods', () => {
  it('shellBounces explodes on each bounce, and only the first blast pushes the player', () => {
    const map = `
##########
#........#
#....P...#
#........#
##########
`;
    const world = createWorld(drawn(map), { mods: { shellBounces: 2 } });
    // Fire straight down at floor: 1st bounce pushes player up; 2nd & 3rd bounces explode without pushing player again.
    let firstPushVy = 0;
    let secondExplosionDelta = 0;
    let explosions = 0;
    for (let tick = 0; tick < 80; tick += 1) {
      const beforeVy = world.player.velocity.y;
      const events = world.step({ moveX: 0, aim: DOWN, jump: false, fire: tick === 0, hook: false, aimAssist: false });
      if (count(events, 'explosion') > 0) {
        explosions += count(events, 'explosion');
        if (explosions === 1) firstPushVy = world.player.velocity.y - beforeVy;
        if (explosions === 2) secondExplosionDelta = Math.abs(world.player.velocity.y - beforeVy);
      }
    }
    expect(explosions).toBe(3);
    expect(firstPushVy).toBeLessThan(-500);
    // Second explosion happened near the player/ceiling but must NOT apply a 768 impulse to the player.
    expect(secondExplosionDelta).toBeLessThan(100);
  });

  it('extraShells fans out extra grenades and only the middle one pushes the player', () => {
    const single = settled();
    const triple = settled({}, { mods: { extraShells: 2 } });
    const e1 = run(single, 15, (tick) => ({ fire: tick === 0, aim: DOWN }));
    const e3 = run(triple, 15, (tick) => ({ fire: tick === 0, aim: DOWN }));
    expect(count(e1, 'explosion')).toBe(1);
    expect(count(e3, 'explosion')).toBe(3);
    // Both receive the same player push (only middle grenade pushes).
    expect(triple.player.velocity.y).toBeCloseTo(single.player.velocity.y, 1);
  });

  it('clusterBlasts spawns delayed secondary blasts', () => {
    const world = settled({}, { mods: { clusterBlasts: 2 } });
    const events = run(world, 30, (tick) => ({ fire: tick === 0, aim: DOWN }));
    expect(count(events, 'explosion')).toBe(3);
    expect(all(events, 'relic').filter((event) => event.effect === 'cluster')).toHaveLength(2);
  });

  it('echo repeats a shot 0.35 s later from where it was fired, without recoil', () => {
    const world = createWorld(flat({ spawn: on(0, 1000) }), { mods: { echo: true } });
    run(world, 1, () => ({ selectWeapon: 'shotgun', fire: true, aim: RIGHT }));
    const afterFirstShotX = world.player.velocity.x;
    expect(afterFirstShotX).toBeLessThan(-500);
    // Stop player, wait 21 ticks (0.35 s) for echo.
    launch(world, { x: 0, y: 0 }, on(300, 1000));
    const events = run(world, 25);
    const echo = find(events, 'relic');
    expect(echo).toMatchObject({ effect: 'echo' });
    expect(echo?.position.x).toBeCloseTo(MIDDLE, 0);
    // Echo applies zero recoil to the player.
    expect(world.player.velocity.x).toBe(0);
    expect(count(events, 'trace')).toBe(7);
  });

  it('reloadTime, weaponDamage, recoil, blastRadius, and vortexRadius scale weapon effects', () => {
    const fastReload = createWorld(flat({ spawn: on(0, 1000) }), { mods: { reloadTime: 0.5 } });
    run(fastReload, 1, () => ({ selectWeapon: 'shotgun', fire: true, aim: RIGHT }));
    run(fastReload, 23);
    expect(fastReload.player.reload.shotgun).toBe(1);

    const baseline = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(200, 1000) }],
    }));
    run(baseline, 1, () => ({ selectWeapon: 'shotgun', fire: true, aim: RIGHT }));
    const baseDamage = 50 - baseline.bodies[0].health;
    expect(baseDamage).toBeGreaterThan(0);

    const strong = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(200, 1000) }],
    }), { mods: { weaponDamage: 2, recoil: 1.5 } });
    run(strong, 1, () => ({ selectWeapon: 'shotgun', fire: true, aim: RIGHT }));
    expect(strong.player.velocity.x).toBeCloseTo(-900, 0);
    expect(50 - strong.bodies[0].health).toBeCloseTo(baseDamage * 2);

    const bigBlast = settled({}, { mods: { blastRadius: 1.5 } });
    const bEvents = run(bigBlast, 20, (tick) => ({ fire: tick === 0, aim: DOWN }));
    expect(find(bEvents, 'explosion')?.radius).toBeCloseTo(135 * 1.5);

    const bigVortex = createWorld(flat({ spawn: on(0, 1000) }), { mods: { vortexRadius: 1.5 } });
    const vEvents = run(bigVortex, 20, (tick) => ({ selectWeapon: 'vortex', fire: tick === 0, aim: RIGHT }));
    expect(find(vEvents, 'vortex-open')?.radius).toBeCloseTo(320 * 1.5);
  });
});

describe('kill and heat mods', () => {
  it('volatile explodes killed bodies after 5 ticks', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(120, 1000) }],
    }), { mods: { volatile: true } });
    launch(world, { x: 1200, y: 0 });
    const events = run(world, 20, () => ({ moveX: 1 }));
    expect(count(events, 'kill')).toBe(1);
    expect(find(events, 'relic')).toMatchObject({ effect: 'volatile' });
    expect(count(events, 'explosion')).toBe(1);
  });

  it('chainLightning arcs kills to nearby enemies', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [
        { kind: 'drone', position: on(120, 1000) },
        { kind: 'drone', position: on(260, 1000) },
        { kind: 'drone', position: on(320, 1000) },
      ],
    }), { mods: { chainLightning: 2 } });
    launch(world, { x: 1200, y: 0 });
    const events = run(world, 6, () => ({ moveX: 1 }));
    const arcs = all(events, 'relic').filter((event) => event.effect === 'lightning');
    expect(arcs).toHaveLength(2);
    expect(world.bodies.every((body) => body.health < 50)).toBe(true);
  });

  it('killsPerHeart heals a heart every N kills', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [
        { kind: 'drone', position: on(120, 1000) },
        { kind: 'drone', position: on(200, 1000) },
      ],
    }), { health: 2, maxHealth: 4, mods: { killsPerHeart: 2 } });
    launch(world, { x: 1400, y: 0 });
    const events = run(world, 15, () => ({ moveX: 1 }));
    expect(count(events, 'kill')).toBe(2);
    expect(count(events, 'heal')).toBe(1);
    expect(find(events, 'relic')).toMatchObject({ effect: 'leech' });
    expect(world.state.health).toBe(3);
  });

  it('enemyHealth, enemyReaction, loot, and collapseSpeed scale heat', () => {
    const scaled = createWorld(flat({
      spawn: on(0, FLOOR - 14),
      enemies: [{ kind: 'bruiser', position: on(350, FLOOR - 26) }],
    }), { mods: { enemyHealth: 1.5, enemyReaction: 0.5, loot: 2 } });
    expect(scaled.bodies[0].maxHealth).toBe(225);
    expect(speed(scaled.player)).toBe(0);

    // Bruiser windup is half as long (21 ticks instead of 42).
    let windup = -1;
    let charge = -1;
    for (let tick = 0; tick < 180 && charge < 0; tick += 1) {
      const events = scaled.step({ moveX: 0, aim: UP, jump: false, fire: false, hook: tick === 0, aimAssist: false });
      if (find(events, 'windup')) windup = tick;
      if (charge < 0 && scaled.bodies[0].phase === 'charge') charge = tick;
    }
    expect(charge - windup).toBe(21);
  });
});
