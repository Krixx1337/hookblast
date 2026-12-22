import { describe, expect, it } from 'vitest';
import {
  count, DOWN, find, FLOOR, flatRoom, gap, IDLE, launch, ofKind, RIGHT, run, settled, speed, UP, type RoomChanges,
} from './test-support';
import type { Body, RoomEvent, Vec2 } from './types';
import { WEAPONS } from './weapons';
import { World } from './world';

const GROUND = FLOOR - 14;

function still(room: RoomChanges): World {
  return new World(flatRoom({ playerSpawn: { x: 0, y: 1000 }, ...room }));
}

describe('slam', () => {
  it('a plain jump or running jump onto a drone never kills or hurts it', () => {
    for (const moveX of [0, 1]) {
      for (let offset = -40; offset <= 160; offset += 8) {
        const world = new World(flatRoom({ droneSpawns: [{ x: offset + moveX * 250, y: GROUND - 60 }] }));
        const events = run(world, 100, (tick) => ({ moveX, jump: tick === 20 }));
        expect(count(events, 'kill')).toBe(0);
        expect(world.bodies[0]?.health).toBe(50);
      }
    }
  });

  it('touching a drone while slamming always kills it', () => {
    for (const pace of [860, 1200, 2400]) {
      for (let side = -26; side <= 26; side += 4) {
        const world = still({ droneSpawns: [{ x: 300, y: 1000 }] });
        launch(world, { x: pace, y: 0 }, { x: 300 - pace / 10, y: world.bodies[0].position.y + side });
        const kill = find(run(world, 15, () => ({ moveX: 1 })), 'kill');
        expect(kill, `pace ${pace}, side ${side}`).toMatchObject({ kind: 'drone', source: 'slam', chain: 1 });
      }
    }
  });

  it('a kill keeps 92% of the speed and reloads every weapon', () => {
    const world = still({ droneSpawns: [{ x: 200, y: 1000 }] });
    run(world, 1, () => ({ fire: true, aim: UP }));
    expect(world.player.reload.grenade).toBeLessThan(1);
    launch(world, { x: 1500, y: 0 }, { x: 100, y: 1000 });
    let events: RoomEvent[] = [];
    while (count(events, 'kill') === 0 && world.tick < 20) events = world.step({ ...IDLE, moveX: 1 });
    expect(world.player.velocity.x).toBeCloseTo(1500 * 0.92, 0);
    expect(count(events, 'weapons-reloaded')).toBe(1);
    for (const { id } of WEAPONS) expect(world.player.reload[id], id).toBe(1);
  });

  it('a hit that does not kill bounces the player at 70% and follows the damage law', () => {
    const world = still({ bruiserSpawns: [{ x: 300, y: 1000 }] });
    const bruiser = world.bodies[0];
    launch(world, { x: 1100, y: 0 }, { x: 180, y: 1000 });
    const events = run(world, 6, () => ({ moveX: 1 }));
    const impact = find(events, 'impact');
    expect(impact?.speed).toBeGreaterThan(1090);
    expect(impact?.damage).toBeCloseTo(((impact?.speed ?? 0) - 600) / 5);
    expect(bruiser.health).toBeCloseTo(150 - (impact?.damage ?? 0));
    expect(world.player.velocity.x).toBeLessThan(-600);
    expect(count(events, 'kill')).toBe(0);
  });

  it('a fast enough slam kills a bruiser', () => {
    const world = still({ bruiserSpawns: [{ x: 300, y: 1000 }] });
    launch(world, { x: 1450, y: 0 }, { x: 180, y: 1000 });
    expect(find(run(world, 6, () => ({ moveX: 1 })), 'kill')).toMatchObject({ kind: 'bruiser', source: 'slam' });
  });

  it('slamming is reported from 850 up', () => {
    const world = still({});
    launch(world, { x: 840, y: 0 });
    run(world, 1, () => ({ moveX: 1 }));
    expect(world.player.slamming).toBe(false);
    launch(world, { x: 851, y: 0 });
    run(world, 1, () => ({ moveX: 1 }));
    expect(world.player.slamming).toBe(true);
  });
});

