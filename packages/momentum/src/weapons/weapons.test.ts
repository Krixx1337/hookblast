import { describe, expect, it } from 'vitest';
import type { HeistEvent, LevelDefinition } from '../heist-types';
import { WEAPON_ORDER, WEAPONS } from '../index';
import {
  count, createWorld, DOWN, find, flat, FLOOR, IDLE, launch, MIDDLE, on, RIGHT, run, settled, speed, UP,
  type FlatOptions, type InputAt,
} from '../test-support';
import type { Vec2, WeaponId } from '../types';
import type { World } from '../world';
import { WEAPON_DEFINITIONS } from './index';
import type { WeaponDefinition } from './types';

const SKY_Y = 2400;
const SKY_LEVEL: LevelDefinition = {
  kind: 'training', name: 'sky', theme: 'training', columns: 256, rows: 350, tiles: new Uint8Array(256 * 350),
  playerSpawn: { x: 4096, y: SKY_Y }, enemies: [], reinforcements: [], pickups: [], lasers: [], hints: [], parSeconds: 60,
};

const at = (degrees: number): Vec2 => ({ x: Math.cos(degrees * Math.PI / 180), y: Math.sin(degrees * Math.PI / 180) });
const inSky = (velocity: Vec2 = { x: 0, y: 0 }): World => {
  const world = createWorld(SKY_LEVEL);
  launch(world, velocity);
  return world;
};
const withDrone = (x: number, extra: FlatOptions = {}): World =>
  createWorld(flat({ spawn: on(0, 1000), enemies: [{ kind: 'drone', position: on(x, 1000) }], ...extra }));

describe('switching and reloading', () => {
  it('lists the weapons in slot order', () => {
    expect(WEAPON_ORDER).toEqual(['grenade', 'shotgun', 'gatling', 'vortex', 'blink']);
    expect(WEAPONS.map(({ reload }) => reload)).toEqual([0.35, 0.75, 4 / 60, 1.4, 1.2]);
  });

  it('swapping fast fires all five on five ticks in a row', () => {
    const world = inSky();
    const fired = run(world, WEAPON_ORDER.length, (tick) => ({ fire: true, selectWeapon: WEAPON_ORDER[tick] }))
      .flatMap((event) => (event.type === 'fire' ? [event.weapon] : []));
    expect(fired).toEqual(WEAPON_ORDER);
  });

  it.each(WEAPONS)('holding fire repeats the $id at its own pace', ({ id, reload }) => {
    const world = inSky();
    const shots: number[] = [];
    for (let tick = 0; tick < 180; tick += 1) {
      if (count(world.step({ ...IDLE, fire: true, selectWeapon: id }), 'fire')) shots.push(tick);
    }
    expect(shots[0]).toBe(0);
    expect(shots[1]).toBe(Math.round(reload * 60));
    expect(shots[2]).toBe(Math.round(reload * 120));
  });

  it('reloads weapons that are not in hand', () => {
    const world = inSky();
    run(world, 1, () => ({ fire: true }));
    run(world, 10, () => ({ selectWeapon: 'gatling' }));
    expect(world.player.reload.grenade).toBeCloseTo(10 / 21);
    run(world, 11);
    expect(world.player.reload.grenade).toBe(1);
    expect(count(run(world, 1, () => ({ fire: true, selectWeapon: 'grenade' })), 'fire')).toBe(1);
  });

  it('slamming a drone reloads everything, smashing a crate does not', () => {
    const slam = (kind: 'drone' | 'crate'): World => {
      const world = createWorld(flat({ spawn: on(0, 1000), enemies: [{ kind, position: on(3000, 1000) }] }));
      run(world, WEAPON_ORDER.length, (tick) => ({ fire: true, aim: UP, selectWeapon: WEAPON_ORDER[tick] }));
      launch(world, { x: 1500, y: 0 }, on(2900, world.bodies[0].position.y));
      run(world, 6, () => ({ moveX: 1 }));
      expect(world.bodies).toHaveLength(0);
      return world;
    };
    const { reload } = slam('drone').player;
    for (const { id } of WEAPONS) expect(reload[id], id).toBe(1);
    expect(slam('crate').player.reload.vortex).toBeLessThan(0.3);
  });

  it('a new weapon needs no change to World', () => {
    const id = 'fake' as WeaponId;
    const fake: WeaponDefinition = {
      id,
      name: 'Fake',
      reloadTicks: 10,
      fire: (context) => context.spawnShell({ velocity: { x: 600, y: 0 }, gravity: 0, fuse: 0.1 }),
      impact: (context, shell) => context.setPlayerVelocity({ x: shell.position.x - MIDDLE, y: -777 }),
    };
    const world = createWorld(flat({ spawn: on(0, 1000) }), {
      weapons: [...WEAPON_ORDER, id],
      definitions: [...WEAPON_DEFINITIONS, fake],
    });
    const events = run(world, 6, () => ({ fire: true, selectWeapon: id }));
    expect(find(events, 'fire')?.weapon).toBe(id);
    expect(world.player.weapon).toBe(id);
    expect(world.player.reload[id]).toBeCloseTo(0.5);
    run(world, 1);
    expect(world.player.velocity.y).toBe(-777);
  });
});

