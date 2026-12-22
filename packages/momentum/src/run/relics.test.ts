import { describe, expect, it } from 'vitest';
import { DEFAULT_MODS, type Mods } from '../heist-types';
import { drawOffers, type OfferRequest } from './offers';
import { COMBOS, combosWith, RELICS, relicById } from './relics';

const ALL = RELICS.map(({ id }) => id);
const SEEDS = 3000;

function draw(changes: Partial<OfferRequest>) {
  return drawOffers({
    seed: 1, depth: 0, rerolls: 0, pool: ALL, owned: [], weapons: ['grenade', 'vortex'], maxHearts: 3, shown: [], ...changes,
  });
}

function modsOf(...ids: readonly string[]): Mods {
  const mods = { ...DEFAULT_MODS };
  for (const id of ids) relicById(id)?.apply(mods);
  return mods;
}

function legendaryShare(depth: number): number {
  let legendary = 0;
  for (let seed = 0; seed < SEEDS; seed += 1) {
    legendary += draw({ seed, depth }).filter(({ rarity }) => rarity === 'legendary').length;
  }
  return legendary / (SEEDS * 3);
}

describe('relics', () => {
  it('have unique ids and names and each change a rule', () => {
    expect(new Set(ALL).size).toBe(RELICS.length);
    expect(new Set(RELICS.map(({ name }) => name)).size).toBe(RELICS.length);
    expect(RELICS.length).toBeGreaterThanOrEqual(26);
    for (const relic of RELICS) {
      if (relic.hearts === undefined) expect(modsOf(relic.id), relic.id).not.toEqual(DEFAULT_MODS);
    }
  });

  it('mean the same in any order', () => {
    const forward = modsOf(...ALL);
    const backward = modsOf(...[...ALL].reverse());
    for (const key of Object.keys(forward) as (keyof Mods)[]) {
      if (typeof forward[key] === 'number') expect(backward[key]).toBeCloseTo(forward[key]);
      else expect(backward[key]).toBe(forward[key]);
    }
  });

  it('every combo is two real relics whose changes both survive', () => {
    expect(COMBOS.length).toBeGreaterThanOrEqual(5);
    for (const { name, relics: [first, second] } of COMBOS) {
      expect(relicById(first) && relicById(second), name).toBeTruthy();
      const both = modsOf(first, second);
      for (const id of [first, second]) expect(both, name).not.toEqual(modsOf(id));
    }
    expect(combosWith('volatile', ['live-wire', 'magpie']).map(({ name }) => name)).toEqual(['Dominoes']);
    expect(combosWith('volatile', ['magpie'])).toEqual([]);
  });
});

describe('offers', () => {
  it('are three different allowed relics with at most one curse, on every seed', () => {
    const owned = ['meteor', 'spare-air', 'low-gear'];
    for (let seed = 0; seed < SEEDS; seed += 1) {
      const offers = draw({ seed, depth: seed % 6, owned, weapons: ['shotgun'] });
      const ids = offers.map(({ id }) => id);
      expect(new Set(ids).size).toBe(3);
      expect(ids).not.toContain('meteor');
      expect(ids).not.toContain('low-gear');
      expect(offers.every(({ needs }) => needs === undefined)).toBe(true);
      expect(offers.filter(({ cursed }) => cursed).length).toBeLessThanOrEqual(1);
    }
  });

  it('show every relic sooner or later, stackable ones even when owned', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed += 1) {
      for (const { id } of draw({ seed, depth: 3, owned: ['thick-skin', 'spare-air'] })) seen.add(id);
    }
    expect([...seen].sort()).toEqual([...ALL].sort());
  });

  it('legendaries are rare early and common late', () => {
    const early = legendaryShare(0);
    const late = legendaryShare(5);
    expect(early).toBeGreaterThan(0.002);
    expect(early).toBeLessThan(0.03);
    expect(late).toBeGreaterThan(0.08);
    expect(late).toBeLessThan(0.2);
  });

  it('stay the same for everyone except what they already own', () => {
    let kept = 0;
    for (let seed = 0; seed < SEEDS; seed += 1) {
      const plain = draw({ seed, depth: 2 }).map(({ id }) => id);
      expect(draw({ seed, depth: 2 }).map(({ id }) => id)).toEqual(plain);
      const other = draw({ seed, depth: 2, owned: ['magpie', 'echo'] }).map(({ id }) => id);
      const stillThere = plain.filter((id) => id !== 'magpie' && id !== 'echo');
      expect(other).toEqual(expect.arrayContaining(stillThere));
      kept += stillThere.length;
    }
    expect(kept).toBeGreaterThan(SEEDS * 2.5);
  });

  it('never take the last heart or go past the limit', () => {
    for (let seed = 0; seed < SEEDS; seed += 1) {
      expect(draw({ seed, maxHearts: 1 }).some(({ hearts = 0 }) => hearts < 0)).toBe(false);
      expect(draw({ seed, maxHearts: 6 }).some(({ hearts = 0 }) => hearts > 0)).toBe(false);
    }
  });

  it('a small pool runs dry gracefully', () => {
    expect(draw({ pool: ['meteor', 'glass-cannon', 'blood-money'] })).toHaveLength(3);
    expect(draw({ pool: ['meteor'], shown: ['meteor'] }).map(({ id }) => id)).toEqual(['meteor']);
    expect(draw({ pool: [] })).toEqual([]);
  });
});
