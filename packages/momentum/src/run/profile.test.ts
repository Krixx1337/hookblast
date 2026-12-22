import { describe, expect, it } from 'vitest';
import type { KillSource } from '../types';
import { dailyOptions, dailySeed, dateKey, shareText } from './daily';
import { dailyStreak, newProfile, parseProfile, recordRun, setLoadout, type Profile } from './profile';
import { relicById, RELICS } from './relics';
import { PLAYER_COLORS, PLAYER_TRAILS } from './cosmetics';
import { fakeRun, PAR, type Ending } from './test-parts';
import { available, nextUnlock, UNLOCKS } from './unlocks';

function playHeist(ending: Ending = {}, options: Parameters<typeof fakeRun>[0] = {}) {
  const game = fakeRun(options);
  while (game.run.phase !== 'won' && game.run.phase !== 'lost') {
    game.finish(ending);
    game.run.choose(undefined);
  }
  return game.run;
}

function lose(ending: Ending = {}, options: Parameters<typeof fakeRun>[0] = {}) {
  return playHeist({ ...ending, outcome: 'died' }, options);
}

function kills(count: number, source: KillSource): KillSource[] {
  return Array<KillSource>(count).fill(source);
}

describe('daily', () => {
  it('uses the UTC day and gives each day its own seed', () => {
    expect(dateKey(new Date('2026-01-01T01:30:00+02:00'))).toBe('2025-12-31');
    const seeds = Array.from({ length: 366 }, (_, day) => dailySeed(dateKey(new Date(Date.UTC(2026, 0, 1 + day)))));
    expect(new Set(seeds).size).toBe(366);
    // Pinned: changing it would change dailies people have already played.
    expect(dailySeed('2026-01-01')).toMatchInlineSnapshot(`1192055011`);
  });

  it('rotates the start weapon and lets everyone draft every relic', () => {
    const weapons = Array.from({ length: 5 }, (_, day) => dailyOptions(`2026-03-0${day + 1}`).startWeapon);
    expect(weapons[0]).not.toBe(weapons[1]);
    expect(new Set(weapons).size).toBeGreaterThanOrEqual(4);
    expect(dailyOptions('2026-03-01')).toMatchObject({ mode: 'daily', heat: 1, seed: dailySeed('2026-03-01') });
    expect(dailyOptions('2026-03-01').relicPool).toHaveLength(RELICS.length);
    expect(dailyOptions('1969-12-31').startWeapon).toBeDefined();
  });

  it('shares a card without a link or spoilers', () => {
    const game = fakeRun(dailyOptions('2026-03-01'));
    game.finish({ loot: 1000, seconds: 50, hits: 0, chain: 14 });
    game.run.choose(game.run.draft?.offers[0].id);
    game.finish({ seconds: 71, chain: 2 });
    game.run.choose(undefined);
    game.finish({ outcome: 'died', seconds: 20, health: 0 });
    const text = shareText(game.run, '2026-03-01');
    expect(text.split('\n').slice(0, 4)).toEqual([
      'Hookblast Daily 2026-03-01', '💥 Got to 3/7', '🟪🟧🟥⬛⬛⬛⬛', '💎 1,644  ⛓️ 14  ⏱️ 2:21',
    ]);
    expect(text).not.toMatch(/http|www|\.com/);
    for (const { name } of game.run.relics) expect(text).not.toContain(name);
    expect(shareText(playHeist(), '2026-03-01')).toContain('🏆');
  });
});