describe('kills name the weapon behind them', () => {
  const kills = (events: HeistEvent[]) => events.flatMap((event) => (event.type === 'kill' ? [event] : []));

  it('a vortex keeps its kills while the gatling is firing', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(225, 800) }, { kind: 'drone', position: on(225, 1200) }],
    }));
    const events = run(world, 60, (tick) => (tick === 0
      ? { fire: true, selectWeapon: 'vortex', aim: RIGHT }
      : { fire: true, selectWeapon: 'gatling', aim: { x: -1, y: 0 } }));
    expect(count(events, 'trace')).toBeGreaterThan(10);
    expect(kills(events).map(({ weapon }) => weapon)).toEqual(['vortex', 'vortex']);
  });

  it('direct shots, wall hits and knock-on kills', () => {
    const shot = withDrone(50);
    shot.bodies[0].health = 10;
    expect(kills(run(shot, 1, () => ({ fire: true, selectWeapon: 'shotgun' })))[0].weapon).toBe('shotgun');

    const wall = withDrone(50, { blocks: [{ x: MIDDLE + 416, y: 0, width: 64, height: 2016 }] });
    const [splat] = kills(run(wall, 40, (tick) => ({ fire: tick === 0, selectWeapon: 'shotgun' })));
    expect(splat).toMatchObject({ source: 'terrain', weapon: 'shotgun' });

    // The first drone is shot into the second, which no weapon ever touched.
    const row = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(50, 1000) }, { kind: 'drone', position: on(500, 1000) }],
    }));
    const bystander = row.bodies.find((body) => body.position.x > MIDDLE + 400)?.id;
    const knockOn = kills(run(row, 40, (tick) => ({ fire: tick === 0, selectWeapon: 'shotgun' })))
      .find(({ bodyId }) => bodyId === bystander);
    expect(knockOn).toMatchObject({ source: 'throw', weapon: 'shotgun' });
  });

  it('plain slams and hook throws name none, even after a weapon hit', () => {
    const slam = withDrone(200);
    run(slam, 1, () => ({ fire: true, selectWeapon: 'gatling' }));
    expect(slam.bodies[0].movedBy).toBe('gatling');
    launch(slam, { x: 1500, y: 0 }, on(100, slam.bodies[0].position.y));
    const [slammed] = kills(run(slam, 8, () => ({ moveX: 1 })));
    expect(slammed.source).toBe('slam');
    expect(slammed.weapon).toBeUndefined();

    const thrower = settled({
      enemies: [{ kind: 'crate', position: on(200, FLOOR - 14) }],
      blocks: [{ x: MIDDLE - 416, y: FLOOR - 1216, width: 64, height: 1216 }],
    });
    run(thrower, 1, () => ({ fire: true, selectWeapon: 'gatling' }));
    expect(thrower.bodies[0].movedBy).toBe('gatling');
    run(thrower, 40, () => ({ hook: true }));
    expect(thrower.bodies[0].held).toBe(true);
    const [thrown] = kills(run(thrower, 40, () => ({ aim: { x: -1, y: -0.2 } })));
    expect(thrown).toMatchObject({ kind: 'crate', source: 'terrain' });
    expect(thrown.weapon).toBeUndefined();
  });
});

