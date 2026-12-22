import { describe, expect, it } from 'vitest';
import type { HeistEvent } from './heist-types';
import {
  awaken, count, createWorld, find, flat, FLOOR, gap, IDLE, launch, MIDDLE, on, RIGHT, run, settled, speed, UP,
  type FlatOptions,
} from './test-support';
import type { Vec2 } from './types';
import { WEAPONS, WEAPON_ORDER } from './weapons';
import type { World } from './world';

const GROUND = FLOOR - 14;

function still(options: FlatOptions = {}): World {
  return createWorld(flat({ spawn: on(0, 1000), ...options }));
}

describe('slam', () => {
  it('a plain jump or running jump onto a drone never kills or hurts it', () => {
    for (const moveX of [0, 1]) {
      for (let offset = -40; offset <= 160; offset += 8) {
        const world = createWorld(flat({ enemies: [{ kind: 'drone', position: on(offset + moveX * 250, GROUND - 60) }] }));
        const events = run(world, 100, (tick) => ({ moveX, jump: tick === 20 }));
        expect(count(events, 'kill')).toBe(0);
        expect(world.bodies[0]?.health).toBe(50);
      }
    }
  });

  it('touching a drone while slamming always kills it', () => {
    for (const pace of [860, 1200, 2400]) {
      for (let side = -26; side <= 26; side += 4) {
        const world = still({ enemies: [{ kind: 'drone', position: on(300, 1000) }] });
        launch(world, { x: pace, y: 0 }, on(300 - pace / 10, world.bodies[0].position.y + side));
        const kill = find(run(world, 15, () => ({ moveX: 1 })), 'kill');
        expect(kill, `pace ${pace}, side ${side}`).toMatchObject({ kind: 'drone', source: 'slam', chain: 1 });
      }
    }
  });

  it('a kill keeps 92% of the speed and reloads every weapon', () => {
    const world = still({ enemies: [{ kind: 'drone', position: on(200, 1000) }] });
    run(world, 1, () => ({ fire: true, aim: UP }));
    expect(world.player.reload.grenade).toBeLessThan(1);
    launch(world, { x: 1500, y: 0 }, on(100, 1000));
    let events: HeistEvent[] = [];
    while (count(events, 'kill') === 0 && world.tick < 20) events = world.step({ ...IDLE, moveX: 1 });
    expect(world.player.velocity.x).toBeCloseTo(1500 * 0.92, 0);
    expect(count(events, 'weapons-reloaded')).toBe(1);
    for (const { id } of WEAPONS) expect(world.player.reload[id], id).toBe(1);
  });

  it('a hit that does not kill bounces the player at 70% and follows the damage law', () => {
    const world = still({ enemies: [{ kind: 'bruiser', position: on(300, 1000) }] });
    const bruiser = world.bodies[0];
    launch(world, { x: 1100, y: 0 }, on(180, 1000));
    const events = run(world, 6, () => ({ moveX: 1 }));
    const impact = find(events, 'impact');
    expect(impact?.speed).toBeGreaterThan(1090);
    expect(impact?.damage).toBeCloseTo(((impact?.speed ?? 0) - 600) / 5);
    expect(bruiser.health).toBeCloseTo(150 - (impact?.damage ?? 0));
    expect(world.player.velocity.x).toBeLessThan(-600);
    expect(count(events, 'kill')).toBe(0);
  });

  it('a fast enough slam kills a bruiser', () => {
    const world = still({ enemies: [{ kind: 'bruiser', position: on(300, 1000) }] });
    launch(world, { x: 1450, y: 0 }, on(180, 1000));
    expect(find(run(world, 6, () => ({ moveX: 1 })), 'kill')).toMatchObject({ kind: 'bruiser', source: 'slam' });
  });

  it('slamming is reported from 850 up', () => {
    const world = still();
    launch(world, { x: 840, y: 0 });
    run(world, 1, () => ({ moveX: 1 }));
    expect(world.player.slamming).toBe(false);
    launch(world, { x: 851, y: 0 });
    run(world, 1, () => ({ moveX: 1 }));
    expect(world.player.slamming).toBe(true);
  });
});