/** Player in mid-air; hooks the body to the right, then throws it along `aim`. */
function catchAndThrow(room: RoomChanges, aim: Vec2, ticks = 60): { world: World; events: RoomEvent[]; id: number } {
  const world = settled(flatRoom(room));
  const events: RoomEvent[] = [];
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
    const spawn = [{ x: 250, y: GROUND }];
    const target = { x: -300, y: GROUND - 20 };
    const { world, events, id } = catchAndThrow({
      droneSpawns: kind === 'drone' ? [spawn[0], target] : [target],
      crateSpawns: kind === 'crate' ? spawn : [],
    }, { x: -1, y: -0.05 });
    expect(find(events, 'catch')?.bodyId).toBe(id);
    expect(find(events, 'throw')?.bodyId).toBe(id);
    const kills = events.filter((event) => event.type === 'kill');
    expect(kills.some((kill) => kill.type === 'kill' && kill.kind === 'drone' && kill.bodyId !== id && kill.source === 'throw')).toBe(true);
    expect(world.stats.kills).toBeGreaterThan(0);
  });

  it('throws at player velocity plus 900 along the aim, with a slight recoil', () => {
    const world = settled(flatRoom({ crateSpawns: [{ x: 200, y: GROUND }] }));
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
    const world = settled(flatRoom({ crateSpawns: [{ x: 200, y: GROUND }] }));
    run(world, 40, () => ({ hook: true }));
    launch(world, { x: 1000, y: -500 });
    run(world, 1, () => ({ aim: { x: -1, y: 0 } }));
    expect(world.bodies[0].velocity.x).toBeCloseTo(-900);
  });

  it('catches a crate even while flying away from it at 1400', () => {
    const world = still({ crateSpawns: [{ x: 200, y: 1000 }] });
    launch(world, { x: -1400, y: 0 });
    const events = run(world, 60, () => ({ hook: true, moveX: -1 }));
    expect(count(events, 'catch')).toBe(1);
  });

  it('pulls the player to a bruiser more than the bruiser to the player', () => {
    const world = settled(flatRoom({ bruiserSpawns: [{ x: 400, y: FLOOR - 26 }] }));
    const start = world.bodies[0].position.x;
    run(world, 22, () => ({ hook: true }));
    expect(world.player.position.x).toBeGreaterThan((start - world.bodies[0].position.x) * 2);
    expect(world.bodies[0].held).toBe(false);
  });

  it('controller aim assist bends a launch to a visible body only', () => {
    const angle = 9 * Math.PI / 180;
    const aim = { x: Math.cos(angle), y: -Math.sin(angle) };
    const attach = (aimAssist: boolean, wall: boolean): number | undefined => {
      const world = still({
        droneSpawns: [{ x: 350, y: 1000 }],
        ...(wall ? { solids: [{ x: 200, y: 990, width: 20, height: 60 }] } : {}),
      });
      return find(run(world, 10, () => ({ hook: true, aimAssist, aim })), 'hook-attach')?.bodyId;
    };
    expect(attach(false, false)).toBeUndefined();
    expect(attach(true, false)).toBeDefined();
    expect(attach(true, true)).toBeUndefined();
  });

  it('takes up the slack smoothly when it hooks a body at full range', () => {
    const world = still({ bruiserSpawns: [{ x: 416, y: 1000 }] });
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
    const wall = { x: 20, y: FLOOR - 600, width: 40, height: 600 };
    const world = settled(flatRoom({ crateSpawns: [{ x: -200, y: GROUND }], blocks: [wall] }));
    run(world, 40, () => ({ hook: true, aim: { x: -1, y: 0 } }));
    run(world, 5, () => ({ hook: true, aim: RIGHT, moveX: 1 }));
    expect(world.bodies[0].held).toBe(true);
    expect(world.bodies[0].position.x).toBeLessThanOrEqual(6);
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
    const world = still({ droneSpawns: [{ x: 300, y: 1000 }] });
    const drone = world.bodies[0];
    blastDrone(world);
    expect(drone.health).toBeCloseTo(20);
    expect(speed(drone)).toBeGreaterThan(1700);
    expect(drone.owned).toBeGreaterThan(0);
  });

  it('a launched drone dies on the wall and the kill counts', () => {
    const world = still({
      droneSpawns: [{ x: 300, y: 1000 }], blocks: [{ x: 700, y: 0, width: 64, height: 2000 }],
    });
    const events = run(world, 60, (tick) => ({ fire: tick === 0, aim: { x: 1, y: -0.2 } }));
    expect(find(events, 'kill')).toMatchObject({ kind: 'drone', source: 'terrain', chain: 1 });
  });

  it('breaking a crate reports a kill but never feeds the chain', () => {
    const { world, events } = catchAndThrow({
      crateSpawns: [{ x: 250, y: GROUND }], blocks: [{ x: -400, y: 2000, width: 64, height: 1000 }],
    }, { x: -1, y: -0.2 });
    expect(find(events, 'kill')).toMatchObject({ kind: 'crate', source: 'terrain', chain: 0 });
    expect(world.stats.kills).toBe(0);
  });

  it('stops counting as the player\'s after 1.5 s', () => {
    const world = still({ droneSpawns: [{ x: 300, y: 1000 }] });
    const drone = world.bodies[0];
    blastDrone(world);
    expect(drone.owned).toBeGreaterThan(1.45);
    run(world, 88);
    expect(drone.owned).toBeGreaterThan(0);
    run(world, 3);
    expect(drone.owned).toBe(0);
  });

  it('respawns a lost body after about 2 s, away from the player', () => {
    const world = still({ droneSpawns: [{ x: 200, y: 1000 }, { x: 3000, y: 1000 }] });
    const near = ofKind(world, 'drone').find((drone) => drone.position.x < 1000) as Body;
    launch(world, { x: 1000, y: 0 }, { x: 100, y: near.position.y });
    // Free the far spawn too, so both are candidates.
    const far = ofKind(world, 'drone').find((drone) => drone !== near) as Body;
    far.position = { x: 9000, y: 1000 };
    run(world, 10, () => ({ moveX: 1 }));
    expect(world.bodies).toHaveLength(1);
    let waited = 0;
    let events: RoomEvent[] = [];
    while (count(events, 'body-spawn') === 0 && waited < 200) {
      launch(world, { x: 0, y: 0 }, { x: 100, y: 1000 });
      events = world.step(IDLE);
      waited += 1;
    }
    expect(waited).toBeGreaterThan(100);
    expect(waited).toBeLessThan(125);
    expect(find(events, 'body-spawn')?.position.x).toBe(3000);
  });
});