describe('no weapon climbs on its own', () => {
  it.each(WEAPON_ORDER)('%s, held for 5 s in open air (10-degree aim steps)', (weapon) => {
    const aims: InputAt[] = [];
    for (let base = 0; base < 360; base += 10) {
      for (const spin of [0, 1, 3, 13, 45, 180, -3, -13]) aims.push((tick) => ({ aim: at(base + spin * tick) }));
      // Relative to where the player is going.
      aims.push((_, { player: { velocity } }) => ({
        aim: at(Math.atan2(velocity.y, velocity.x) * 180 / Math.PI + base),
      }));
    }
    let highest = -Infinity;
    for (const aim of aims) {
      for (const moveX of [0, 1]) {
        const world = inSky();
        run(world, 300, (tick, current) => ({
          fire: true, moveX, selectWeapon: weapon, ...aim(tick, current),
        }));
        highest = Math.max(highest, SKY_Y - world.player.position.y);
      }
    }
    expect(highest).toBeLessThan(0);
  });

  it('blink, tap-fired to teleport at any cadence and 5-degree aim steps, never climbs over 5 s', () => {
    let highest = -Infinity;
    let blinks = 0;
    for (let base = 0; base < 360; base += 5) {
      const aim = at(base);
      for (const delay of [2, 8, 16, 24, 26]) {
        const world = inSky();
        let firedAt = -999;
        let waiting = false;
        const events = run(world, 300, (tick, current) => {
          if (waiting && tick - firedAt >= delay) {
            waiting = false;
            return { fire: true, selectWeapon: 'blink', aim };
          }
          if (!waiting && current.player.reload.blink >= 1) {
            firedAt = tick;
            waiting = true;
            return { fire: true, selectWeapon: 'blink', aim };
          }
          return { fire: false, selectWeapon: 'blink', aim };
        });
        blinks += count(events, 'blink');
        highest = Math.max(highest, SKY_Y - world.player.position.y);
      }
    }
    expect(blinks).toBeGreaterThan(500);
    expect(highest).toBeLessThan(0);
  });
});

describe('grenade', () => {
  it('holding fire through a jump gives the same launch as one well-timed shot', () => {
    const peak = (jumpAt: number, held: boolean): number => {
      const world = settled();
      let top = 0;
      run(world, 60, (tick, current) => {
        top = Math.max(top, FLOOR - 14 - current.player.position.y);
        return { aim: DOWN, jump: tick === jumpAt, fire: held || tick === 0 };
      });
      return top;
    };
    for (let jumpAt = 0; jumpAt <= 6; jumpAt += 1) expect(peak(jumpAt, true)).toBeCloseTo(peak(jumpAt, false), 5);
  });
});

