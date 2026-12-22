import {
  RectCollisionWorld, stepCharacter, TEE_PHYSICS_TUNING, type CharacterState, type PhysicsTuning,
} from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { Random } from './random';
import { createWorld, flat, launch } from './test-support';
import { TUNING } from './tuning';
import type { PlayerInput, Rect, Vec2 } from './types';

/** The old game's character, minus what we dropped on purpose: the velocity ramp and its higher caps. */
const TEE: PhysicsTuning = {
  ...TEE_PHYSICS_TUNING,
  velocityRampStart: 1e9,
  maxFallSpeed: TUNING.player.maxFallSpeed,
  maxVelocity: TUNING.player.maxSpeed,
};
const BOX = TEE.bodyHalfSize;
const WIDTH = 3200;
const HEIGHT = 1312;

const SOLIDS: Rect[] = [
  { x: 0, y: 1216, width: WIDTH, height: 96 },
  { x: 0, y: 0, width: WIDTH, height: 96 },
  { x: 0, y: 0, width: 96, height: HEIGHT },
  { x: 3104, y: 0, width: 96, height: HEIGHT },
  { x: 704, y: 1024, width: 288, height: 32 },
  { x: 1312, y: 768, width: 192, height: 32 },
  { x: 1696, y: 960, width: 64, height: 256 },
  { x: 2112, y: 576, width: 288, height: 32 },
  { x: 2496, y: 928, width: 128, height: 128 },
];

interface Seen { ground: number; air: number; attached: number; miss: number; jump: number; airJump: number; fast: number }

/** Random play through both simulations at once. Returns the first tick on which they disagree. */
function compare(seed: number, seen: Seen, hookChance: number): string | undefined {
  const random = new Random(seed);
  const collision = new RectCollisionWorld(SOLIDS);
  let start: Vec2;
  do start = { x: random.between(150, 3050), y: random.between(140, 1196) }; while (collision.overlapsBox(start, BOX));
  const pace = [100, 550, 1700][seed % 3];
  const velocity = { x: random.between(-pace, pace), y: random.between(-pace, pace) };

  const world = createWorld(flat({ blocks: SOLIDS, width: WIDTH, height: HEIGHT, spawn: start }));
  launch(world, velocity);
  const tee: CharacterState = {
    position: { ...start }, velocity: { ...velocity }, grounded: false, airJumpsUsed: 0, previousJump: false,
    previousHook: false,
    hook: { phase: 'idle', position: { ...start }, direction: { x: 0, y: 0 }, travelled: 0, retractTicks: 0 },
  };
  const input: PlayerInput = { moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false };
  let sinceGround = 0;

  for (let tick = 0; tick < 400; tick += 1) {
    if (random.next() < 0.06) input.moveX = Math.floor(random.next() * 3) - 1;
    if (random.next() < 0.1) input.aim = { x: random.between(-1, 1), y: random.between(-1, 1) };
    if (random.next() < 0.08) input.hook = random.next() < hookChance;

    const onGround = collision.isGrounded(tee.position, BOX, 5);
    sinceGround = onGround ? 0 : sinceGround + 1;
    if (input.jump) input.jump = random.next() < 0.8;
    else if (random.next() < 0.1) {
      // Only jumps that none of our kept changes touch: no coyote time, no buffering, no boost while rising.
      input.jump = onGround ? tee.velocity.y >= 0
        : sinceGround > 7 && tee.airJumpsUsed === 0 && tee.velocity.y > -340 && Math.abs(tee.velocity.x) < 590;
    }

    const events = stepCharacter(
      tee, { direction: input.moveX, aimDirection: input.aim, jump: input.jump, hook: input.hook }, collision, TEE, 1 / 60,
    );
    world.step(input);
    const { player } = world;
    const off = Math.max(
      Math.abs(player.position.x - tee.position.x), Math.abs(player.position.y - tee.position.y),
      Math.abs(player.velocity.x - tee.velocity.x), Math.abs(player.velocity.y - tee.velocity.y),
      Math.abs(player.hook.position.x - tee.hook.position.x), Math.abs(player.hook.position.y - tee.hook.position.y),
    );
    if (!(off < 1e-5) || player.hook.phase !== tee.hook.phase) {
      return `seed ${seed}, tick ${tick}: off by ${off}, hook ${player.hook.phase} / ${tee.hook.phase}`;
    }
    seen[onGround ? 'ground' : 'air'] += 1;
    if (tee.hook.phase === 'attached') seen.attached += 1;
    if (Math.abs(tee.velocity.x) > 800) seen.fast += 1;
    for (const { type } of events) {
      if (type === 'hook-retract') seen.miss += 1;
      if (type === 'ground-jump') seen.jump += 1;
      if (type === 'air-jump') seen.airJump += 1;
    }
  }
  return undefined;
}

