import { describe, expect, it } from 'vitest';
import { createRound, floorUnder } from '.';
import { ARENAS } from './arenas';
import { cutOff, DRY, explore, groundsOf, layoutsOf } from './explore';
import { run, setup } from './fixtures';
import type { State } from './state';
import { terrainOf } from './terrain';
import { TILE, TUNING } from './tuning';

describe.each(ARENAS)('$id', ({ id, event }) => {
  it('starts everybody on a floor, in every layout, and keeps them there through the countdown', () => {
    for (let seed = 0; seed < 60; seed++) {
      const round = createRound(setup(event, id, seed)) as State;
      for (const { position } of round.players) {
        expect(floorUnder(round, position)?.gap, `seed ${seed} at ${position.x}`).toBeLessThan(5);
        expect(terrainOf(round).overlapsBox(position, TUNING.bodyHalfSize)).toBe(false);
      }
      run(round, Math.max(60, round.startsAt));
      expect(round.players.every(({ grounded, out }) => grounded && !out), `seed ${seed}`).toBe(true);
    }
  });

  it('is built from whole tiles, and breaks one tile at a time', () => {
    for (const { blocks } of layoutsOf(id)) {
      for (const { kind, x, y, width, height } of blocks) {
        if (kind === 'weight') continue;
        expect([x, y, width, height].every(side => side % TILE === 0), `${kind} at ${x}, ${y}`).toBe(true);
        if (kind === 'brittle') expect([width, height]).toEqual([TILE, TILE]);
      }
      const tiles = blocks.filter(({ kind }) => kind !== 'weight').map(({ x, y }) => `${x},${y}`);
      expect(new Set(tiles).size).toBe(tiles.length);
    }
  });
});

describe.each(DRY)('getting around %s', id => {
  // The other way round is the same arena in a mirror.
  const layouts = layoutsOf(id).filter((round, i, all) => all.findIndex(({ blocks }) => blocks.length === round.blocks.length) === i);

  it('takes jumps and hooks to every floor and back', () => {
    expect(layouts.length).toBeGreaterThan(2);
    for (const round of layouts) {
      const lost = cutOff(round, 120).map(({ left, y }) => `${left / TILE}, ${y / TILE}`);
      expect(lost, `${round.blocks.length} blocks`).toEqual([]);
    }
  }, 30_000);

  it('can still save you just above the water, nearly everywhere', () => {
    for (const round of layouts) {
      const grounds = groundsOf(round);
      const open = Array.from({ length: 29 }, (_, i) => (i * 2 + 1.5) * TILE)
        .filter(x => !round.blocks.some(block => Math.abs(block.x + block.width / 2 - x) < block.width / 2 + 16 && block.y > 780));
      const saved = open.filter(x => explore(round, () => ({ x, y: 880 }), grounds, 'hook', 60, { x: 0, y: 450 }, 1).reached.size);
      expect(saved.length / open.length, `${round.blocks.length} blocks`).toBeGreaterThan(0.8);
    }
  });
});