describe('shotgun', () => {
  const blast = (world: World, input: InputAt = () => ({})): HeistEvent[] =>
    run(world, 1, (tick, current) => ({ fire: true, selectWeapon: 'shotgun', ...input(tick, current) }));

  it('throws a point-blank drone at about 1300 and nearly kills it', () => {
    const world = withDrone(50);
    const events = blast(world);
    expect(count(events, 'trace')).toBe(7);
    expect(speed(world.bodies[0])).toBeGreaterThan(1200);
    expect(speed(world.bodies[0])).toBeLessThan(1400);
    expect(world.bodies[0].health).toBeGreaterThan(0);
    expect(world.bodies[0].health).toBeLessThan(15);
    expect(world.bodies[0].owned).toBeGreaterThan(1.4);
  });

  it('fades with distance and stops at 300', () => {
    const near = withDrone(100);
    const far = withDrone(280);
    const beyond = withDrone(330);
    for (const world of [near, far, beyond]) blast(world);
    expect(far.bodies[0].health).toBeGreaterThan(near.bodies[0].health);
    expect(far.bodies[0].health).toBeLessThan(50);
    expect(beyond.bodies[0].health).toBe(50);
  });

  it('is stopped by solids and by the nearest body', () => {
    const wall = withDrone(150, { blocks: [{ x: MIDDLE + 64, y: 896, width: 32, height: 224 }] });
    const events = blast(wall);
    expect(wall.bodies[0].health).toBe(50);
    expect(events.every((event) => event.type !== 'trace' || event.to.x <= MIDDLE + 64.001)).toBe(true);
    const row = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(40, 1000) }, { kind: 'drone', position: on(220, 1000) }],
    }));
    blast(row);
    expect(row.bodies.find((body) => body.position.x > MIDDLE + 200)?.health).toBe(50);
  });

  it('never hits the held body', () => {
    const world = settled({ enemies: [{ kind: 'crate', position: on(200, FLOOR - 14) }] });
    run(world, 40, () => ({ hook: true }));
    expect(world.bodies[0].held).toBe(true);
    const events = blast(world, () => ({ hook: true }));
    expect(events.every((event) => event.type !== 'trace' || event.bodyId === undefined)).toBe(true);
    expect(world.bodies[0].health).toBe(40);
  });

  it('kick removes 60% of opposing velocity and kicks 600 opposite the aim across angles', () => {
    const falling = inSky({ x: 0, y: 1000 });
    blast(falling, () => ({ aim: DOWN }));
    expect(falling.player.velocity.y).toBeCloseTo((1000 + 1250 / 60) * 0.4 - 600, 1);

    const running = inSky({ x: 500, y: 0 });
    blast(running, () => ({ aim: RIGHT, moveX: 1 }));
    expect(running.player.velocity.x).toBeCloseTo(500 * 0.4 - 600);

    const helped = inSky({ x: 500, y: 0 });
    blast(helped, () => ({ aim: { x: -1, y: 0 }, moveX: 1 }));
    expect(helped.player.velocity.x).toBeCloseTo(1100);

    // 5-degree steps: kick always opposes aim and never exceeds 600 + 0.6 * opposing speed.
    for (let deg = 0; deg < 360; deg += 5) {
      const aim = at(deg);
      const world = inSky({ x: 400, y: 0 });
      blast(world, () => ({ aim, moveX: 1 }));
      const after = world.player.velocity;
      const against = Math.max(0, 400 * aim.x + (1250 / 60) * aim.y);
      expect(after.x).toBeCloseTo(400 - aim.x * (against * 0.6 + 600), 1);
      expect(after.y).toBeCloseTo(1250 / 60 - aim.y * (against * 0.6 + 600), 1);
    }
  });

  it('credits a kill to the shot', () => {
    const world = withDrone(50);
    world.bodies[0].health = 10;
    expect(find(blast(world), 'kill')).toMatchObject({ kind: 'drone', source: 'shot', chain: 1 });
  });
});

describe('gatling', () => {
  const hold = (aim: Vec2, moveX = 0): InputAt => () => ({ fire: true, selectWeapon: 'gatling', aim, moveX });

  it('wears a drone down from 600 px away, and reaches no further than 700', () => {
    const world = settled({ enemies: [{ kind: 'drone', position: on(600, FLOOR - 14) }] });
    const events = run(world, 60, hold(RIGHT, 1));
    const hits = events.filter((event) => event.type === 'trace' && event.bodyId !== undefined).length;
    expect(hits).toBeGreaterThan(2);
    expect(world.bodies[0]?.health ?? 0).toBeCloseTo(Math.max(0, 50 - 7 * hits));
    const far = withDrone(760);
    run(far, 10, hold(RIGHT));
    expect(far.bodies[0].health).toBe(50);
  });

  it('kills with direct hits', () => {
    const world = settled({ enemies: [{ kind: 'bruiser', position: on(300, FLOOR - 26) }] });
    let kill;
    for (let tick = 0; tick < 200 && !kill; tick += 1) kill = find(run(world, 1, hold(RIGHT, 1)), 'kill');
    expect(kill).toMatchObject({ kind: 'bruiser', source: 'shot' });
  });

  it('slows a fall but never stops it', () => {
    const plain = inSky();
    const glide = inSky();
    run(plain, 60);
    run(glide, 60, hold(DOWN));
    expect(glide.player.velocity.y).toBeGreaterThan(150);
    expect(glide.player.velocity.y).toBeLessThan(plain.player.velocity.y * 0.35);
  });

  it('builds sideways speed to 900, never beyond, and takes none away', () => {
    const world = inSky();
    run(world, 200, hold({ x: -1, y: 0 }, 1));
    expect(world.player.velocity.x).toBeCloseTo(900);
    const fast = inSky({ x: 1500, y: 0 });
    run(fast, 30, hold({ x: -1, y: 0 }, 1));
    expect(fast.player.velocity.x).toBe(1500);
  });
});

