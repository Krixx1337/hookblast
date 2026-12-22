import { describe, expect, it } from 'vitest';
import { TILE, TILE_SIZE } from '../heist-types';
import {
  all, count, createWorld, drawn, find, flat, FLOOR, launch, MIDDLE, ofKind, on, RIGHT, run, settled, snapshot, UP,
} from '../test-support';
import { TUNING } from '../tuning';
import { distance, length } from '../vector';
import type { World } from '../world';
import { ENEMIES } from './index';
import { POPPER } from './popper';
import { TURRET } from './turret';
import { FIXED } from './types';
import { WARDEN } from './warden';

/** Ends spawn protection cleanly without firing a projectile, stopping right as protection expires. */
function awakenQuiet(world: World): void {
  const { position, velocity } = world.player;
  run(world, TUNING.player.spawnProtectionTicks, (tick) => {
    launch(world, velocity, position);
    return { moveX: tick === 0 ? 0.5 : 0 };
  });
  launch(world, velocity, position);
}

describe('popper', () => {
  it('stays idle while player is protected, then arms and explodes when close with LOS', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      enemies: [{ kind: 'popper', position: on(100, FLOOR - 50) }],
    });
    const [popper] = ofKind(world, 'popper');
    expect(popper.phase).toBe('idle');

    // Still protected: should not arm.
    run(world, 20);
    expect(popper.phase).toBe('idle');

    // End spawn protection and let it arm.
    awakenQuiet(world);
    const armEvents = run(world, 3);
    expect(find(armEvents, 'popper-armed')?.bodyId).toBe(popper.id);
    expect(popper.phase).toBe('windup');

    // Progresses monotonically through windup.
    run(world, Math.floor(POPPER.fuseTicks / 2));
    const midProgress = popper.phaseProgress;
    expect(midProgress).toBeGreaterThan(0.3);
    expect(midProgress).toBeLessThan(1);

    // Finishes fuse and explodes, hurting the nearby player.
    const healthBefore = world.state.health;
    const blastEvents = run(world, POPPER.fuseTicks);
    expect(find(blastEvents, 'explosion')).toBeDefined();
    expect(ofKind(world, 'popper')).toHaveLength(0);
    expect(find(blastEvents, 'hurt')?.cause).toBe('explosion');
    expect(world.state.health).toBe(healthBefore - 1);
  });

  it('does not arm through a steel wall', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      blocks: [{ x: MIDDLE + 64, y: FLOOR - 192, width: 32, height: 192 }],
      enemies: [{ kind: 'popper', position: on(128, FLOOR - 60) }],
    });
    awakenQuiet(world);
    const events = run(world, 90);
    expect(count(events, 'popper-armed')).toBe(0);
    expect(ofKind(world, 'popper')[0].phase).toBe('idle');
  });

  it('scales fuse duration with mods.enemyReaction', () => {
    const normal = settled({ spawn: on(0, FLOOR - 14), enemies: [{ kind: 'popper', position: on(90, FLOOR - 45) }] });
    const fast = settled(
      { spawn: on(0, FLOOR - 14), enemies: [{ kind: 'popper', position: on(90, FLOOR - 45) }] },
      { mods: { enemyReaction: 0.5 } },
    );
    awakenQuiet(normal);
    awakenQuiet(fast);
    const halfTicks = Math.round(POPPER.fuseTicks * 0.5) + 4;
    const normalEvents = run(normal, halfTicks);
    const fastEvents = run(fast, halfTicks);
    expect(count(fastEvents, 'explosion')).toBe(1);
    expect(count(normalEvents, 'explosion')).toBe(0);
  });

  it('can be hooked and thrown as a free bomb that breaks brittle walls and does not hurt the player', () => {
    const wallX = MIDDLE + 288;
    const world = settled({
      spawn: on(0, FLOOR - 14),
      special: [{ x: wallX, y: FLOOR - 128, width: 32, height: 128, tile: TILE.brittle }],
      enemies: [
        { kind: 'popper', position: on(110, FLOOR - 30) },
        { kind: 'drone', position: on(230, FLOOR - 30) },
      ],
    });
    awakenQuiet(world);
    const healthBefore = world.state.health;

    // Hook and reel the popper in while keeping hook held until caught.
    const reelEvents = run(world, 40, () => ({ hook: true, aim: RIGHT }));
    expect(find(reelEvents, 'catch')).toBeDefined();
    expect(world.player.hook.phase).toBe('holding');

    // Release hook to throw right into the drone and brittle wall.
    const throwEvents = run(world, 60, () => ({ hook: false, aim: RIGHT }));
    expect(find(throwEvents, 'throw')).toBeDefined();
    expect(find(throwEvents, 'explosion')).toBeDefined();
    expect(find(throwEvents, 'tiles-broken')).toBeDefined();
    expect(world.state.health).toBe(healthBefore);
  });

  it('explodes when slammed without hurting the player', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      enemies: [{ kind: 'popper', position: on(90, FLOOR - 80) }],
    });
    awakenQuiet(world);
    const [popper] = ofKind(world, 'popper');
    const healthBefore = world.state.health;
    launch(world, { x: 1100, y: 0 }, { x: popper.position.x - 50, y: popper.position.y });
    const events = run(world, 10);
    expect(find(events, 'kill')?.kind).toBe('popper');
    expect(find(events, 'explosion')).toBeDefined();
    expect(world.state.health).toBe(healthBefore);
  });

  it('chain-detonates nearby poppers cleanly', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      enemies: [
        { kind: 'popper', position: on(90, FLOOR - 45) },
        { kind: 'popper', position: on(185, FLOOR - 45) },
      ],
    });
    awakenQuiet(world);
    const events = run(world, POPPER.fuseTicks + 25);
    expect(count(events, 'explosion')).toBe(2);
    expect(ofKind(world, 'popper')).toHaveLength(0);
  });
});

