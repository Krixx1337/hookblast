import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { ARENAS, createRound, step } from '.';
import { check, setup } from './fixtures';
import { physicsAt } from './physics';
import type { State } from './state';
import { LOW_GRAVITY } from './tuning';
import type { BotId, EventId, WeaponId } from './types';
import { WEAPONS } from './weapons';

const BOTS: readonly BotId[] = ['pip', 'zest', 'mochi', 'taffy'];

/** Bots play these events on every map. One test file for each slow event, as files run side by side and what is in them doesn't. */
export const playEverywhere = (events: readonly EventId[], arenas = ARENAS) => describe.each(events)('%s', event => {
  it.each(arenas)('plays on $id', ({ id }) => {
    const round = createRound({ ...setup(event, id, 5), drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) as State;
    while (!round.over && round.tick < 900) {
      step(round, []);
      check(round);
    }
  }, 20_000);

  it.each(arenas)('gets light for a while on $id', ({ id }) => {
    // Shorten the schedule so long rounds see two full spells.
    const spells = { change: LOW_GRAVITY, first: [10, 0], gap: [20, 0], lasts: 200 } as const;
    const round = createRound({ ...setup(event, id, 6), rules: { spells }, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) as State;
    const usual = structuredClone(round.physics);
    const spot = vec();
    const warning = 120;
    const firstLight = round.startsAt + spells.first[0] + warning;
    const period = spells.lasts + spells.gap[0] + warning;
    while (!round.over && round.tick < 840) {
      step(round, []);
      check(round);
      const elapsed = round.tick - firstLight;
      const light = elapsed >= 0 && elapsed % period < spells.lasts;
      const gravity = light ? LOW_GRAVITY.move.gravity : usual.move.gravity;
      expect(physicsAt(round, spot).move.gravity, `tick ${round.tick}`).toBe(gravity);
    }
    expect(round.tick).toBeGreaterThanOrEqual(firstLight);
    expect(round.physics).toEqual(usual);
  }, 20_000);

  it.each(Object.keys(WEAPONS) as WeaponId[])('goes on when every %s freezes', weapon => {
    const rules = { loadout: [{ weapon, mod: 'freeze' }], endless: true, crates: false } as const;
    const round = createRound({ ...setup(event, 'icebox', 7), rules, drivers: BOTS.map(bot => ({ kind: 'bot', bot })) }) as State;
    while (!round.over && round.tick < 900) {
      step(round, []);
      check(round);
      for (const { ice, out, caught } of round.players) if (ice && out?.tick !== round.tick) expect(out ?? caught).toBeUndefined();
    }
  }, 20_000);
});
