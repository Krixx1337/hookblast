import { describe, expect, it } from 'vitest';
import { Random } from './random';
import { gap, insideSolid } from './test-support';
import type { PlayerInput } from './types';
import { WEAPON_ORDER } from './weapons';
import { World } from './world';

function randomInputs(seed: number): () => PlayerInput {
  const random = new Random(seed);
  let input: PlayerInput = { moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false };
  return () => {
    if (random.next() < 0.12) {
      const pick = random.next();
      input = {
        moveX: pick < 0.4 ? 1 : pick < 0.8 ? -1 : random.between(-1, 1),
        aim: pick > 0.98 ? { x: 0, y: 0 } : { x: random.between(-1, 1), y: random.between(-1, 0.6) },
        jump: random.next() < 0.4,
        fire: random.next() < 0.35,
        hook: random.next() < 0.65,
        aimAssist: random.next() < 0.5,
        looseAir: random.next() < 0.5,
        ...(random.next() < 0.5 && { selectWeapon: WEAPON_ORDER[Math.floor(random.next() * WEAPON_ORDER.length)] }),
      };
    }
    return input;
  };
}

const allFinite = (value: unknown): boolean => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value && typeof value === 'object') return Object.values(value).every(allFinite);
  return true;
};

describe('soak', () => {
  it.each([1, 2, 3])('ten minutes of random input stays sane (seed %i)', (seed) => {
    const world = new World(undefined, seed);
    const next = randomInputs(seed * 77);
    const seen: Record<string, number> = {};
    const problems: string[] = [];
    let attached = 0;
    for (let tick = 0; tick < 36000 && problems.length < 5; tick += 1) {
      const events = world.step(next());
      for (const event of events) seen[event.type] = (seen[event.type] ?? 0) + 1;
      const { player, bodies, shells, vortices } = world;
      if (!allFinite([player, bodies, shells, vortices, events])) problems.push(`${tick}: not finite`);
      if (player.alive && insideSolid(world.room, player.position, 14)) problems.push(`${tick}: player in solid`);
      for (const body of bodies) {
        if (insideSolid(world.room, body.position, body.radius)) problems.push(`${tick}: ${body.kind} in solid`);
        if (body.position.x < 64 || body.position.x > 3520 || body.position.y < 64) problems.push(`${tick}: ${body.kind} outside`);
      }
      if (player.position.x < 64 || player.position.x > 3520 || player.position.y < 64) problems.push(`${tick}: player outside`);
      attached = player.hook.phase === 'attached' && player.hook.bodyId !== undefined ? attached + 1 : 0;
      // A body may be hooked by its near edge at full range; the excess must be gone in 12 ticks.
      const slack = attached <= 13 ? 40 : 0;
      if (attached > 0 && gap(player.position, player.hook.position) > 380.001 + slack) {
        problems.push(`${tick}: hook past its range`);
      }
      if (bodies.length > 16 || shells.length > 12 || vortices.length > 4) problems.push(`${tick}: too many entities`);
    }
    expect(problems).toEqual([]);
    for (const type of [
      'kill', 'catch', 'throw', 'windup', 'fell', 'explosion', 'trace', 'vortex-pop', 'weapon-switch', 'body-spawn', 'chain-lost',
    ]) {
      expect(seen[type] ?? 0, type).toBeGreaterThan(0);
    }
  });

  it('the same seed and inputs give an identical state, and another seed does not', () => {
    const play = (seed: number): string => {
      const world = new World(undefined, seed);
      const next = randomInputs(5);
      let events = '';
      for (let tick = 0; tick < 6000; tick += 1) {
        const step = world.step(next());
        if (tick % 10 === 0) events += JSON.stringify(step);
      }
      return JSON.stringify(world) + events;
    };
    const first = play(9);
    expect(play(9)).toBe(first);
    expect(play(10)).not.toBe(first);
  });
});