describe('turret', () => {
  it('has FIXED mass and never moves when hit or pulled', () => {
    expect(ENEMIES.turret.mass).toBe(FIXED);
    const world = settled({
      spawn: on(0, FLOOR - 14),
      blocks: [{ x: MIDDLE + 192, y: FLOOR - 128, width: 32, height: 128 }],
      enemies: [{ kind: 'turret', position: on(192 - 16, FLOOR - 64), normal: { x: -1, y: 0 } }],
    });
    const [turret] = ofKind(world, 'turret');
    const origin = { ...turret.position };
    awakenQuiet(world);
    // Hook the turret and try to pull it.
    run(world, 30, () => ({ hook: true, aim: RIGHT }));
    expect(turret.position.x).toBe(origin.x);
    expect(turret.position.y).toBe(origin.y);
    expect(turret.velocity.x).toBe(0);
    expect(turret.velocity.y).toBe(0);
  });

  it('detects player in front of its wall, telegraphs, locks aim, fires a slow bolt, and recoils', () => {
    const turretPos = on(256 - 16, FLOOR - 64);
    const world = settled({
      spawn: on(0, FLOOR - 14),
      blocks: [{ x: MIDDLE + 256, y: FLOOR - 128, width: 32, height: 128 }],
      enemies: [{ kind: 'turret', position: turretPos, normal: { x: -1, y: 0 } }],
    });
    const [turret] = ofKind(world, 'turret');
    awakenQuiet(world);

    // Starts windup when player is in front with LOS.
    run(world, 2);
    expect(turret.phase).toBe('windup');
    expect(turret.aim).toBeDefined();

    // Runs through tracking to lock.
    const lockEvents = run(world, TURRET.trackTicks);
    expect(find(lockEvents, 'aim-lock')?.bodyId).toBe(turret.id);
    const lockedAim = { ...turret.aim! };

    // Player moves vertically during lock: aim must stay frozen.
    launch(world, { x: 0, y: 0 }, on(0, FLOOR - 180));
    const fireEvents = run(world, TURRET.lockTicks);
    expect(turret.aim!.x).toBeCloseTo(lockedAim.x, 5);
    expect(turret.aim!.y).toBeCloseTo(lockedAim.y, 5);
    expect(find(fireEvents, 'bolt-fired')?.bodyId).toBe(turret.id);
    expect(world.bolts).toHaveLength(1);
    expect(length(world.bolts[0].velocity)).toBeCloseTo(TURRET.boltSpeed, 1);
    expect(turret.phase).toBe('charge');

    // Finishes recoil back to idle.
    run(world, TURRET.recoilTicks + 1);
    expect(turret.phase).toBe('idle');
  });

  it('ignores a player behind its wall normal', () => {
    const world = settled({
      spawn: on(320, FLOOR - 14),
      blocks: [{ x: MIDDLE + 192, y: FLOOR - 128, width: 32, height: 128 }],
      enemies: [{ kind: 'turret', position: on(192 - 16, FLOOR - 64), normal: { x: -1, y: 0 } }],
    });
    const [turret] = ofKind(world, 'turret');
    awakenQuiet(world);
    const events = run(world, TURRET.trackTicks + TURRET.lockTicks + 20);
    expect(turret.phase).toBe('idle');
    expect(count(events, 'bolt-fired')).toBe(0);
  });

  it('aborts windup if line-of-sight is lost before lock', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      blocks: [
        { x: MIDDLE + 256, y: FLOOR - 128, width: 32, height: 128 },
        { x: MIDDLE + 96, y: FLOOR - 256, width: 32, height: 160 },
        // Ledge behind the pillar so the player stays hidden there.
        { x: MIDDLE - 32, y: FLOOR - 160, width: 96, height: 32 },
      ],
      enemies: [{ kind: 'turret', position: on(256 - 16, FLOOR - 64), normal: { x: -1, y: 0 } }],
    });
    const [turret] = ofKind(world, 'turret');
    awakenQuiet(world);
    run(world, 10);
    expect(turret.phase).toBe('windup');

    // Move player onto the ledge behind the pillar to break LOS before lock.
    launch(world, { x: 0, y: 0 }, on(0, FLOOR - 174));
    const events = run(world, TURRET.trackTicks + TURRET.lockTicks);
    expect(turret.phase).toBe('idle');
    expect(count(events, 'bolt-fired')).toBe(0);
  });

  it('bolt hurts the player on hit', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      blocks: [{ x: MIDDLE + 256, y: FLOOR - 128, width: 32, height: 128 }],
      enemies: [{ kind: 'turret', position: on(256 - 16, FLOOR - 48), normal: { x: -1, y: 0 } }],
    });
    awakenQuiet(world);
    const healthBefore = world.state.health;
    const events = run(world, TURRET.trackTicks + TURRET.lockTicks + 60);
    expect(find(events, 'bolt-fired')).toBeDefined();
    expect(find(events, 'hurt')?.cause).toBe('bolt');
    expect(world.state.health).toBe(healthBefore - 1);
  });
});