describe('recording a run', () => {
  it('moves something forward even when abandoned mid-vault', () => {
    const game = fakeRun({ heat: 2 });
    game.play({ seconds: 20, loot: 40, chain: 6, topSpeed: 900, kills: kills(6, 'slam') });
    game.run.step({ moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false });
    const { profile, records } = recordRun(newProfile(), game.run);
    expect(profile.totals).toMatchObject({ runs: 1, wins: 0, deaths: 0, kills: 6, slamKills: 6, loot: 60, seconds: 20 });
    expect(profile.bests.heist).toMatchObject({ score: 60, chain: 6, topSpeed: 900 });
    expect(records.map(({ kind }) => kind)).toEqual(['score', 'chain', 'speed']);
  });

  it('ignores a run nobody played, and never changes the old profile', () => {
    const before = newProfile();
    expect(recordRun(before, fakeRun().run).profile).toBe(before);
    const copy = structuredClone(before);
    recordRun(before, playHeist({ loot: 500, chain: 40 }));
    expect(before).toEqual(copy);
  });

  it('counts an abandoned draft once', () => {
    const game = fakeRun();
    game.finish({ loot: 100, kills: kills(4, 'blast') });
    const { profile } = recordRun(newProfile(), game.run);
    expect(profile.totals).toMatchObject({ kills: 4, blastKills: 4, loot: 100, levelsCleared: 1 });
    expect(profile.seenRelics.every((id) => relicById(id))).toBe(true);
    expect(profile.seenRelics).toHaveLength(3);
  });

  it('keeps the best of each and reports only what was beaten', () => {
    const first = recordRun(newProfile(), playHeist({ loot: 100, seconds: 70, chain: 5 }));
    expect(first.profile.bests.heist.clearSeconds).toBe(490);
    const second = recordRun(first.profile, playHeist({ loot: 50, seconds: 65, chain: 6 }));
    expect(second.records).toEqual([
      { kind: 'chain', value: 6, previous: 5 }, { kind: 'time', value: 455, previous: 490 },
    ]);
    expect(second.profile.bests.heist).toMatchObject({ runs: 2, clearSeconds: 455, chain: 6 });
    expect(second.profile.bests.heist.score).toBe(first.profile.bests.heist.score);
    expect(second.profile.bests.rush.runs).toBe(0);
    const lost = recordRun(second.profile, lose({ seconds: 5 }));
    expect(lost.profile.bests.heist.clearSeconds).toBe(455);
  });

  it('gives rush no clear time and marks training done', () => {
    const rush = fakeRun({ mode: 'rush' });
    rush.finish({ outcome: 'time-up' });
    const after = recordRun(newProfile(), rush.run).profile;
    expect(after.bests.rush.clearSeconds).toBeUndefined();
    expect(after.totals.levelsCleared).toBe(0);
    const training = fakeRun({ mode: 'training' });
    training.finish();
    const { profile, unlocked } = recordRun(after, training.run);
    expect(profile.trainingDone).toBe(true);
    expect(unlocked.map(({ id }) => id)).toEqual(['training']);
  });
});

describe('daily history', () => {
  const played = (profile: Profile, date: string, loot = 100) =>
    recordRun(profile, lose({ loot }, { mode: 'daily' }), date).profile;

  it('counts days in a row, survives a retry and breaks on a gap', () => {
    let profile = played(newProfile(), '2026-02-27');
    profile = played(profile, '2026-02-28');
    profile = played(profile, '2026-03-01');
    profile = played(profile, '2026-03-01', 50);
    expect(profile.daily).toMatchObject({ streak: 3, bestStreak: 3, lastDate: '2026-03-01' });
    expect(profile.daily.history.at(-1)).toMatchObject({ attempts: 2, score: 100 });
    expect([dailyStreak(profile, '2026-03-02'), dailyStreak(profile, '2026-03-03')]).toEqual([3, 0]);
    expect(profile.unlocked).toContain('regular');
    profile = played(profile, '2026-03-05');
    expect(profile.daily).toMatchObject({ streak: 1, bestStreak: 3 });
    expect(played(profile, '2026-03-04').daily).toMatchObject({ streak: 1, lastDate: '2026-03-05' });
  });

  it('keeps the last 60 days', () => {
    let profile = newProfile();
    for (let day = 0; day < 70; day += 1) profile = played(profile, dateKey(new Date(Date.UTC(2026, 0, 1 + day))));
    expect(profile.daily.history).toHaveLength(60);
    expect(profile.daily.history[0].date).toBe('2026-01-11');
    expect(profile.daily.streak).toBe(70);
  });
});

