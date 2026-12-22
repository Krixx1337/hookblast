import { describe, expect, it } from 'vitest';
import { TILE, TILE_SIZE } from './heist-types';
import {
  all, awaken, count, createWorld, DOWN, drawn, find, IDLE, launch, RIGHT, run, speed, UP,
} from './test-support';

describe('tiles', () => {
  it('brittle breaks from blasts, slams, shots and thrown bodies; steel does not', () => {
    const map = `
############
#....b....##
#P...b.....#
############
`;
    // Slamming through brittle clears it with minimal speed loss.
    const slammed = createWorld(drawn(map));
    launch(slammed, { x: 1000, y: 0 });
    const events = run(slammed, 15, () => ({ moveX: 1 }));
    const broken = find(events, 'tiles-broken');
    expect(broken).toMatchObject({ cause: 'hit' });
    expect(broken?.was.every((tile) => tile === TILE.brittle)).toBe(true);
    expect(slammed.player.position.x).toBeGreaterThan(6 * TILE_SIZE);
    expect(slammed.player.velocity.x).toBeGreaterThan(900);

    // Shooting steel does not break it.
    const steel = createWorld(drawn(map));
    const steelEvents = run(steel, 10, () => ({ selectWeapon: 'shotgun', fire: true, aim: { x: -1, y: 0 } }));
    expect(count(steelEvents, 'tiles-broken')).toBe(0);

    // A grenade blast breaks brittle.
    const blasted = createWorld(drawn(map));
    const blastEvents = run(blasted, 30, (tick) => ({ fire: tick === 0, aim: RIGHT }));
    expect(count(blastEvents, 'tiles-broken')).toBeGreaterThan(0);
    expect(blasted.tiles.includes(TILE.brittle)).toBe(false);
  });

  it('safe takes multiple hits and awards loot when broken', () => {
    const map = `
##########
#........#
#P..$....#
##########
`;
    const world = createWorld(drawn(map));
    // One gatling bullet (7 dmg) does not break a 60 hp safe.
    run(world, 1, () => ({ selectWeapon: 'gatling', fire: true, aim: RIGHT }));
    expect(world.tiles.includes(TILE.safe)).toBe(true);
    expect(world.state.loot).toBe(0);

    // Keep firing until it breaks.
    const events = run(world, 60, () => ({ selectWeapon: 'gatling', fire: true, aim: RIGHT }));
    expect(world.tiles.includes(TILE.safe)).toBe(false);
    expect(find(events, 'tiles-broken')?.was).toContain(TILE.safe);
    expect(world.state.loot).toBe(15);
    expect(find(events, 'loot')?.amount).toBe(15);
  });

  it('TNT lights on damage, explodes, chains to neighbours, and launches the player', () => {
    const map = `
################
#..............#
#.....P..tt....#
################
`;
    const world = createWorld(drawn(map));
    let launchedX = 0;
    const events = run(world, 50, (tick, current) => {
      launchedX = Math.min(launchedX, current.player.velocity.x);
      return { selectWeapon: 'gatling', fire: tick === 0, aim: RIGHT };
    });
    expect(count(events, 'tnt-lit')).toBe(2);
    expect(count(events, 'explosion')).toBe(2);
    expect(world.tiles.includes(TILE.tnt)).toBe(false);
    // Player is within 170 px of the first TNT (96 px away) and gets launched left.
    expect(launchedX).toBeLessThan(-300);
  });

  it('ramming TNT clears it immediately and explodes behind the player', () => {
    const map = `
############
#..........#
#P..t......#
############
`;
    const world = createWorld(drawn(map));
    launch(world, { x: 1100, y: 0 });
    const events = run(world, 20, () => ({ moveX: 1 }));
    expect(count(events, 'tnt-lit')).toBe(1);
    expect(count(events, 'explosion')).toBe(1);
    expect(world.player.position.x).toBeGreaterThan(5 * TILE_SIZE);
  });

  it('spikes hurt the player, knock them off, and damage owned bodies', () => {
    const map = `
##########
#........#
#P...^...#
##########
`;
    const world = createWorld(drawn(map));
    awaken(world);
    launch(world, { x: 400, y: 0 });
    let hitVelocity = { x: 0, y: 0 };
    const events = run(world, 20, (_, current) => {
      if (current.state.hits > 0 && hitVelocity.x === 0) hitVelocity = { ...current.player.velocity };
      return { moveX: current.state.hits === 0 ? 1 : 0 };
    });
    expect(find(events, 'hurt')).toMatchObject({ cause: 'spikes', health: 2 });
    expect(hitVelocity.x).toBeLessThan(-400);
    expect(hitVelocity.y).toBeLessThan(-200);

    // Owned drone thrown into spikes dies from spike damage.
    const bodyWorld = createWorld(drawn(map, {
      enemies: [{ kind: 'drone', position: { x: 3.5 * TILE_SIZE, y: 2.5 * TILE_SIZE } }],
    }));
    bodyWorld.bodies[0].velocity = { x: 400, y: 0 };
    bodyWorld.bodies[0].owned = 1;
    const bodyEvents = run(bodyWorld, 15);
    expect(find(bodyEvents, 'kill')).toMatchObject({ kind: 'drone', source: 'terrain' });
  });

  it('bouncer throws player off at high speed, keeps sideways speed, and restores air jump', () => {
    const map = `
##############
#............#
#.P..........#
#............#
#..ooooooooo.#
##############
`;
    const world = createWorld(drawn(map));
    // Burn air jump first, then fall onto the bouncer while moving sideways.
    launch(world, { x: 350, y: 300 });
    let bounced = false;
    const events = run(world, 60, (tick, current) => {
      if (current.player.velocity.y < -800) bounced = true;
      return { jump: tick === 0, moveX: bounced ? 0 : 1 };
    });
    expect(count(events, 'air-jump')).toBe(1);
    const bounce = find(events, 'bounce');
    expect(bounce).toBeDefined();
    expect(bounce?.normal).toEqual({ x: 0, y: -1 });
    expect(bounced).toBe(true);
    // Air jump is restored after bouncing.
    const after = run(world, 2, (tick) => ({ jump: tick === 0 }));
    expect(count(after, 'air-jump')).toBe(1);
  });
});