describe('hunter', () => {
  it('homes directly toward an awake player and hurts on non-slamming contact', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      enemies: [{ kind: 'hunter', position: on(220, FLOOR - 60) }],
    });
    const [hunter] = ofKind(world, 'hunter');
    const startDist = distance(hunter.position, world.player.position);
    awakenQuiet(world);

    const healthBefore = world.state.health;
    const events = run(world, 60);
    expect(find(events, 'hurt')?.cause).toBe('contact');
    expect(world.state.health).toBe(healthBefore - 1);
    expect(distance(hunter.position, world.player.position)).toBeLessThan(startDist);
  });

  it('navigates around a steel wall using pathToPlayer when LOS is blocked', () => {
    const level = drawn(`
      ##############
      #............#
      #.....##.....#
      #..P..##.....#
      #.....##.....#
      #............#
      ##############
    `, {
      enemies: [{ kind: 'hunter', position: { x: 10.5 * TILE_SIZE, y: 3.5 * TILE_SIZE } }],
    });
    const world = createWorld(level);
    awakenQuiet(world);
    const [hunter] = ofKind(world, 'hunter');
    const initialX = hunter.position.x;
    run(world, 90);
    // Should have moved around the barrier toward the player on the left.
    expect(hunter.position.x).toBeLessThan(initialX - TILE_SIZE);
  });

  it('dies when slammed by the player without hurting the player', () => {
    const world = settled({
      spawn: on(0, FLOOR - 14),
      enemies: [{ kind: 'hunter', position: on(100, FLOOR - 24) }],
    });
    awakenQuiet(world);
    const [hunter] = ofKind(world, 'hunter');
    const healthBefore = world.state.health;
    launch(world, { x: 1100, y: 0 }, { x: hunter.position.x - 60, y: hunter.position.y });
    const events = run(world, 10);
    expect(find(events, 'kill')?.kind).toBe('hunter');
    expect(ofKind(world, 'hunter')).toHaveLength(0);
    expect(world.state.health).toBe(healthBefore);
  });

  it('is light and can be caught with the hook and thrown without hurting the player', () => {
    expect(ENEMIES.hunter.mass).toBeLessThan(TUNING.hook.lightMass);
    const world = settled({
      spawn: on(0, FLOOR - 14),
      enemies: [
        { kind: 'hunter', position: on(120, FLOOR - 24) },
        { kind: 'drone', position: on(260, FLOOR - 24) },
      ],
    });
    awakenQuiet(world);
    const healthBefore = world.state.health;

    // Hook and catch the hunter while keeping hook held.
    const catchEvents = run(world, 35, () => ({ hook: true, aim: RIGHT }));
    expect(find(catchEvents, 'catch')).toBeDefined();
    expect(world.player.hook.phase).toBe('holding');
    expect(world.state.health).toBe(healthBefore);

    // Release hook to throw it right into the drone.
    const throwEvents = run(world, 45, () => ({ hook: false, aim: RIGHT }));
    expect(find(throwEvents, 'throw')).toBeDefined();
    expect(all(throwEvents, 'kill').length).toBeGreaterThanOrEqual(1);
    expect(world.state.health).toBe(healthBefore);
  });
});

