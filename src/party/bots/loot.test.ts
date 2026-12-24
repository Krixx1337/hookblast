import { expect, it } from 'vitest';
import type { Body } from '../sim/state';
import type { Round } from '../sim/types';
import { reelsIn } from './loot';
import type { Mind } from './mind';

it('bots let go of a crate that never arrives, and leave crates alone for a moment', () => {
  const mind = { crateAt: 0 } as Mind;
  const pulls = (tick: number, reeling?: number) => reelsIn({ tick } as Round, mind, { reeling } as Body);
  expect([pulls(10, 5), pulls(60, 5), mind.crateAt]).toEqual([true, true, 0]);
  expect(pulls(200, 5)).toBe(false);
  expect(mind.crateAt).toBeGreaterThan(200);
  pulls(201);
  expect(pulls(400, 5)).toBe(true);
});