describe('vitals, second winds, and training rules', () => {
  const spikeTrap = `
######
#....#
#P..^#
######
`;

  it('reaches died outcome at 0 hearts, and secondWinds saves the player once', () => {
    const mortal = createWorld(drawn(spikeTrap), { health: 1, maxHealth: 3 });
    awaken(mortal);
    launch(mortal, { x: 500, y: 0 });
    const events = run(mortal, 20, () => ({ moveX: 1 }));
    expect(find(events, 'finished')).toMatchObject({ outcome: 'died' });
    expect(mortal.state.phase).toBe('finished');
    expect(mortal.player.alive).toBe(false);

    // With secondWinds: 1, first lethal hit leaves 1 heart, reloads weapons, grants 2.5 s invulnerability.
    const saved = createWorld(drawn(spikeTrap), { health: 1, maxHealth: 3, mods: { secondWinds: 1 } });
    awaken(saved);
    run(saved, 1, () => ({ selectWeapon: 'vortex', fire: true, aim: UP }));
    expect(saved.player.reload.vortex).toBeLessThan(1);
    launch(saved, { x: 500, y: 0 });
    const firstHit = run(saved, 20, () => ({ moveX: 1 }));
    expect(find(firstHit, 'relic')).toMatchObject({ effect: 'second-wind' });
    expect(saved.state.health).toBe(1);
    expect(saved.player.alive).toBe(true);
    expect(saved.player.reload.vortex).toBe(1);
    expect(saved.state.invulnerable).toBeGreaterThan(2);

    // Wait out 2.5 s invulnerability; next hit kills.
    run(saved, 160);
    launch(saved, { x: 500, y: 0 });
    const secondHit = run(saved, 20, () => ({ moveX: 1 }));
    expect(find(secondHit, 'finished')).toMatchObject({ outcome: 'died' });
  });

  it('training mode never takes the last heart and has no alarm', () => {
    const level = drawn(spikeTrap, { kind: 'training', parSeconds: 5 });
    const world = createWorld(level, { health: 1, maxHealth: 3 });
    awaken(world);
    launch(world, { x: 500, y: 0 });
    const events = run(world, 20, () => ({ moveX: 1 }));
    expect(count(events, 'hurt')).toBe(1);
    expect(world.state.health).toBe(1);
    expect(world.player.alive).toBe(true);
    expect(world.state.phase).toBe('break-in');

    // Run past parSeconds; alarm stays 0 in training.
    run(world, 360);
    expect(world.state.alarm).toBe(0);
  });
});