describe('warden', () => {
  it('telegraphs windup, charges toward the player, demolishes brittle walls, and stuns on steel wall', () => {
    const world = settled({
      spawn: on(-450, FLOOR - 14),
      special: [{ x: MIDDLE - 128, y: FLOOR - 192, width: 64, height: 192, tile: TILE.brittle }],
      blocks: [{ x: MIDDLE - 640, y: FLOOR - 256, width: 32, height: 256 }],
      enemies: [{ kind: 'warden', position: on(160, FLOOR - ENEMIES.warden.radius) }],
    });
    const [warden] = ofKind(world, 'warden');
    expect(warden.maxHealth).toBe(ENEMIES.warden.health);
    awakenQuiet(world);

    // Starts windup facing left toward the player.
    const windupEvents = run(world, 2);
    expect(find(windupEvents, 'windup')?.bodyId).toBe(warden.id);
    expect(warden.phase).toBe('windup');
    expect(warden.facing).toBe(-1);

    // Move player safely up and out of the way so warden charges through the brittle wall into the steel wall.
    launch(world, { x: 0, y: 0 }, on(-450, FLOOR - 420));
    const chargeEvents = run(world, WARDEN.windupTicks[0] + 5);
    expect(warden.phase).toBe('charge');
    expect(warden.velocity.x).toBeLessThan(-200);

    // Continue charge: demolishes brittle wall and eventually stuns on the steel wall.
    const smashEvents = run(world, WARDEN.chargeTicks + 10);
    expect(find([...chargeEvents, ...smashEvents], 'tiles-broken')).toBeDefined();
    expect(warden.phase).toBe('stunned');
  });

  it('beats head-on slams while charging, but loses to rear/top slams and gets stunned', () => {
    // Head-on slam: warden charging left, player slamming right into its front.
    const headOn = settled({
      spawn: on(-300, FLOOR - 14),
      enemies: [{ kind: 'warden', position: on(100, FLOOR - ENEMIES.warden.radius) }],
    });
    const [bossA] = ofKind(headOn, 'warden');
    awakenQuiet(headOn);
    run(headOn, WARDEN.windupTicks[0] + 10);
    expect(bossA.phase).toBe('charge');
    expect(bossA.facing).toBe(-1);

    const healthBefore = headOn.state.health;
    launch(headOn, { x: 1100, y: 0 }, { x: bossA.position.x - bossA.radius - 30, y: bossA.position.y });
    const headOnEvents = run(headOn, 10);
    expect(find(headOnEvents, 'hurt')?.cause).toBe('charge');
    expect(headOn.state.health).toBe(healthBefore - 1);

    // Rear slam: warden charging left, player slamming left into its back faster than chargeSpeed + minSpeed.
    const fromBehind = settled({
      spawn: on(-300, FLOOR - 14),
      enemies: [{ kind: 'warden', position: on(100, FLOOR - ENEMIES.warden.radius) }],
    });
    const [bossB] = ofKind(fromBehind, 'warden');
    awakenQuiet(fromBehind);
    run(fromBehind, WARDEN.windupTicks[0] + 10);
    expect(bossB.phase).toBe('charge');
    expect(bossB.facing).toBe(-1);

    const bossHealthBefore = bossB.health;
    const playerHealthBefore = fromBehind.state.health;
    launch(fromBehind, { x: -1700, y: 0 }, { x: bossB.position.x + bossB.radius + 30, y: bossB.position.y });
    const rearEvents = run(fromBehind, 10);
    expect(find(rearEvents, 'impact')?.bodyId).toBe(bossB.id);
    expect(bossB.health).toBeLessThan(bossHealthBefore);
    expect(bossB.phase).toBe('stunned');
    expect(fromBehind.state.health).toBe(playerHealthBefore);
  });

  it('escalates windup speed in later health phases and leaps for high players', () => {
    const world = settled({
      spawn: on(-260, FLOOR - 302),
      blocks: [{ x: MIDDLE - 320, y: FLOOR - 288, width: 128, height: 32 }],
      enemies: [{ kind: 'warden', position: on(100, FLOOR - ENEMIES.warden.radius) }],
    });
    const [warden] = ofKind(world, 'warden');
    // Put warden into phase 3 (< 1/3 health).
    warden.health = Math.floor(warden.maxHealth * 0.25);
    awakenQuiet(world);
    run(world, 2);
    expect(warden.phase).toBe('windup');

    // Phase 3 windup is shorter than phase 1.
    run(world, WARDEN.windupTicks[2] + 1);
    expect(warden.phase).toBe('charge');
    // Leaped upward to reach the high player standing on the upper platform.
    expect(warden.velocity.y).toBeLessThan(-100);
  });
});

describe('determinism', () => {
  it('replays all four enemy types identically from the same seed and inputs', () => {
    const make = () => {
      const world = createWorld(flat({
        spawn: on(0, FLOOR - 14),
        blocks: [{ x: MIDDLE + 384, y: FLOOR - 160, width: 32, height: 160 }],
        special: [{ x: MIDDLE - 192, y: FLOOR - 160, width: 32, height: 160, tile: TILE.brittle }],
        enemies: [
          { kind: 'popper', position: on(140, FLOOR - 80) },
          { kind: 'turret', position: on(384 - 16, FLOOR - 96), normal: { x: -1, y: 0 } },
          { kind: 'hunter', position: on(-120, FLOOR - 120) },
          { kind: 'warden', position: on(-360, FLOOR - ENEMIES.warden.radius) },
        ],
      }), { seed: 42 });
      run(world, 240, (tick) => ({
        moveX: tick % 80 < 40 ? 1 : -1,
        jump: tick % 45 === 10,
        fire: tick % 60 === 20,
        aim: tick % 2 === 0 ? RIGHT : UP,
        hook: tick % 90 >= 50 && tick % 90 < 65,
      }));
      return snapshot(world);
    };

    expect(make()).toBe(make());
  });
});