/** Player on the ground; hooks the body to the right, then throws it along `aim`. */
function catchAndThrow(options: FlatOptions, aim: Vec2, ticks = 60): { world: World; events: HeistEvent[]; id: number } {
  const world = settled(options);
  const events: HeistEvent[] = [];
  let tick = 0;
  while (world.player.hook.phase !== 'holding' && tick < 60) {
    events.push(...world.step({ ...IDLE, hook: true }));
    tick += 1;
  }
  expect(world.player.hook.phase).toBe('holding');
  const id = world.player.hook.bodyId ?? -1;
  events.push(...run(world, 5, () => ({ hook: true, aim })));
  events.push(...run(world, ticks, () => ({ aim })));
  return { world, events, id };
}

describe('catch and throw', () => {
  it.each(['drone', 'crate'] as const)('a thrown %s kills another drone', (kind) => {
    const { world, events, id } = catchAndThrow({
      enemies: [{ kind, position: on(250, GROUND) }, { kind: 'drone', position: on(-300, GROUND - 20) }],
    }, { x: -1, y: -0.05 });
    expect(find(events, 'catch')?.bodyId).toBe(id);
    expect(find(events, 'throw')?.bodyId).toBe(id);
    const kills = events.filter((event) => event.type === 'kill');
    expect(kills.some((kill) => kill.type === 'kill' && kill.kind === 'drone' && kill.bodyId !== id && kill.source === 'throw')).toBe(true);
    expect(world.stats.kills).toBeGreaterThan(0);
  });

  it('throws at player velocity plus 900 along the aim, with a slight recoil', () => {
    const world = settled({ enemies: [{ kind: 'crate', position: on(200, GROUND) }] });
    run(world, 40, () => ({ hook: true }));
    expect(world.bodies[0].held).toBe(true);
    launch(world, { x: 0, y: -500 });
    run(world, 1, () => ({ aim: UP }));
    expect(world.bodies[0].velocity.y).toBeLessThan(-1330);
    expect(world.player.velocity.y).toBeGreaterThan(-440);
    expect(world.bodies[0]).toMatchObject({ held: false });
    expect(world.bodies[0].owned).toBeGreaterThan(1.4);
  });

  it('a throw against the player\'s own motion still leaves at 900', () => {
    const world = settled({ enemies: [{ kind: 'crate', position: on(200, GROUND) }] });
    run(world, 40, () => ({ hook: true }));
    launch(world, { x: 1000, y: -500 });
    run(world, 1, () => ({ aim: { x: -1, y: 0 } }));
    expect(world.bodies[0].velocity.x).toBeCloseTo(-900);
  });

  it('catches a crate even while flying away from it at 1400', () => {
    const world = still({ enemies: [{ kind: 'crate', position: on(200, 1000) }] });
    launch(world, { x: -1400, y: 0 });
    const events = run(world, 60, () => ({ hook: true, moveX: -1 }));
    expect(count(events, 'catch')).toBe(1);
  });

  it('pulls the player to a bruiser more than the bruiser to the player', () => {
    const world = settled({ enemies: [{ kind: 'bruiser', position: on(400, FLOOR - 26) }] });
    const start = world.bodies[0].position.x;
    const playerStart = world.player.position.x;
    run(world, 22, () => ({ hook: true }));
    expect(world.player.position.x - playerStart).toBeGreaterThan((start - world.bodies[0].position.x) * 2);
    expect(world.bodies[0].held).toBe(false);
  });

  it('controller aim assist bends a launch to a visible body only', () => {
    const angle = 9 * Math.PI / 180;
    const aim = { x: Math.cos(angle), y: -Math.sin(angle) };
    const attach = (aimAssist: boolean, wall: boolean): number | undefined => {
      const world = still({
        enemies: [{ kind: 'drone', position: on(350, 1000) }],
        ...(wall ? { blocks: [{ x: MIDDLE + 192, y: 960, width: 32, height: 96 }] } : {}),
      });
      return find(run(world, 10, () => ({ hook: true, aimAssist, aim })), 'hook-attach')?.bodyId;
    };
    expect(attach(false, false)).toBeUndefined();
    expect(attach(true, false)).toBeDefined();
    expect(attach(true, true)).toBeUndefined();
  });

  it('takes up the slack smoothly when it hooks a body at full range', () => {
    const world = still({ enemies: [{ kind: 'bruiser', position: on(416, 1000) }] });
    let attached = 0;
    let previous = world.player.position.x;
    for (let tick = 0; tick < 40; tick += 1) {
      world.step({ ...IDLE, hook: true });
      const { hook, position } = world.player;
      const reach = gap(position, hook.position);
      if (hook.phase === 'attached') {
        attached += 1;
        // Never further in one tick than its own speed plus a sliver of slack.
        expect(position.x - previous).toBeLessThan(speed(world.player) / 60 + 4);
        if (attached === 1) expect(reach).toBeGreaterThan(390);
        if (attached > 13) expect(reach).toBeLessThanOrEqual(380.001);
      }
      previous = position.x;
    }
    expect(attached).toBeGreaterThan(18);
  });

  it('never leaves a held or thrown body in a wall', () => {
    const wall = { x: MIDDLE + 32, y: FLOOR - 608, width: 32, height: 608 };
    const world = settled({ enemies: [{ kind: 'crate', position: on(-200, GROUND) }], blocks: [wall] });
    run(world, 40, () => ({ hook: true, aim: { x: -1, y: 0 } }));
    run(world, 5, () => ({ hook: true, aim: RIGHT, moveX: 1 }));
    expect(world.bodies[0].held).toBe(true);
    expect(world.bodies[0].position.x).toBeLessThanOrEqual(MIDDLE + 32 - 14);
    const events = run(world, 3);
    expect(find(events, 'kill')).toMatchObject({ kind: 'crate', source: 'terrain' });
  });
});