describe('unlocks', () => {
  it('a new player starts with the grenade, heat 0 and 16 relics that make builds', () => {
    const own = available(newProfile());
    expect(own.weapons).toEqual(['grenade']);
    expect([own.relics.length, own.maxHeat, own.colors.length, own.trails.length]).toEqual([16, 0, 1, 1]);
  });

  it('everything can be earned, each reward by one unlock', () => {
    const everything = available({ ...newProfile(), unlocked: UNLOCKS.map(({ id }) => id) });
    expect(everything.relics).toHaveLength(RELICS.length);
    expect(everything).toMatchObject({ maxHeat: 5, colors: PLAYER_COLORS, trails: PLAYER_TRAILS });
    const rewards = UNLOCKS.flatMap(({ reward: { weapon, relics = [], heat, color, trail } }) =>
      [weapon, ...relics, heat, color, trail].filter((id) => id !== undefined));
    expect(new Set(rewards).size).toBe(rewards.length);
    for (const { gives, reward } of UNLOCKS) {
      for (const id of reward.relics ?? []) expect(gives).toContain(relicById(id)?.name);
    }
    const looks = [...PLAYER_COLORS, ...PLAYER_TRAILS].map(({ id }) => id);
    for (const { reward: { color, trail } } of UNLOCKS) {
      if (color ?? trail) expect(looks).toContain(color ?? trail);
    }
  });

  it('progress starts at 0 and stays between 0 and 1', () => {
    const rich = recordRun(newProfile(), playHeist({
      loot: 1e6, chain: 99, hits: 0, seconds: PAR, topSpeed: 2400, kills: [...kills(50, 'slam'), ...kills(50, 'throw')],
    })).profile;
    for (const { progress, id } of UNLOCKS) {
      expect(progress(newProfile()), id).toBe(0);
      expect(progress(rich), id).toBeLessThanOrEqual(1);
    }
  });

  it('cool things and losses open things once, and heats open one by one', () => {
    let result = recordRun(newProfile(), lose({ kills: kills(25, 'throw') }));
    expect(result.unlocked.map(({ id }) => id)).toEqual(['bowling-league']);
    result = recordRun(result.profile, lose());
    expect(result.unlocked).toEqual([]);
    result = recordRun(result.profile, lose());
    expect(result.unlocked.map(({ id }) => id)).toEqual(['comeback']);
    expect(available(result.profile).relics).toContain('second-wind');

    result = recordRun(result.profile, playHeist());
    expect(available(result.profile).maxHeat).toBe(1);
    result = recordRun(result.profile, playHeist({}, { heat: 1 }));
    expect(available(result.profile).maxHeat).toBe(2);
  });

  it('winning a daily at heat 1 unlocks both heat 1 and heat 2', () => {
    const { profile, unlocked } = recordRun(newProfile(), playHeist({}, dailyOptions('2026-03-01')), '2026-03-01');
    expect(unlocked.map(({ id }) => id)).toContain('heat-1');
    expect(unlocked.map(({ id }) => id)).toContain('heat-2');
    expect(available(profile).maxHeat).toBe(2);
  });

  it('nudges towards the closest one', () => {
    const { profile } = recordRun(newProfile(), lose({ kills: kills(90, 'shot') }));
    const next = nextUnlock(profile);
    expect(next?.id).toBe('gatling');
    expect(next?.progress(profile)).toBeCloseTo(0.9);
    expect(nextUnlock({ ...profile, unlocked: UNLOCKS.map(({ id }) => id) })).toBeUndefined();
  });
});

describe('saves', () => {
  const full = (): Profile => {
    const { profile } = recordRun(newProfile(), playHeist({ loot: 700, chain: 13, hits: 0, seconds: 50 }, { mode: 'daily' }), '2026-03-01');
    return setLoadout(profile, { weapon: 'vortex', trail: 'comet' });
  };

  it('survive a round trip, as text or parsed', () => {
    const profile = full();
    expect(profile.loadout).toMatchObject({ weapon: 'vortex', trail: 'comet' });
    expect(parseProfile(JSON.stringify(profile))).toEqual(profile);
    expect(parseProfile(JSON.parse(JSON.stringify(profile)))).toEqual(profile);
  });

  it.each([undefined, null, 3, 'x', '{', [], {}, { version: 99 }, { bests: 4, totals: [], daily: 'no', unlocked: {} }])(
    'turn %o into a new profile', (saved) => expect(parseProfile(saved)).toEqual(newProfile()));

  it('replace any field with junk and the rest stays', () => {
    const junk = [null, -5, 'junk', NaN, [null, {}], { a: 1 }, true];
    const spoil = (value: unknown, bad: unknown): unknown[] => {
      if (typeof value !== 'object' || value === null) return [];
      return Object.keys(value).flatMap((key) => {
        const child = (value as Record<string, unknown>)[key];
        const wrap = (changed: unknown): unknown =>
          (Array.isArray(value) ? value.map((item, index) => (String(index) === key ? changed : item)) : { ...value, [key]: changed });
        return [wrap(bad), ...spoil(child, bad).map(wrap)];
      });
    };
    let checked = 0;
    for (const bad of junk) {
      for (const saved of spoil(full(), bad)) {
        const profile = parseProfile(saved);
        expect(parseProfile(profile)).toEqual(profile);
        expect(available(profile).weapons).toContain(profile.loadout.weapon);
        recordRun(profile, lose(), '2026-03-02');
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(500);
    const spoiled = { ...full(), totals: { ...full().totals, kills: 'many' } };
    expect(parseProfile(spoiled)).toMatchObject({ totals: { kills: 0, loot: full().totals.loot }, bests: full().bests });
  });

  it('give back unlocks whose goals are already reached', () => {
    const { unlocked, ...rest } = full();
    expect(parseProfile(rest).unlocked.sort()).toEqual([...unlocked].sort());
  });

  it('refuse a loadout the player does not own', () => {
    const picks = { weapon: 'blink', heat: 3, color: 'violet', trail: 'nope' };
    expect(setLoadout(newProfile(), picks)).toEqual(newProfile());
    expect(setLoadout(newProfile(), { heat: NaN }).loadout.heat).toBe(0);
  });
});