describe('bruiser', () => {
  const pen = (): World => new World(flatRoom({
    bruiserSpawns: [{ x: 350, y: FLOOR - 26 }],
    blocks: [{ x: -300, y: FLOOR - 500, width: 64, height: 500 }],
  }));
  /** One small input, then waits until spawn protection has just run out. */
  const awake = (world: World): RoomEvent[] => run(world, 90, (tick) => ({ hook: tick === 0, aim: UP }));

  it('ignores a new player until 1.5 s after their first input', () => {
    const world = pen();
    expect(count(run(world, 600), 'windup')).toBe(0);
    world.bodies[0].position.x = 350;
    expect(count(awake(world), 'windup')).toBe(0);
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
    awake(world);
    const phases = new Set<string>();
    run(world, 200, (_, current) => {
      phases.add(current.bodies[0].phase);
      // Out of the charge's way, but still noticed before that.
      if (current.bodies[0].phase === 'charge') launch(current, { x: 0, y: 0 }, { x: 0, y: FLOOR - 400 });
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
    awake(world);
    world.stats.chain = 3;
    charge(world);
    const events = run(world, 3);
    expect(count(events, 'player-hit')).toBe(1);
    expect(find(events, 'chain-lost')?.chain).toBe(3);
    expect(world.stats.chain).toBe(0);
  });

  it('after a hit, no bruiser can hit again for 2.5 s', () => {
    const world = new World(flatRoom({
      bruiserSpawns: [{ x: 350, y: FLOOR - 26 }, { x: 5000, y: FLOOR - 26 }],
    }));
    awake(world);
    charge(world);
    let hit = -1;
    let again = -1;
    for (let tick = 0; tick < 400 && again < 0; tick += 1) {
      const events = world.step(IDLE);
      if (find(events, 'player-hit')) {
        if (hit < 0) hit = tick;
        else again = tick;
      }
      if (hit >= 0) charge(world, world.bodies[tick % 2]);
    }
    expect(hit).toBeGreaterThanOrEqual(0);
    expect(again - hit).toBeGreaterThanOrEqual(149);
    expect(again - hit).toBeLessThan(156);
  });

  it.each(['windup', 'charge'] as const)('a slam that hurts but does not kill stuns it out of a %s', (phase) => {
    const world = still({ bruiserSpawns: [{ x: 300, y: 1000 }] });
    const [bruiser] = world.bodies;
    launch(world, { x: 1000, y: 0 }, { x: 180, y: 1000 });
    bruiser.phase = phase;
    const events = run(world, 6, () => ({ moveX: 1 }));
    expect(count(events, 'player-hit')).toBe(0);
    expect(bruiser.health).toBeLessThan(150);
    expect(bruiser.health).toBeGreaterThan(0);
    expect(bruiser.phase).toBe('stunned');
  });

  it.each([1, 2, 3, 4, 5, 6])('never hits an idle player in 120 s (seed %i)', (seed) => {
    const world = new World(undefined, seed);
    const events = run(world, 7200);
    expect(count(events, 'player-hit')).toBe(0);
    expect(count(events, 'windup')).toBe(0);
  });

  it.each([1, 2, 3, 4, 5, 6])('leaves a player who starts late alone near the spawn (seed %i)', (seed) => {
    const world = new World(undefined, seed);
    run(world, 3600);
    const events = run(world, 1800, (tick) => ({ fire: tick === 0 }));
    expect(count(events, 'player-hit')).toBe(0);
  });

  it('does not walk off a ledge on its own', () => {
    const world = new World(flatRoom({
      solids: [{ x: 0, y: FLOOR, width: 400, height: 64 }, { x: 5000, y: FLOOR, width: 400, height: 64 }],
      playerSpawn: { x: 5200, y: GROUND }, bruiserSpawns: [{ x: 200, y: FLOOR - 26 }],
    }));
    run(world, 1800);
    expect(world.bodies[0].position.y).toBeCloseTo(FLOOR - 26, 0);
  });
});

describe('falling and the chain', () => {
  function chained(room: RoomChanges = {}): World {
    const world = still({ droneSpawns: [{ x: 200, y: 1000 }], ...room });
    launch(world, { x: 1200, y: 0 }, { x: 100, y: world.bodies[0].position.y });
    run(world, 6, () => ({ moveX: 1 }));
    expect(world.stats.chain).toBe(1);
    return world;
  }

  it('breaks after 0.4 s on the ground, not on a quick touch', () => {
    const touch = chained();
    launch(touch, { x: 0, y: 100 }, { x: 0, y: GROUND - 5 });
    run(touch, 60, (tick) => ({ jump: tick === 15 }));
    expect(touch.stats.chain).toBe(1);
    const stay = chained();
    launch(stay, { x: 0, y: 100 }, { x: 0, y: GROUND - 5 });
    const events = run(stay, 40);
    expect(find(events, 'chain-lost')?.chain).toBe(1);
    expect(stay.stats).toMatchObject({ chain: 0, bestChain: 1, kills: 1 });
  });

  it('hanging almost still pauses air time and costs the chain after 1.5 s', () => {
    const world = chained({ blocks: [{ x: -5000, y: 700, width: 10000, height: 100 }] });
    launch(world, { x: 0, y: 0 }, { x: 0, y: 900 });
    const events: RoomEvent[] = [];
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

  it('a held body goes with a falling player and is replaced', () => {
    const world = settled(flatRoom({ crateSpawns: [{ x: 200, y: GROUND }] }));
    run(world, 40, () => ({ hook: true }));
    const [crate] = world.bodies;
    expect(crate.held).toBe(true);
    launch(world, { x: 0, y: 0 }, { x: 150000, y: 4990 });
    // Held above the player, so the body itself is still inside the room when the player falls out.
    const events: RoomEvent[] = [];
    while (count(events, 'fell') === 0) events.push(...world.step({ ...IDLE, hook: true, aim: UP }));
    expect(count(events, 'kill')).toBe(0);
    expect(world.bodies).toHaveLength(0);
    expect(world.player.hook).toMatchObject({ phase: 'idle' });
    expect(world.player.hook.bodyId).toBeUndefined();
    const later = run(world, 130, () => ({ hook: true }));
    expect(count(later, 'body-spawn')).toBe(1);
    expect(world.bodies[0].held).toBe(false);
  });

  it('a fall breaks the chain and respawns in 0.4 s', () => {
    const world = chained();
    launch(world, { x: 0, y: 0 }, { x: 150000, y: 4990 });
    const events: RoomEvent[] = [];
    let dead = 0;
    for (let tick = 0; tick < 60; tick += 1) {
      events.push(...world.step({ ...IDLE, aim: DOWN }));
      if (!world.player.alive) dead += 1;
    }
    expect(count(events, 'fell')).toBe(1);
    expect(count(events, 'chain-lost')).toBe(1);
    expect(count(events, 'respawn')).toBe(1);
    expect(dead).toBe(24);
    expect(world.player.alive).toBe(true);
    expect(gap(world.player.position, world.room.playerSpawn)).toBeLessThan(700);
    expect(speed(world.player)).toBeLessThan(1000);
  });
});
