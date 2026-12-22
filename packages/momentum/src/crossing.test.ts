import { describe, expect, it } from 'vitest';
import { count, flatRoom, IDLE, launch, RIGHT, run } from './test-support';
import type { PlayerInput, Vec2 } from './types';
import { TUNING } from './tuning';
import { GRENADE } from './weapons/grenade';
import { World } from './world';

/** Drones fly straight while owned. Aims one at top speed so that it meets the shell or hook tip `meet` px in front of the player. */
function misses(input: Partial<PlayerInput>, event: 'explosion' | 'hook-attach', tipSpeed: number, tipStart: number, drop: number, headings: Vec2[]): string[] {
  const missed: string[] = [];
  for (const heading of headings) {
    for (let meet = 150; meet <= 370; meet += 3) {
      const world = new World(flatRoom({ playerSpawn: { x: 0, y: 0 }, droneSpawns: [{ x: 5000, y: 0 }] }));
      const [drone] = world.bodies;
      const lead = (meet - tipStart) / tipSpeed;
      drone.position = { x: meet - heading.x * lead, y: drop * lead * lead / 2 - heading.y * lead };
      drone.velocity = { ...heading };
      drone.owned = 1;
      launch(world, { x: 0, y: 0 });
      const events = run(world, Math.ceil(lead * 60) + 2, () => ({ ...IDLE, aim: RIGHT, ...input }));
      if (count(events, event) === 0) missed.push(`${heading.x},${heading.y} at ${meet}`);
    }
  }
  return missed;
}

describe('fast bodies never slip through', () => {
  const headings = [{ x: 0, y: 3300 }, { x: 0, y: -3300 }, { x: -3300, y: 0 }, { x: -2333, y: 2333 }, { x: 2333, y: 2333 }];

  it('a shell', () => {
    expect(misses({ fire: true }, 'explosion', GRENADE.shellSpeed, 0, GRENADE.shellGravity, headings)).toEqual([]);
  });

  it('the hook tip', () => {
    expect(misses({ hook: true }, 'hook-attach', TUNING.hook.flySpeed, TUNING.hook.launchOffset, 0, headings)).toEqual([]);
  });
});
