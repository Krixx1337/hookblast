import { describe, expect, it } from 'vitest';
import {
  count, DOWN, find, FLOOR, flatRoom, gap, IDLE, launch, ofKind, RIGHT, run, settled, speed, UP,
} from './test-support';
import type { Body, RoomDefinition, RoomEvent, Vec2 } from './types';
import { World } from './world';

const GROUND = FLOOR - 14;

function still(room: Partial<RoomDefinition>): World {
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

  it('a kill keeps 92% of the speed and gives a charge back', () => {
    const world = still({ droneSpawns: [{ x: 200, y: 1000 }] });
    run(world, 1, () => ({ fire: true, aim: UP }));
    expect(world.player.charges).toBe(1);
    launch(world, { x: 1500, y: 0 }, { x: 100, y: 1000 });
    let events: RoomEvent[] = [];
    while (count(events, 'kill') === 0 && world.tick < 20) events = world.step({ ...IDLE, moveX: 1 });
    expect(world.player.velocity.x).toBeCloseTo(1500 * 0.92, 0);
    expect(world.player.charges).toBe(2);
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
function catchAndThrow(room: Partial<RoomDefinition>, aim: Vec2, ticks = 60): { world: World; events: RoomEvent[]; id: number } {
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
        droneSpawns: [{ x: 480, y: 1000 }],
        ...(wall ? { solids: [{ x: 200, y: 990, width: 20, height: 60 }] } : {}),
      });
      return find(run(world, 10, () => ({ hook: true, aimAssist, aim })), 'hook-attach')?.bodyId;
    };
    expect(attach(false, false)).toBeUndefined();
    expect(attach(true, false)).toBeDefined();
    expect(attach(true, true)).toBeUndefined();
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
    if (find(world.step({ ...IDLE, fire: tick === 0, aim: { x: 1, y: -0.15 } }), 'explosion')) return;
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
    const events = run(world, 60, (tick) => ({ fire: tick === 0, aim: { x: 1, y: -0.15 } }));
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
    run(world, 2);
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
  const pen = (extra: Partial<RoomDefinition> = {}): World => settled(flatRoom({
    bruiserSpawns: [{ x: 350, y: FLOOR - 26 }],
    blocks: [{ x: -300, y: FLOOR - 500, width: 64, height: 500 }],
    ...extra,
  }));

  it('winds up for 0.7 s, then charges and knocks the player away', () => {
    const world = pen();
    let windup = -1;
    let hit = -1;
    let charge = -1;
    for (let tick = 0; tick < 150 && hit < 0; tick += 1) {
      const events = world.step(IDLE);
      if (windup < 0 && world.bodies[0].phase === 'windup') windup = tick;
      if (charge < 0 && world.bodies[0].phase === 'charge') charge = tick;
      if (find(events, 'player-hit')) hit = tick;
    }
    expect(charge - windup).toBe(windup === 0 ? charge : 42);
    expect(hit).toBeGreaterThan(charge);
    expect(world.player.velocity.x).toBeLessThan(-690);
    expect(world.player.velocity.y).toBeLessThan(-400);
    expect(world.player.slamming).toBe(false);
  });

  it('is stunned after hitting a wall', () => {
    const world = pen();
    const phases = new Set<string>();
    run(world, 200, (tick, current) => {
      phases.add(current.bodies[0].phase);
      return { jump: tick === 50 };
    });
    expect(phases.has('charge')).toBe(true);
    expect(phases.has('stunned')).toBe(true);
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
  function chained(room: Partial<RoomDefinition> = {}): World {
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