/** Fires one shell to the right and stops on the tick it explodes. */
function blastDrone(world: World): void {
  for (let tick = 0; tick < 60; tick += 1) {
    if (find(world.step({ ...IDLE, fire: tick === 0, aim: { x: 1, y: -0.2 } }), 'explosion')) return;
  }
  throw new Error('no explosion');
}

describe('blasts and bodies', () => {
  it('a blast alone launches a drone but does not kill it', () => {
    const world = still({ enemies: [{ kind: 'drone', position: on(300, 1000) }] });
    const drone = world.bodies[0];
    blastDrone(world);
    expect(drone.health).toBeCloseTo(20);
    expect(speed(drone)).toBeGreaterThan(1700);
    expect(drone.owned).toBeGreaterThan(0);
  });

  it('a launched drone dies on the wall and the kill counts', () => {
    const world = still({
      enemies: [{ kind: 'drone', position: on(300, 1000) }],
      blocks: [{ x: MIDDLE + 704, y: 0, width: 64, height: 2016 }],
    });
    const events = run(world, 60, (tick) => ({ fire: tick === 0, aim: { x: 1, y: -0.2 } }));
    expect(find(events, 'kill')).toMatchObject({ kind: 'drone', source: 'terrain', chain: 1 });
  });

  it('breaking a crate reports a kill but never feeds the chain', () => {
    const { world, events } = catchAndThrow({
      enemies: [{ kind: 'crate', position: on(250, GROUND) }],
      blocks: [{ x: MIDDLE - 416, y: FLOOR - 1216, width: 64, height: 1216 }],
    }, { x: -1, y: -0.2 });
    expect(find(events, 'kill')).toMatchObject({ kind: 'crate', source: 'terrain', chain: 0 });
    expect(world.stats.kills).toBe(0);
  });

  it('stops counting as the player\'s after 1.5 s', () => {
    const world = still({ enemies: [{ kind: 'drone', position: on(300, 1000) }] });
    const drone = world.bodies[0];
    blastDrone(world);
    expect(drone.owned).toBeGreaterThan(1.45);
    run(world, 88);
    expect(drone.owned).toBeGreaterThan(0);
    run(world, 3);
    expect(drone.owned).toBe(0);
  });

  it('knock-on credit follows the faster body along the collision normal', () => {
    // Case 1: second body (b) is owned & fast flying left into stationary unowned first body (a).
    const reverse = still({
      enemies: [{ kind: 'drone', position: on(200, 1000) }, { kind: 'drone', position: on(260, 1000) }],
    });
    const [a1, b1] = reverse.bodies;
    b1.velocity = { x: -1400, y: 0 };
    b1.owned = 1.2;
    b1.movedBy = 'grenade';
    const events1 = run(reverse, 5);
    expect(find(events1, 'kill')).toMatchObject({ bodyId: a1.id, source: 'throw', weapon: 'grenade' });

    // Case 2: slow owned body (a) hit by fast UNOWNED body (b) — ownership must NOT transfer to b.
    const unowned = still({
      enemies: [{ kind: 'drone', position: on(200, 1000) }, { kind: 'drone', position: on(260, 1000) }],
    });
    const [a2, b2] = unowned.bodies;
    a2.velocity = { x: 100, y: 0 };
    a2.owned = 1.2;
    a2.movedBy = 'shotgun';
    b2.velocity = { x: -1400, y: 0 };
    b2.owned = 0;
    const events2 = run(unowned, 5);
    // a2 dies from being hit by b2 (a2 was owned so a2's death is credited), while b2 stays unowned and is NOT credited.
    const kills2 = events2.filter((event) => event.type === 'kill');
    expect(kills2.some((kill) => kill.type === 'kill' && kill.bodyId === b2.id)).toBe(false);
    expect(b2.owned).toBe(0);
  });
});

