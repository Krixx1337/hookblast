import { describe, expect, it } from 'vitest';
import { createRound } from '../sim';
import { setup } from '../sim/fixtures';
import { kitOf, physicsOf, problemWith, rulesOf, sameKit } from '../sim/rules';
import type { State } from '../sim/state';
import { DRY_HAMMER, HITS } from '../sim/tuning';
import { createMatch, MODES, type Turns } from './match';
import { random } from './random';
import { AXIS, BONK_RULES, cardOf, CAKE_RULES, cardsFor, dealVariant, NEVER_PLAIN, VARIANTS, type CardId } from './variants';

describe('round variants', () => {
  it.each(MODES)('deals every %s card before any repeat, and never the same kind twice in a row', (mode) => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const turns: Turns = {};
      const match = createMatch(mode, seed, undefined, turns);
      if (!NEVER_PLAIN.includes(mode)) expect(match.next().variant).toBeUndefined();
      const dealt: CardId[] = [];
      for (let deck = 0; deck < 3; deck += 1) {
        const seen = VARIANTS[mode].map(() => {
          const { name } = match.next().variant!;
          return VARIANTS[mode].find((id) => cardOf(id).name === name)!;
        });
        expect([...seen].sort()).toEqual([...VARIANTS[mode]].sort());
        dealt.push(...seen);
      }
      dealt.slice(1).forEach((id, at) => expect(id).not.toBe(dealt[at]));
      const kinds = dealt.map((id) => AXIS[id]);
      expect(kinds.slice(1).filter((kind, at) => kind === kinds[at]), `seed ${seed}`).toEqual([]);
    }
  });

  it.each(MODES)('has no nonsense in the %s deck', (mode) => {
    const names = VARIANTS[mode].map((id) => cardOf(id).name);
    expect(new Set(names).size).toBe(names.length);
    const match = createMatch(mode, 7, undefined, {}, false);
    const fixtures = Array.from({ length: 16 }, () => match.next());
    const { event, rules: base } = fixtures[0];
    const cards = cardsFor(mode, event, base);
    // Whatever goes against the rules of the mode is left out without a word.
    expect(cards.map(({ id }) => id)).toEqual(VARIANTS[mode]);
    for (const { id, rules: changes, twist } of cards) {
      expect(problemWith(event, changes ?? {}), id).toBeUndefined();
      expect(twist !== undefined || JSON.stringify(rulesOf({ event, rules: changes })) !== JSON.stringify(rulesOf({ event, rules: base })) || changes?.physics !== undefined, id).toBe(true);
      const { crates, deal, loadout } = rulesOf({ event, rules: changes });
      if (AXIS[id] === 'crates') expect(crates, id).toBeDefined();
      if (!crates) continue;
      if (deal === 'same') for (const own of loadout) expect(crates.pool.some((entry) => !sameKit(kitOf(entry), kitOf(own))), id).toBe(true);
      for (const arena of new Set(fixtures.map(({ arena }) => arena))) expect((createRound({ ...setup(event, arena), rules: changes }) as State).crateSpots.length, `${id} on ${arena}`).toBeGreaterThan(0);
    }
  });

  it('uses the saved order across matches and drops retired cards', () => {
    const turns: Turns = { 'variant:dry': ['bounty', 'retired-card', 'hammers'] };
    const first = createMatch('dry', 5, undefined, turns);
    expect(first.next().variant).toBeUndefined();
    expect(first.next()).toMatchObject({ twist: 'bounty', variant: { name: 'Bounty' } });
    const saved: Turns = JSON.parse(JSON.stringify(turns));
    const second = createMatch('dry', 3, undefined, saved);
    expect(second.next().variant).toBeUndefined();
    expect(second.next()).toMatchObject({ variant: { name: 'Hammer Time' }, rules: { loadout: ['hammer'], endless: true, crates: false } });
    expect(saved['variant:dry']).not.toContain('retired-card');
  });

  it('ignores saved variants that conflict with the rules of the mode', () => {
    const turns: Turns = { 'variant:dry': ['crates', 'moon'] };
    const card = dealVariant('dry', 'dry', { hurt: false }, turns, random(3));
    expect(card.variant?.name).toBe('Moon Bounce');
    expect(card.rules).toMatchObject({ hurt: false });
    expect(turns['variant:dry']).not.toContain('crates');
  });

  it.each(['dry', 'cake', 'volley', 'fuse', 'boomerang'] as const)('keeps the usual %s crates in Crate Rain', (mode) => {
    const match = createMatch(mode, 1, undefined, { [`variant:${mode}`]: ['crates'] });
    const plain = rulesOf(match.next());
    const fixture = match.next();
    const varied = rulesOf(fixture);
    expect(fixture.variant?.name).toBe('Crate Rain');
    expect(plain.crates).toBeDefined();
    expect(varied.crates).toEqual({ ...plain.crates, most: 2, first: [11, 0], gap: [130, 0] });
    expect(varied.loadout).toEqual(plain.loadout);
  });

  it('deals one freeze grenade per crate without changing the starting grenades', () => {
    const match = createMatch('dry', 1, undefined, { 'variant:dry': ['ice-crates'] });
    match.next();
    const rules = rulesOf(match.next());
    expect(rules.loadout).toEqual(['grenade']);
    expect(rules.crates).toMatchObject({ pool: [{ weapon: 'grenade', mod: 'freeze' }], shots: 1 });
  });
});

it.each([['Layer Cake', CAKE_RULES], ['Bonk & Freeze', BONK_RULES]])('%s has the usual grenades, and the hammer of Last One Dry', (_, rules) => {
  expect(physicsOf({ event: 'dry', rules }).hits).toMatchObject({ grenade: HITS.grenade, hammer: DRY_HAMMER });
});
