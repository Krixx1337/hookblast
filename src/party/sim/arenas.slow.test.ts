import { describe, expect, it } from 'vitest';
import { createRound, floorUnder } from '.';
import { ARENAS } from './arenas';
import { cutOff, DRY, explore, groundsOf, layoutsOf, odds } from './explore';
import { run, setup } from './fixtures';
import { inFrost } from './ice';
import type { ArenaId } from './types';
import type { State } from './state';
import { terrainOf } from './terrain';
import { BODY_HALF, CRATE, TILE, TUNING } from './tuning';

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

it.each(['court', 'pitch', 'range', 'canvas'] as const)('drops as many crates on one side of %s as on the other, onto a floor', id => {
  const [round] = layoutsOf(id);
  expect(round.crateSpots.length).toBeGreaterThan(1);
  expect(round.crateSpots.map(x => round.size.width - x).sort()).toEqual([...round.crateSpots].sort());
  for (const x of round.crateSpots) expect(floorUnder(round, { x, y: 120 }), `${x}`).toBeDefined();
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

/** Rooms with nothing but frost around them, so their floors may end in it. */
const FREEZE_ROOMS: readonly ArenaId[] = ['blocker', 'lanterns', 'coldstore'];

/** Not the roof or the floor far below, as those are in the frost. */
const floorsIn = (round: State) => groundsOf(round).filter(({ left, right, y }) => !inFrost(round, { x: (left + right) / 2, y: y - BODY_HALF.y }));

describe.each(FREEZE_ROOMS)('the room of %s', id => {
  it('takes jumps and hooks to every floor in it and back', () => {
    for (const round of layoutsOf(id)) {
      expect(floorsIn(round).length).toBeGreaterThan(1);
      expect(cutOff(round, 120, floorsIn(round)).map(({ left, y }) => `${left / TILE}, ${y / TILE}`)).toEqual([]);
    }
  }, 30_000);

  it('drops crates through the gaps in the roof, onto a floor in the room', () => {
    for (const round of layoutsOf(id)) {
      const floors = floorsIn(round);
      expect(round.crateSpots.length).toBeGreaterThan(1);
      for (const x of round.crateSpots) {
        const under = round.blocks.filter(block => block.x < x + CRATE.radius && block.x + block.width > x - CRATE.radius);
        const top = Math.min(...under.map(({ y }) => y));
        expect(floors.some(({ left, right, y }) => y === top && left < x && right > x), `${x / TILE}`).toBe(true);
      }
    }
  });

  it('has air over all of its floors but their ends', () => {
    for (const round of layoutsOf(id)) {
      for (const { left, right, y } of floorsIn(round)) {
        for (let x = left + 2 * TILE; x <= right - 2 * TILE; x += 8) expect(inFrost(round, { x, y: y - BODY_HALF.y }), `${x}, ${y}`).toBe(false);
      }
    }
  });
});

it.each(FREEZE_ROOMS)('has nothing but frost around the room on %s, never less than 2 × 2 tiles of it, and a floor far below', id => {
  for (const round of layoutsOf(id)) {
    const { width, height } = round.size;
    for (const zone of round.frost) expect(Math.min(zone.width, zone.height)).toBeGreaterThanOrEqual(2 * TILE);
    for (let x = -1500; x <= width + 1500; x += TILE) {
      for (const y of [0, height, height + 500]) expect(inFrost(round, { x, y }), `${x}, ${y}`).toBe(true);
      expect(floorUnder(round, { x, y: height }), `${x}`).toBeDefined();
    }
    for (let y = 0; y <= height; y += TILE) for (const x of [0, width]) expect(inFrost(round, { x, y }), `${x}, ${y}`).toBe(true);
  }
});

it('keeps frost off the floors: nobody freezes just by standing or walking somewhere', () => {
  let zones = 0;
  for (const { id } of ARENAS) {
    for (const round of layoutsOf(id)) {
      zones += round.frost.length;
      if (!FREEZE_ROOMS.includes(id)) {
        for (const { left, right, y } of groundsOf(round)) {
          for (let x = left; x <= right; x += 8) expect(inFrost(round, { x, y: y - BODY_HALF.y }), `${id} ${x}, ${y}`).toBe(false);
        }
      }
      for (const spot of round.spawns) expect(inFrost(round, spot)).toBe(false);
    }
  }
  expect(zones).toBeGreaterThan(0);
});