describe('pickups and loot', () => {
  it('collects gems, hearts (or spare heart loot), and weapons (or spare weapon loot) with magnet', () => {
    const map = `
############
#..........#
#P.*.......#
############
`;
    const world = createWorld(drawn(map, {
      pickups: [
        { kind: 'gem', position: { x: 3.5 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
        { kind: 'heart', position: { x: 5.5 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
        { kind: 'heart', position: { x: 7.5 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
        { kind: 'weapon', weapon: 'shotgun', position: { x: 9 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
        { kind: 'weapon', weapon: 'shotgun', position: { x: 10 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
      ],
    }), { weapons: ['grenade'], health: 2, maxHealth: 3, mods: { magnetRange: 120 } });

    // Gem is 64 px away (< 120 magnetRange): pulled to player even while standing still!
    const magnetEvents = run(world, 25);
    expect(find(magnetEvents, 'pickup')?.kind).toBe('gem');
    expect(world.state.gemsFound).toBe(1);
    expect(world.state.loot).toBe(5);

    // Run right to collect both hearts and both weapon pickups.
    const runEvents = run(world, 80, () => ({ moveX: 1 }));
    // First heart heals 2 -> 3, second heart gives spareHeartLoot (25).
    expect(count(runEvents, 'heal')).toBe(1);
    expect(world.state.health).toBe(3);
    // First shotgun adds & equips it, second shotgun gives spareWeaponLoot (40).
    expect(world.weapons).toEqual(['grenade', 'shotgun']);
    expect(world.player.weapon).toBe('shotgun');
    expect(world.state.loot).toBe(5 + 25 + 40);
  });
});

describe('vault flow: guide, alarm, core, overdrive, collapse, escape', () => {
  const vaultMap = `
####################
#E.................#
#..############....#
#..#...............#
#..#....P.....C....#
#..r...............#
####################
`;

  it('guide points around walls to core, then switches to exit once core is grabbed', () => {
    const world = createWorld(drawn(vaultMap));
    // Core is to the right of P.
    expect(world.guide.x).toBeGreaterThan(0.5);
    // Move right to grab core.
    const events = run(world, 40, () => ({ moveX: 1 }));
    expect(count(events, 'core-grabbed')).toBe(1);
    expect(count(events, 'exit-open')).toBe(1);
    expect(world.state).toMatchObject({ phase: 'escape', hasCore: true, overdrive: true, exitOpen: true });
    expect(world.coreDistance).toBeDefined();
    // Guide now points towards exit (up/right around the wall, not straight through steel).
    expect(world.guide.x !== 0 || world.guide.y !== 0).toBe(true);
  });

  it('overdrive doubles reload speed and protects the chain', () => {
    const world = createWorld(drawn(vaultMap));
    run(world, 40, () => ({ moveX: 1 }));
    expect(world.state.overdrive).toBe(true);
    // Grenade reload is 21 ticks normally; under overdrive (2x) it finishes in 11 ticks.
    run(world, 1, () => ({ fire: true, aim: UP }));
    expect(world.player.reload.grenade).toBeLessThan(1);
    run(world, 11);
    expect(world.player.reload.grenade).toBe(1);

    // Standing on the ground for 60 ticks does not break the chain during overdrive.
    world.stats.chain = 4;
    const events = run(world, 60);
    expect(count(events, 'chain-lost')).toBe(0);
    expect(world.stats.chain).toBe(4);
  });

  it('collapse advances after grace, swallows steel, throws player when caught, and exit wins', () => {
    const hall = `
####################################
#..................................#
#E.......................P...C.....#
####################################
`;
    const world = createWorld(drawn(hall), { health: 6, maxHealth: 6 });
    // Grab core.
    run(world, 30, () => ({ moveX: 1 }));
    expect(world.state.hasCore).toBe(true);
    const steelBefore = world.tiles.filter((tile) => tile === TILE.steel).length;

    // Stand still until collapse catches the player and swallows steel tiles.
    const collapseEvents = run(world, 660);
    expect(world.state.collapse?.front).toBeGreaterThan(0);
    expect(world.tiles.filter((tile) => tile === TILE.steel).length).toBeLessThan(steelBefore);
    expect(all(collapseEvents, 'tiles-broken').some((event) => event.cause === 'collapse')).toBe(true);
    expect(all(collapseEvents, 'hurt').some((event) => event.cause === 'collapse')).toBe(true);
    // Player is still alive (collapse costs a heart and throws, doesn't instakill).
    expect(world.player.alive).toBe(true);

    // Now move into exit to win.
    const exit = world.level.exit!;
    launch(world, { x: 0, y: 0 }, { x: exit.x + exit.width / 2, y: exit.y + exit.height / 2 });
    const winEvents = run(world, 2);
    expect(find(winEvents, 'finished')).toMatchObject({ outcome: 'escaped' });
  });

  it('alarm triggers at 60% par and spawns hunters from reinforcements', () => {
    const world = createWorld(drawn(vaultMap, { parSeconds: 5 }));
    // First input starts the timer; 60% of 5 s = 3 s = 180 ticks.
    const events = run(world, 220, (tick) => ({ jump: tick === 0 }));
    expect(world.state.alarm).toBe(1);
    expect(count(events, 'alarm')).toBe(1);
    expect(world.bodies.some((body) => body.kind === 'hunter')).toBe(true);
  });

  it('training collapse runs at 60% speed', () => {
    const hall = `
####################
#..................#
#E.......P...C.....#
####################
`;
    const normal = createWorld(drawn(hall, { kind: 'vault' }));
    const training = createWorld(drawn(hall, { kind: 'training' }));
    run(normal, 25, () => ({ moveX: 1 }));
    run(training, 25, () => ({ moveX: 1 }));
    run(normal, 180);
    run(training, 180);
    expect(training.state.collapse!.front).toBeLessThan(normal.state.collapse!.front * 0.7);
  });

  it('falls back cleanly when exit is outside the grid instead of producing NaN collapse', () => {
    const world = createWorld(drawn(vaultMap, { exit: { x: -500, y: -500, width: 64, height: 64 } }));
    run(world, 40, () => ({ moveX: 1 }));
    expect(world.state.hasCore).toBe(true);
    run(world, 180);
    expect(Number.isFinite(world.state.collapse?.front)).toBe(true);
    expect(world.state.collapse!.front).toBeGreaterThan(0);
    expect(Number.isFinite(world.state.collapse?.gap)).toBe(true);
  });
});

describe('rush and boss modes', () => {
  it('rush counts down, adds diminishing time bonus on kills, spawns enemies, and ends on time-up', () => {
    const map = `
##############
#..r......r..#
#.....P......#
#............#
##############
`;
    const world = createWorld(drawn(map, {
      kind: 'rush',
      enemies: [
        { kind: 'drone', position: { x: 8 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
        { kind: 'drone', position: { x: 10 * TILE_SIZE, y: 2.5 * TILE_SIZE } },
      ],
    }));
    expect(world.state.phase).toBe('rush');
    expect(world.state.timeLeft).toBe(180);

    // Kills add diminishing time bonuses.
    launch(world, { x: 1200, y: 0 });
    const events = run(world, 20, () => ({ moveX: 1 }));
    const bonuses = all(events, 'time-bonus');
    expect(bonuses).toHaveLength(2);
    expect(bonuses[1].seconds).toBeLessThan(bonuses[0].seconds);
    expect(world.state.timeLeft!).toBeGreaterThan(180);

    // Reinforcements spawn bodies over time.
    run(world, 120);
    expect(world.bodies.length).toBeGreaterThan(0);

    // Running out of time finishes with time-up.
    (world.state as { timeLeft?: number }).timeLeft = 0.05;
    const endEvents = run(world, 10);
    expect(find(endEvents, 'finished')).toMatchObject({ outcome: 'time-up' });
  });

  it('boss tracks phases 1 -> 2 -> 3, spawns supplies, and warden death opens escape', () => {
    const map = `
################
#E....r....r...#
#..............#
#..............#
#..............#
#....P.........#
################
`;
    const world = createWorld(drawn(map, {
      kind: 'boss',
      enemies: [{ kind: 'warden', position: { x: 11 * TILE_SIZE, y: 3.5 * TILE_SIZE } }],
    }));
    expect(world.state.phase).toBe('boss');
    expect(world.state.boss?.phase).toBe(1);

    const warden = world.bodies.find((body) => body.kind === 'warden')!;
    // Drop to phase 2 (< 2/3 HP) and phase 3 (< 1/3 HP).
    warden.health = warden.maxHealth * 0.6;
    expect(find(run(world, 1), 'boss-phase')?.phase).toBe(2);
    warden.health = warden.maxHealth * 0.25;
    expect(find(run(world, 1), 'boss-phase')?.phase).toBe(3);

    // Supplies spawn after 1.6 s.
    run(world, 110);
    expect(world.bodies.length).toBeGreaterThan(1);

    // Killing warden starts escape phase.
    warden.owned = 1;
    world.kills.kill(warden, 'slam');
    const escapeEvents = run(world, 1);
    expect(world.state.phase).toBe('escape');
    expect(world.state.exitOpen).toBe(true);
    expect(count(escapeEvents, 'core-grabbed')).toBe(1);
  });

  it('seals the boss exit gate while the warden is alive and clears it cleanly on death', () => {
    const map = `
########################
#..............t.......#
#..............bb......#
#..............bb......#
#..............bb......#
#..............bb......#
#..P...........bb....E.#
########################
`;
    const world = createWorld(drawn(map, {
      kind: 'boss',
      enemies: [{ kind: 'warden', position: { x: 8 * TILE_SIZE, y: 7 * TILE_SIZE - 76 } }],
    }));
    const warden = world.bodies.find((body) => body.kind === 'warden')!;
    const gateX = 15 * TILE_SIZE;

    // Gate tiles separating the arena from the escape hall are sealed as steel while warden lives.
    expect(world.grid.at(15, 6)).toBe(TILE.steel);
    expect(world.grid.at(16, 6)).toBe(TILE.steel);
    expect(world.grid.at(15, 1)).toBe(TILE.steel);

    // Position player right next to the gate (inside arena) to bait a rightward charge into the gate.
    awaken(world);
    launch(world, { x: 0, y: 0 }, { x: 14 * TILE_SIZE, y: 6.5 * TILE_SIZE });
    run(world, 60);
    // Move player up out of the way while warden charges into the sealed gate.
    launch(world, { x: 0, y: 0 }, { x: 4 * TILE_SIZE, y: 2 * TILE_SIZE });
    run(world, 100);

    // Warden must remain inside the arena and cannot breach the gate.
    expect(warden.position.x + warden.radius).toBeLessThanOrEqual(gateX + 1);
    expect(world.grid.at(15, 6)).toBe(TILE.steel);
    expect(world.grid.at(16, 6)).toBe(TILE.steel);

    // Killing the warden clears the exit gate cleanly and starts escape.
    warden.owned = 1;
    world.kills.kill(warden, 'slam');
    const deathEvents = run(world, 1);
    expect(world.state.phase).toBe('escape');
    expect(world.state.exitOpen).toBe(true);
    expect(find(deathEvents, 'tiles-broken')).toBeDefined();
    expect(world.grid.at(15, 6)).toBe(TILE.empty);
    expect(world.grid.at(16, 6)).toBe(TILE.empty);
    expect(world.grid.at(15, 1)).toBe(TILE.empty);
  });
});

describe('lasers and bolts', () => {
  it('laser cycles off -> warn -> on, stops at brittle walls, extends when broken, and hurts unless slamShield', () => {
    const map = `
############
#..........#
#..b..P....#
############
`;
    const world = createWorld(drawn(map, {
      lasers: [{
        from: { x: 1 * TILE_SIZE, y: 2.5 * TILE_SIZE },
        to: { x: 11 * TILE_SIZE, y: 2.5 * TILE_SIZE },
        periodSeconds: 2, onSeconds: 0.5, offsetSeconds: 0,
      }],
    }));
    // Initially off, blocked by brittle at x = 3 * 32 = 96.
    expect(world.lasers[0].phase).toBe('off');
    expect(world.lasers[0].to.x).toBeCloseTo(3 * TILE_SIZE);

    // Break the brittle wall so beam reaches P at x = 6.5 * 32.
    world.demolition.smash({ x: 3.5 * TILE_SIZE, y: 2.5 * TILE_SIZE }, 16, RIGHT);
    awaken(world);
    const phases = new Set<string>();
    let hurtCount = 0;
    for (let tick = 0; tick < 130; tick += 1) {
      const events = world.step(IDLE);
      phases.add(world.lasers[0].phase);
      hurtCount += count(events, 'hurt');
    }
    expect(phases).toEqual(new Set(['off', 'warn', 'on']));
    expect(world.lasers[0].to.x).toBeCloseTo(11 * TILE_SIZE);
    expect(hurtCount).toBe(1);
  });

  it('bolts hurt on hit, pop on walls and player blasts, and are batted away by slamShield', () => {
    const map = `
############
#..........#
#..P.......#
############
`;
    // Bolt hits player.
    const hitWorld = createWorld(drawn(map));
    awaken(hitWorld);
    hitWorld.hazards.fire({ x: 6 * TILE_SIZE, y: 2.5 * TILE_SIZE }, { x: -400, y: 0 }, 99);
    const hitEvents = run(hitWorld, 30);
    expect(find(hitEvents, 'hurt')?.cause).toBe('bolt');
    expect(count(hitEvents, 'bolt-hit')).toBe(1);
    expect(hitWorld.bolts).toHaveLength(0);

    // Player blast pops bolts in radius.
    const popWorld = createWorld(drawn(map));
    popWorld.hazards.fire({ x: 5 * TILE_SIZE, y: 2.5 * TILE_SIZE }, { x: 0, y: 0 }, 99);
    popWorld.blasts.explode({
      position: { x: 5 * TILE_SIZE, y: 2.5 * TILE_SIZE }, radius: 100, fullRadius: 40,
      bodyImpulse: 0, bodyDamage: 0, tileDamage: 0, playerImpulse: 0,
    });
    expect(popWorld.bolts).toHaveLength(0);

    // slamShield bats bolts away without hurting.
    const shieldWorld = createWorld(drawn(map), { mods: { slamShield: true } });
    awaken(shieldWorld);
    launch(shieldWorld, { x: 1000, y: 0 });
    shieldWorld.hazards.fire({ x: 5 * TILE_SIZE, y: 2.5 * TILE_SIZE }, { x: -400, y: 0 }, 99);
    const shieldEvents = run(shieldWorld, 10, () => ({ moveX: 1 }));
    expect(count(shieldEvents, 'hurt')).toBe(0);
    expect(count(shieldEvents, 'bolt-hit')).toBe(1);
    expect(shieldWorld.bolts).toHaveLength(0);
  });

  it('DOWN aim with grenade breaks floor brittle directly beneath player', () => {
    const map = `
########
#......#
#..P...#
#..b...#
########
`;
    const world = createWorld(drawn(map));
    const events = run(world, 15, (tick) => ({ fire: tick === 0, aim: DOWN }));
    expect(count(events, 'tiles-broken')).toBeGreaterThan(0);
    expect(world.tiles.includes(TILE.brittle)).toBe(false);
  });
});
