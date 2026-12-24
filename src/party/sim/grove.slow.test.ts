import { describe, expect, it } from 'vitest';
import { holdersOf, loadOver } from '.';
import { inSight } from './beam';
import { cutOff, groundsOf, layoutsOf } from './explore';
import type { State } from './state';
import { TILE } from './tuning';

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