describe('matches the old Teeworlds character', () => {
  it.each([['without the hook', 0], ['with the hook', 0.7]])('moving %s', (_, hookChance) => {
    const seen: Seen = { ground: 0, air: 0, attached: 0, miss: 0, jump: 0, airJump: 0, fast: 0 };
    const differences: string[] = [];
    for (let seed = 1; seed <= 300; seed += 1) {
      const difference = compare(seed, seen, hookChance);
      if (difference) differences.push(difference);
    }
    expect(differences).toEqual([]);
    expect(Math.min(seen.ground, seen.air, seen.jump, seen.airJump, seen.fast)).toBeGreaterThan(200);
    if (hookChance > 0) expect(Math.min(seen.attached, seen.miss)).toBeGreaterThan(500);
  });

  it.each([
    ['floor, standing', { x: 1600, y: 1202 }, { x: 0, y: 0 }, { x: 0, y: 1 }],
    ['floor, falling', { x: 1600, y: 916 }, { x: 0, y: 300 }, { x: 0.4, y: 1 }],
    ['wall, slow', { x: 2904, y: 824 }, { x: 0, y: 0 }, { x: 1, y: -0.2 }],
    ['wall, moving away fast', { x: 2904, y: 824 }, { x: -1500, y: -200 }, { x: 1, y: 0 }],
    ['ceiling, hanging', { x: 2800, y: 296 }, { x: 0, y: 0 }, { x: 0, y: -1 }],
    ['ceiling, passing fast', { x: 1600, y: 346 }, { x: 1600, y: 0 }, { x: 0.5, y: -1 }],
    ['miss', { x: 2800, y: 596 }, { x: 200, y: 0 }, { x: 0, y: -1 }],
  ])('hook case: %s', (name, position, velocity, aim) => {
    const collision = new RectCollisionWorld(SOLIDS);
    for (const moveX of [-1, 0, 1]) {
      const world = createWorld(flat({ blocks: SOLIDS, width: WIDTH, height: HEIGHT, spawn: position }));
      launch(world, velocity);
      const tee: CharacterState = {
        position: { ...position }, velocity: { ...velocity }, grounded: false, airJumpsUsed: 0, previousJump: false,
        previousHook: false,
        hook: { phase: 'idle', position: { ...position }, direction: { x: 0, y: 0 }, travelled: 0, retractTicks: 0 },
      };
      const phases = new Set<string>();
      for (let tick = 0; tick < 180; tick += 1) {
        stepCharacter(tee, { direction: moveX, aimDirection: aim, jump: false, hook: true }, collision, TEE, 1 / 60);
        world.step({ moveX, aim, jump: false, fire: false, hook: true, aimAssist: false });
        const { player } = world;
        phases.add(player.hook.phase);
        expect(player.hook.phase).toBe(tee.hook.phase);
        for (const axis of ['x', 'y'] as const) {
          expect(player.velocity[axis], `tick ${tick}`).toBeCloseTo(tee.velocity[axis], 5);
          expect(player.position[axis]).toBeCloseTo(tee.position[axis], 5);
          expect(player.hook.position[axis]).toBeCloseTo(tee.hook.position[axis], 5);
        }
      }
      expect(phases.has(name === 'miss' ? 'retracting' : 'attached')).toBe(true);
    }
  });
});