describe('bruiser', () => {
  const pen = (): World => createWorld(flat({
    enemies: [{ kind: 'bruiser', position: on(350, FLOOR - 26) }],
    blocks: [{ x: MIDDLE - 320, y: FLOOR - 512, width: 64, height: 512 }],
  }));

  it('ignores a new player until 1.5 s after their first input', () => {
    const world = pen();
    expect(count(run(world, 600), 'windup')).toBe(0);
    world.bodies[0].position.x = MIDDLE + 350;
    expect(count(run(world, 90, (tick) => ({ hook: tick === 0, aim: UP })), 'windup')).toBe(0);
    expect(count(run(world, 30), 'windup')).toBe(1);
  });

  it('winds up for exactly 42 ticks, then charges and knocks the player away', () => {
    const world = pen();
    const at = { windup: -1, charge: -1, hit: -1 };
    for (let tick = 0; tick < 300 && at.hit < 0; tick += 1) {
      const events = world.step({ ...IDLE, hook: tick === 0, aim: UP });
      if (find(events, 'windup')) at.windup = tick;
      if (at.charge < 0 && world.bodies[0].phase === 'charge') at.charge = tick;
      if (find(events, 'player-hit')) at.hit = tick;
    }
    expect(at.windup).toBeGreaterThan(80);
    expect(at.charge - at.windup).toBe(42);
    expect(at.hit).toBeGreaterThan(at.charge);
    expect(world.player.velocity.x).toBeLessThan(-690);
    expect(world.player.velocity.y).toBeLessThan(-400);
    expect(world.player.slamming).toBe(false);
  });

  it('is stunned after hitting a wall', () => {
    const world = pen();
    awaken(world);
    const phases = new Set<string>();
    run(world, 200, (_, current) => {
      phases.add(current.bodies[0].phase);
      // Out of the charge's way, but still noticed before that.
      if (current.bodies[0].phase === 'charge') launch(current, { x: 0, y: 0 }, on(0, FLOOR - 400));
      return {};
    });
    expect(phases.has('charge')).toBe(true);
    expect(phases.has('stunned')).toBe(true);
  });

  /** Puts a charging bruiser on top of the player. */
  const charge = (world: World, body = world.bodies[0]): void => {
    body.phase = 'charge';
    body.phaseTicks = 0;
    body.position = { x: world.player.position.x + 45, y: FLOOR - 26 };
    body.velocity = { x: -700, y: 0 };
    body.facing = -1;
  };

  it('a hit breaks the chain', () => {
    const world = pen();
    awaken(world);
    world.stats.chain = 3;
    charge(world);
    const events = run(world, 3);
    expect(count(events, 'player-hit')).toBe(1);
    expect(find(events, 'chain-lost')?.chain).toBe(3);
    expect(world.stats.chain).toBe(0);
  });

  it('after a hit, no bruiser can hit again for 1.2 s', () => {
    const world = createWorld(flat({
      enemies: [{ kind: 'bruiser', position: on(350, FLOOR - 26) }, { kind: 'bruiser', position: on(2000, FLOOR - 26) }],
    }));
    awaken(world);
    charge(world);
    let hit = -1;
    let again = -1;
    for (let tick = 0; tick < 200 && again < 0; tick += 1) {
      const events = world.step(IDLE);
      if (find(events, 'player-hit')) {
        if (hit < 0) hit = tick;
        else again = tick;
      }
      if (hit >= 0) charge(world, world.bodies[tick % 2]);
    }
    expect(hit).toBeGreaterThanOrEqual(0);
    expect(again - hit).toBeGreaterThanOrEqual(71);
    expect(again - hit).toBeLessThan(77);
  });

  it('a slam stuns a winding-up bruiser, and beats a charging one from behind but not head-on', () => {
    // Windup: slammed head-on stuns it.
    const windup = still({ enemies: [{ kind: 'bruiser', position: on(300, 1000) }] });
    windup.bodies[0].phase = 'windup';
    windup.bodies[0].facing = -1;
    launch(windup, { x: 1000, y: 0 }, on(180, 1000));
    const windupEvents = run(windup, 6, () => ({ moveX: 1 }));
    expect(count(windupEvents, 'player-hit')).toBe(0);
    expect(windup.bodies[0].phase).toBe('stunned');

    // Charging from behind (bruiser facing right, player slams right into its back): stuns it.
    const behind = still({ enemies: [{ kind: 'bruiser', position: on(300, 1000) }] });
    behind.bodies[0].phase = 'charge';
    behind.bodies[0].facing = 1;
    launch(behind, { x: 1000, y: 0 }, on(180, 1000));
    const behindEvents = run(behind, 6, () => ({ moveX: 1 }));
    expect(count(behindEvents, 'player-hit')).toBe(0);
    expect(behind.bodies[0].phase).toBe('stunned');

    // Charging head-on (bruiser facing left, player slams right into its horns): charge wins.
    const headOn = still({ enemies: [{ kind: 'bruiser', position: on(300, 1000) }] });
    awaken(headOn);
    headOn.bodies[0].position = on(300, 1000);
    headOn.bodies[0].velocity = { x: 0, y: 0 };
    headOn.bodies[0].phase = 'charge';
    headOn.bodies[0].facing = -1;
    launch(headOn, { x: 1000, y: 0 }, on(180, 1000));
    const headOnEvents = run(headOn, 6, () => ({ moveX: 1 }));
    expect(count(headOnEvents, 'player-hit')).toBe(1);
    expect(headOn.bodies[0].health).toBe(150);

    // With slamShield, even a head-on slam beats a charging bruiser.
    const shielded = createWorld(flat({ spawn: on(0, 1000), enemies: [{ kind: 'bruiser', position: on(300, 1000) }] }), {
      mods: { slamShield: true },
    });
    awaken(shielded);
    shielded.bodies[0].position = on(300, 1000);
    shielded.bodies[0].velocity = { x: 0, y: 0 };
    shielded.bodies[0].phase = 'charge';
    shielded.bodies[0].facing = -1;
    launch(shielded, { x: 1000, y: 0 }, on(180, 1000));
    const shieldedEvents = run(shielded, 6, () => ({ moveX: 1 }));
    expect(count(shieldedEvents, 'player-hit')).toBe(0);
    expect(shielded.bodies[0].phase).toBe('stunned');
  });

  it('slamShield prevents charge contact damage while slamming even at low relative closing speed', () => {
    const setup = (slamShield: boolean): World => {
      const world = createWorld(flat({ spawn: on(0, 1000), enemies: [{ kind: 'bruiser', position: on(285, 1000) }] }), {
        mods: { slamShield },
      });
      awaken(world);
      world.bodies[0].position = on(285, 1000);
      world.bodies[0].velocity = { x: 700, y: 0 };
      world.bodies[0].phase = 'charge';
      world.bodies[0].facing = 1;
      launch(world, { x: 900, y: 0 }, on(240, 1000));
      return world;
    };

    const unshielded = setup(false);
    expect(count(run(unshielded, 6, () => ({ moveX: 1 })), 'player-hit')).toBe(1);

    const shielded = setup(true);
    const events = run(shielded, 6, () => ({ moveX: 1 }));
    expect(count(events, 'player-hit')).toBe(0);
    expect(shielded.state.hits).toBe(0);
  });

  it('does not walk off a ledge on its own', () => {
    const ledgeY = FLOOR - 96;
    const world = createWorld(flat({
      blocks: [
        { x: MIDDLE - 2048, y: ledgeY, width: 416, height: 64 },
        { x: MIDDLE + 1024, y: ledgeY, width: 416, height: 64 },
      ],
      spawn: on(1200, ledgeY - 14),
      enemies: [{ kind: 'bruiser', position: on(-1856, ledgeY - 26) }],
    }));
    run(world, 1800);
    expect(world.bodies[0].position.y).toBeCloseTo(ledgeY - 26, 0);
  });
});

