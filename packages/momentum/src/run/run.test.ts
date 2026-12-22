import { describe, expect, it } from 'vitest';
import { DEFAULT_MODS } from '../heist-types';
import { GRADE_RULES, gradeFor } from './grades';
import { HEAT_RULES, heatMultiplier } from './heat';
import { RELICS } from './relics';
import { SKIP_LOOT, START_HEARTS } from './run';
import { fakeRun, INPUT, PAR, type FakeRun } from './test-parts';

/** Rerolls a rich run until `id` is offered, then takes it. */
function take(game: FakeRun, id: string): void {
  for (let tries = 0; tries < 60; tries += 1) {
    if (game.run.draft?.offers.some((offer) => offer.id === id)) return game.run.choose(id);
    expect(game.run.reroll()).toBe(true);
  }
  throw new Error(`${id} was never offered`);
}

const RICH = { loot: 1_000_000 };

describe('a heist', () => {
  it('is six vaults of growing depth and a boss, with a draft in between', () => {
    const { run, worlds, vaults, finish } = fakeRun({ heat: 2 });
    for (let index = 0; index < 6; index += 1) {
      expect([run.levelIndex, run.phase, run.draft]).toEqual([index, 'level', undefined]);
      finish();
      expect(run.phase).toBe('draft');
      expect(new Set(run.draft?.offers.map(({ id }) => id)).size).toBe(3);
      run.choose(run.draft?.offers[0].id);
    }
    expect(vaults.map(({ depth }) => depth)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(vaults.every(({ heat }) => heat === 2)).toBe(true);
    expect(run.world.level.kind).toBe('boss');
    finish();
    expect([run.phase, run.draft, run.relics.length, run.results.length]).toEqual(['won', undefined, 6, 7]);
    expect(run.levelCount).toBe(7);
    const seeds = [...vaults.map(({ seed }) => seed), ...worlds.map(({ options }) => options.seed)];
    expect(new Set(seeds).size).toBe(seeds.length);
  });

  it('hands out the last events, then never steps a finished world again', () => {
    const { run, worlds, finish } = fakeRun();
    expect(finish({ kills: ['slam'] }).map(({ type }) => type)).toEqual(['kill', 'finished']);
    expect(run.step(INPUT)).toEqual([]);
    expect(worlds[0].steps).toBe(1);
    expect(run.results).toHaveLength(1);
  });

  it('ends on death, keeping the loot but giving no bonus', () => {
    const { run, finish } = fakeRun();
    finish({ outcome: 'died', loot: 90, seconds: 10, hits: 0, chain: 30, health: 0 });
    expect([run.phase, run.score, run.draft]).toEqual(['lost', 90, undefined]);
    expect(run.results[0]).toMatchObject({ grade: 'C', bonus: 0 });
    run.choose(undefined);
    expect([run.phase, run.levelIndex]).toEqual(['lost', 0]);
  });

  it('carries hearts and found weapons on, and builds the mods again from scratch each level', () => {
    const game = fakeRun({ heat: 1 });
    game.finish({ ...RICH, health: 2, weapons: ['grenade', 'vortex'] });
    take(game, 'spare-air');
    expect(game.worlds[1].options).toMatchObject({ health: 2, maxHealth: START_HEARTS, weapons: ['grenade', 'vortex'] });
    game.finish();
    take(game, 'long-line');
    expect(game.worlds[2].options.mods).toEqual({
      ...DEFAULT_MODS, airJumps: 2, hookRange: 1.5, enemyReaction: 0.85,
    });
  });

  it.each(['rush', 'training'] as const)('%s is one level without a draft', (mode) => {
    const { run, finish } = fakeRun({ mode });
    expect(run.world.level.kind).toBe(mode);
    finish({ outcome: mode === 'rush' ? 'time-up' : 'escaped' });
    expect([run.phase, run.levelCount, run.draft]).toEqual(['won', 1, undefined]);
  });
});

describe('spending', () => {
  it('rerolls cost more each time, over the whole run, and never lower the score', () => {
    const { run, finish } = fakeRun();
    finish({ loot: 625 });
    const first = run.draft?.offers.map(({ id }) => id);
    expect(run.draft?.rerollCost).toBe(100);
    expect(run.reroll()).toBe(true);
    expect(run.draft?.offers.some(({ id }) => first?.includes(id))).toBe(false);
    expect(run.reroll()).toBe(true);
    expect([run.wallet, run.draft?.rerollCost]).toEqual([325, 300]);
    expect(run.reroll()).toBe(true);
    expect(run.reroll()).toBe(false);
    expect([run.wallet, run.score]).toEqual([25, 625]);
    run.choose(undefined);
    expect([run.wallet, run.score]).toEqual([25 + SKIP_LOOT, 625 + SKIP_LOOT]);
    finish();
    expect(run.draft?.rerollCost).toBe(400);
  });

  it('sells one heart per draft, and none at full health or on credit', () => {
    const { run, finish } = fakeRun();
    finish({ loot: 350 });
    expect([run.draft?.healCost, run.heal()]).toEqual([undefined, false]);
    run.choose(undefined);
    finish({ health: 1 });
    expect([run.draft?.healCost, run.health, run.heal()]).toEqual([250, 1, true]);
    expect([run.wallet, run.health, run.draft?.healCost, run.heal()]).toEqual([200, 2, undefined, false]);
    run.choose(undefined);
    expect(run.world.state.health).toBe(2);
    finish({ health: 1 });
    expect([run.draft?.healCost, run.heal(), run.health]).toEqual([300, true, 2]);
  });

  it('a bought heart stays bought after a reroll', () => {
    const { run, finish } = fakeRun();
    finish({ ...RICH, health: 1 });
    run.heal();
    run.reroll();
    expect([run.health, run.draft?.healCost]).toEqual([2, undefined]);
  });

  it('ignores a relic that is not on offer', () => {
    const { run, finish } = fakeRun();
    finish();
    const missing = RELICS.find(({ id }) => !run.draft?.offers.some((offer) => offer.id === id));
    run.choose(missing?.id);
    expect([run.phase, run.relics]).toEqual(['draft', []]);
  });

  it('heart relics fill what they add and never leave less than one', () => {
    const game = fakeRun();
    game.finish({ ...RICH, health: 1 });
    take(game, 'thick-skin');
    expect(game.worlds[1].options).toMatchObject({ health: 2, maxHealth: 4 });
    game.finish({ health: 4 });
    take(game, 'glass-cannon');
    expect(game.worlds[2].options).toMatchObject({ health: 3, maxHealth: 3 });
  });
});

describe('scoring', () => {
  const level = { kind: 'vault', outcome: 'escaped', parSeconds: PAR } as const;
  it.each([
    [{ seconds: PAR, hits: 0, bestChain: 8 }, 'S'],
    [{ seconds: PAR, hits: 1, bestChain: 8 }, 'A'],
    [{ seconds: PAR, hits: 3, bestChain: 0 }, 'A'],
    [{ seconds: PAR + 1, hits: 0, bestChain: 8 }, 'B'],
    [{ seconds: PAR + 1, hits: 1, bestChain: 8 }, 'B'],
    [{ seconds: PAR + 1, hits: 1, bestChain: 7 }, 'C'],
  ] as const)('%o is grade %s', (played, grade) => {
    expect(gradeFor({ ...level, ...played })).toBe(grade);
    expect(GRADE_RULES[grade]).toBeTruthy();
  });

  it('rush counts surviving instead of time', () => {
    const rush = { kind: 'rush', seconds: 500, parSeconds: 180, hits: 1, bestChain: 0 } as const;
    expect([gradeFor({ ...rush, outcome: 'time-up' }), gradeFor({ ...rush, outcome: 'died' })]).toEqual(['A', 'C']);
  });

  it('pays the bonus into the wallet and multiplies only the score by heat', () => {
    const { run, finish } = fakeRun({ heat: 2 });
    finish({ loot: 100, seconds: PAR - 10, hits: 0, chain: 10 });
    // 50 + 2 x 10 for time, 75 untouched, 5 x 10 for the chain.
    expect(run.results[0].bonus).toBe(195);
    expect([run.wallet, run.score]).toEqual([295, 443]);
  });

  it('loot relics pay on the bonus too', () => {
    const game = fakeRun();
    game.finish(RICH);
    take(game, 'blood-money');
    game.finish({ loot: 100, hits: 0 });
    expect(game.run.results[1]).toMatchObject({ loot: 100, bonus: 150 });
  });

  it('heat gets harder and pays better at every step', () => {
    expect(HEAT_RULES.map(({ heat }) => heat)).toEqual([1, 2, 3, 4, 5]);
    for (const { heat } of HEAT_RULES) expect(heatMultiplier(heat)).toBeGreaterThan(heatMultiplier(heat - 1));
    const costs = [2, 3].map((heat) => {
      const { run, finish } = fakeRun({ heat });
      finish({ health: 1 });
      return run.draft?.healCost;
    });
    expect(costs).toEqual([200, 400]);
    expect(fakeRun({ heat: 5 }).worlds[0].options.mods).toEqual({
      ...DEFAULT_MODS, enemyReaction: 0.85, hunters: 1.5, enemyHealth: 1.35, collapseSpeed: 1.25,
    });
  });
});

describe('kill tally', () => {
  const HERE = { x: 0, y: 0 };

  it('ignores crates so killsBySource matches stats.kills', () => {
    const { run, worlds } = fakeRun();
    worlds[0].next.push(
      { type: 'throw', position: HERE, bodyId: 1, direction: { x: 1, y: 0 } },
      { type: 'kill', position: HERE, bodyId: 1, kind: 'crate', source: 'terrain', speed: 900, chain: 0 },
      { type: 'kill', position: HERE, bodyId: 2, kind: 'crate', source: 'slam', speed: 800, chain: 0 },
      { type: 'kill', position: HERE, bodyId: 3, kind: 'crate', source: 'blast', speed: 0, chain: 0, weapon: 'grenade' },
      { type: 'kill', position: HERE, bodyId: 4, kind: 'drone', source: 'slam', speed: 800, chain: 1 },
    );
    run.step(INPUT);
    expect(run.killsBySource).toEqual({
      slam: 1, throw: 0, terrain: 0, blast: 0, shot: 0, lightning: 0, collapse: 0,
    });
  });

  it('counts thrown enemies dying on terrain as throw kills without miscounting unrelated terrain kills', () => {
    const { run, worlds, finish } = fakeRun();
    worlds[0].next.push(
      // Thrown drone splatting on a wall -> counts as throw.
      { type: 'throw', position: HERE, bodyId: 10, direction: { x: 1, y: 0 } },
      { type: 'kill', position: HERE, bodyId: 10, kind: 'drone', source: 'terrain', speed: 900, chain: 1 },
      // Weapon-pushed drone splatting on a wall -> stays terrain, even if it was thrown earlier.
      { type: 'throw', position: HERE, bodyId: 11, direction: { x: 1, y: 0 } },
      { type: 'kill', position: HERE, bodyId: 11, kind: 'drone', source: 'terrain', speed: 900, chain: 2, weapon: 'shotgun' },
      // Unthrown enemy knocked into a wall (e.g. TNT blast or bruiser slam) -> stays terrain.
      { type: 'kill', position: HERE, bodyId: 12, kind: 'bruiser', source: 'terrain', speed: 700, chain: 3 },
      // Thrown enemy that was re-caught before dying on terrain -> stays terrain.
      { type: 'throw', position: HERE, bodyId: 13, direction: { x: 1, y: 0 } },
      { type: 'catch', position: HERE, bodyId: 13 },
      { type: 'kill', position: HERE, bodyId: 13, kind: 'drone', source: 'terrain', speed: 700, chain: 4 },
      // Thrown enemy that survives into the next level must not taint the same bodyId in level 2.
      { type: 'throw', position: HERE, bodyId: 14, direction: { x: 1, y: 0 } },
    );
    run.step(INPUT);
    expect(run.killsBySource).toMatchObject({ throw: 1, terrain: 3 });

    finish();
    run.choose(undefined);
    worlds[1].next.push(
      { type: 'kill', position: HERE, bodyId: 14, kind: 'drone', source: 'terrain', speed: 700, chain: 1 },
    );
    run.step(INPUT);
    expect(run.killsBySource).toMatchObject({ throw: 1, terrain: 4 });
  });
});
