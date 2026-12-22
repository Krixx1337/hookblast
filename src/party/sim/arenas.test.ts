import { describe, expect, it } from 'vitest';
import { createRound, floorUnder } from '.';
import { ARENAS } from './arenas';
import { layoutsOf } from './explore';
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