describe('the chain', () => {
  function chained(options: FlatOptions = {}): World {
    const world = still({ enemies: [{ kind: 'drone', position: on(200, 1000) }], ...options });
    launch(world, { x: 1200, y: 0 }, on(100, world.bodies[0].position.y));
    run(world, 6, () => ({ moveX: 1 }));
    expect(world.stats.chain).toBe(1);
    return world;
  }

  it('breaks after 0.4 s on the ground, not on a quick touch', () => {
    const touch = chained();
    launch(touch, { x: 0, y: 100 }, on(0, GROUND - 5));
    run(touch, 60, (tick) => ({ jump: tick === 15 }));
    expect(touch.stats.chain).toBe(1);
    const stay = chained();
    launch(stay, { x: 0, y: 100 }, on(0, GROUND - 5));
    const events = run(stay, 40);
    expect(find(events, 'chain-lost')?.chain).toBe(1);
    expect(stay.stats).toMatchObject({ chain: 0, bestChain: 1, kills: 1 });
  });

  it('hanging almost still pauses air time and costs the chain after 1.5 s', () => {
    const world = chained({ blocks: [{ x: MIDDLE - 4096, y: 704, width: 8192, height: 96 }] });
    launch(world, { x: 0, y: 0 }, on(0, 900));
    const events: HeistEvent[] = [];
    let hanging = 0;
    for (let tick = 0; tick < 200 && count(events, 'chain-lost') === 0; tick += 1) {
      const before = world.player.airTime;
      events.push(...world.step({ ...IDLE, hook: true, aim: UP }));
      if (world.player.hook.phase === 'attached') hanging += 1;
      // Settled by then. A Teeworlds hang never stops jittering, and that must not count as moving.
      if (hanging > 40) expect(world.player.airTime).toBe(before);
    }
    expect(count(events, 'chain-lost')).toBe(1);
    expect(hanging).toBeGreaterThanOrEqual(90);
    expect(hanging).toBeLessThan(130);
  });

  it('does not reload weapons when smashing a crate', () => {
    const world = still({ enemies: [{ kind: 'crate', position: on(200, 1000) }] });
    run(world, WEAPON_ORDER.length, (tick) => ({ fire: true, aim: UP, selectWeapon: WEAPON_ORDER[tick] }));
    launch(world, { x: 1500, y: 0 }, on(100, 1000));
    run(world, 6, () => ({ moveX: 1 }));
    expect(world.bodies).toHaveLength(0);
    expect(world.player.reload.vortex).toBeLessThan(0.3);
  });
});