describe('vortex', () => {
  const cast = (aim: Vec2, extra = {}): InputAt => (tick) => ({ fire: tick === 0, selectWeapon: 'vortex', aim, ...extra });

  it('opens by itself or on contact, then pops', () => {
    const world = inSky();
    const opened: number[] = [];
    const popped: number[] = [];
    for (let tick = 0; tick < 60; tick += 1) {
      const events = run(world, 1, () => cast(RIGHT)(tick, world));
      if (count(events, 'vortex-open')) opened.push(tick);
      if (count(events, 'vortex-pop')) popped.push(tick);
      if (world.vortices.length > 0) expect(world.vortices[0].progress).toBeLessThan(1);
    }
    expect(opened).toEqual([15]);
    expect(popped).toEqual([15 + 27]);
    expect(world.vortices).toHaveLength(0);
    const wall = createWorld(flat({ spawn: on(0, 1000), blocks: [{ x: MIDDLE + 64, y: 800, width: 64, height: 416 }] }));
    expect(find(run(wall, 6, cast(RIGHT)), 'vortex-open')?.position.x).toBeCloseTo(MIDDLE + 64);
  });

  it('slings a slow player towards it and on past', () => {
    const world = inSky();
    run(world, 45, cast(RIGHT, { moveX: 1 }));
    expect(world.player.velocity.x).toBeGreaterThan(950);
  });

  it('turns a 1500 px/s player without braking them hard', () => {
    const world = inSky({ x: 1500, y: 0 });
    let slowest = Infinity;
    let turned = 0;
    run(world, 45, (tick, current) => {
      const { velocity } = current.player;
      slowest = Math.min(slowest, speed(current.player));
      turned = Math.max(turned, Math.atan2(Math.abs(velocity.y), velocity.x) * 180 / Math.PI);
      return cast(at(30), { moveX: tick < 15 ? 1 : 0 })(tick, current);
    });
    expect(turned).toBeGreaterThan(80);
    expect(slowest).toBeGreaterThan(1200);
  });

  it('smashes the drones it gathers into each other', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(225, 800) }, { kind: 'drone', position: on(225, 1200) }],
    }));
    const events = run(world, 60, cast(RIGHT));
    const kills = events.filter((event) => event.type === 'kill');
    expect(kills).toHaveLength(2);
    expect(kills[0]).toMatchObject({ kind: 'drone', source: 'throw' });
  });

  it('pop throws bodies out and gets the credit', () => {
    const world = withDrone(225);
    world.bodies[0].health = 5;
    expect(find(run(world, 60, cast(RIGHT)), 'kill')).toMatchObject({ kind: 'drone', source: 'blast' });
  });
});

describe('blink', () => {
  it('slices through a drone, bounces off a wall, and teleports on second press', () => {
    const world = createWorld(flat({
      spawn: on(0, 1000),
      enemies: [{ kind: 'drone', position: on(120, 1000) }],
      blocks: [{ x: MIDDLE + 256, y: 800, width: 64, height: 416 }],
    }));
    const events = run(world, 20, (tick) => ({
      selectWeapon: 'blink',
      aim: RIGHT,
      fire: tick === 0 || tick === 15,
    }));
    expect(find(events, 'kill')).toMatchObject({ kind: 'drone', source: 'shot', weapon: 'blink' });
    const blinkEvent = find(events, 'blink');
    expect(blinkEvent).toBeDefined();
    expect(world.shells).toHaveLength(0);
    // Reload restarted on teleport (tick 15 -> 4 ticks later, still near 0).
    expect(world.player.reload.blink).toBeLessThan(0.15);
    // Disc bounced off the wall at x = MIDDLE + 256, so player is moving left after teleporting.
    expect(world.player.velocity.x).toBeLessThan(-500);
  });

  it('caps upward speed on teleport, shakes off terrain hook, and keeps a held body', () => {
    const world = settled({
      enemies: [{ kind: 'crate', position: on(150, FLOOR - 14) }],
    });
    run(world, 40, () => ({ hook: true }));
    expect(world.bodies[0].held).toBe(true);
    const events = run(world, 12, (tick) => ({
      selectWeapon: 'blink',
      hook: true,
      aim: UP,
      fire: tick === 0 || tick === 8,
    }));
    expect(count(events, 'blink')).toBe(1);
    expect(world.player.hook.phase).toBe('holding');
    expect(world.bodies[0].held).toBe(true);
    expect(world.player.velocity.y).toBeGreaterThanOrEqual(-300.001);
  });
});
