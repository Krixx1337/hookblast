import { describe, expect, it } from 'vitest';
import { createRound, floorUnder, holdersOf, loadOver } from '.';
import { ARENAS } from './arenas';
import { inSight } from './beam';
import { cutOff, DRY, explore, groundsOf, layoutsOf, odds } from './explore';
import { run, setup } from './fixtures';
import { inFrost } from './ice';
import type { State } from './state';
import { terrainOf } from './terrain';
import { BODY_HALF, TILE, TUNING } from './tuning';

describe.each(ARENAS)('$id', ({ id, event }) => {
  it('starts everybody on a floor, in every layout, and keeps them there through the countdown', () => {
    for (let seed = 0; seed < 60; seed++) {
      const round = createRound(setup(event, id, seed)) as State;
      for (const { position } of round.players) {
        expect(floorUnder(round, position)?.gap, `seed ${seed} at ${position.x}`).toBeLessThan(5);
        expect(terrainOf(round).overlapsBox(position, BODY_HALF)).toBe(false);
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

describe.each(ARENAS.filter(({ event }) => event !== 'dry'))('getting around $id', ({ id }) => {
  it('takes jumps and hooks to every floor and back', () => {
    for (const round of layoutsOf(id)) {
      expect(cutOff(round, 120).map(({ left, y }) => `${left / TILE}, ${y / TILE}`)).toEqual([]);
    }
  }, 30_000);
});

it.each(ARENAS.map(({ id }) => id))('hangs every lamp of %s where one jump is enough to hook it', id => {
  const jump = TUNING.groundJumpImpulse ** 2 / TUNING.gravity / 2;
  for (const round of layoutsOf(id)) {
    const grounds = groundsOf(round);
    for (const { kind, x, y, width, height } of round.blocks) {
      if (kind !== 'anchor') continue;
      const near = Math.min(...grounds.filter(ground => ground.y > y).map(({ left, right, y: floor }) => Math.hypot(
        Math.max(0, left - x - width, x - right), Math.max(0, floor - 14 - jump - y - height),
      )));
      expect(near, `${x / TILE}, ${y / TILE}`).toBeLessThan(TUNING.hookLength - 40);
    }
  }
});

describe.each(DRY)('getting around %s', id => {
  // The other way round is the same arena in a mirror.
  const shape = ({ blocks }: State) => blocks.map(({ kind, x, y, width }) => `${kind} ${y} ${Math.abs(x + width / 2 - 960)}`).sort().join();
  const layouts = layoutsOf(id).filter((round, i, all) => all.findIndex(other => shape(other) === shape(round)) === i);

  it('stands mostly on floor that stays, with some that breaks', () => {
    for (const { blocks } of layouts) {
      const area = (...kinds: string[]) => blocks.filter(({ kind }) => kinds.includes(kind)).reduce((sum, { width, height }) => sum + width * height, 0);
      const share = area('brittle') / area('brittle', 'solid', 'raft');
      expect(share).toBeGreaterThan(0.1);
      expect(share).toBeLessThan(0.35);
    }
  });

  it('takes jumps and hooks to every floor and back', () => {
    expect(layouts.length).toBeGreaterThan(1);
    for (const round of layouts) {
      const lost = cutOff(round, 120).map(({ left, y }) => `${left / TILE}, ${y / TILE}`);
      expect(lost, `${round.blocks.length} blocks`).toEqual([]);
    }
  }, 30_000);

  it('leaves a way back from off the side', () => {
    for (const round of layouts) {
      const grounds = groundsOf(round);
      const tries = [-1, 1].flatMap(side => {
        const saves = [300, 500, 700].map(y => odds(round, { x: 960 + side * 1160, y }, { x: side * 250, y: 60 }, grounds, 60));
        expect(Math.max(...saves), `${round.blocks.length} blocks, side ${side}`).toBeGreaterThan(0);
        return saves;
      });
      expect(tries.reduce((sum, share) => sum + share, 0) / tries.length, `${round.blocks.length} blocks`).toBeGreaterThan(0.05);
    }
  }, 30_000);

  it('can still save you just above the water, nearly everywhere', () => {
    for (const layout of layouts) {
      // Nobody hooks out of frost, which is what it is for. The floors around it still have to allow it.
      const round = { ...structuredClone(layout), frost: [] };
      const grounds = groundsOf(round);
      // Nobody falls through permanent floor, so there is no open water right below it.
      const open = Array.from({ length: 29 }, (_, i) => (i * 2 + 1.5) * TILE)
        .filter(x => !round.blocks.some(block => Math.abs(block.x + block.width / 2 - x) < block.width / 2 + 16 && block.y > (block.kind === 'solid' ? 640 : 780)));
      const saved = open.filter(x => explore(round, () => ({ x, y: 880 }), grounds, 'hook', 60, { x: 0, y: 450 }, 1).reached.size);
      expect(saved.length / open.length, `${round.blocks.length} blocks`).toBeGreaterThan(0.8);
    }
  });
});

describe('Bamboo Grove', () => {
  const layouts = layoutsOf('grove');

  it('hides everybody from everybody at the start', () => {
    expect(new Set(layouts.map(({ blocks }) => blocks.length)).size).toBe(3);
    for (const round of layouts) {
      const seen = round.spawns.flatMap((a, i) => round.spawns.slice(i + 1).filter(b => inSight(round, a, b)).map(b => [a, b]));
      expect(seen).toEqual([]);
    }
  });

  // The other way round is the same in a mirror.
  const shapes = layouts.filter(({ blocks }, i) => layouts.findIndex(other => other.blocks.length === blocks.length) === i);
  const lost = (round: State) => cutOff(round, 200).map(({ left, y }) => `${left / TILE}, ${y / TILE}`);

  it.each(shapes.map((round, i) => ({ i, round })))('takes jumps and hooks to every floor of layout $i and back', ({ round }) => {
    expect(lost(round)).toEqual([]);
  }, 30_000);

  it.each(shapes.map((round, i) => ({ i, round })))('still does in layout $i with all the bamboo gone, and has floor to fight on', ({ round }) => {
    const bare = { ...structuredClone(round), blocks: round.blocks.filter(({ kind }) => kind !== 'brittle') };
    expect(lost(bare)).toEqual([]);
    expect(groundsOf(bare).reduce((sum, { left, right }) => sum + right - left, 0) / TILE).toBeGreaterThan(75);
  }, 30_000);

  it('hangs nothing over a start, and holds up everything it hangs', () => {
    for (const round of layouts) {
      for (const spot of round.spawns) expect(loadOver(round, spot)).toBeUndefined();
      const loads = new Set(round.blocks.flatMap(({ load }) => load ?? []));
      expect(loads.size).toBeGreaterThan(20);
      for (const load of loads) expect(holdersOf(round, load).length, `${load}`).toBeGreaterThan(0);
    }
  });

  it('keeps three tiles between stones, and lets crates in under the canopy', () => {
    for (const { blocks, crateSpots } of layouts) {
      const stones = blocks.filter(({ kind }) => kind === 'solid');
      for (const a of stones) {
        for (const b of stones) {
          const across = Math.max(a.x - b.x - b.width, b.x - a.x - a.width);
          const down = Math.max(a.y - b.y - b.height, b.y - a.y - a.height);
          // Side by side, or one over the other.
          const gap = across < 0 ? down : down < 0 ? across : 0;
          expect(gap <= 0 || gap >= 3 * TILE, `${a.x},${a.y} ${b.x},${b.y}`).toBe(true);
        }
      }
      for (const x of crateSpots) expect(blocks.some(block => block.y < 3 * TILE && block.y > 0 && Math.abs(block.x + block.width / 2 - x) < block.width / 2 + 20 && block.kind === 'brittle')).toBe(false);
    }
  });
});

it('keeps frost off the floors: nobody freezes just by standing or walking somewhere', () => {
  let zones = 0;
  for (const { id } of ARENAS) {
    for (const round of layoutsOf(id)) {
      zones += round.frost.length;
      for (const { left, right, y } of groundsOf(round)) {
        for (let x = left; x <= right; x += 8) expect(inFrost(round, { x, y: y - BODY_HALF.y }), `${id} ${x}, ${y}`).toBe(false);
      }
      for (const spot of round.spawns) expect(inFrost(round, spot)).toBe(false);
    }
  }
  expect(zones).toBeGreaterThan(0);
});
