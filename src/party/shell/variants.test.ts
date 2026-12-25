import { describe, expect, it } from 'vitest';
import { createRound } from '../sim';
import { setup } from '../sim/fixtures';
import { changed, PARTY } from '../sim/physics';
import { kitOf, physicsOf, problemWith, rulesOf, sameKit } from '../sim/rules';
import type { State } from '../sim/state';
import { DRY_HAMMER, HITS } from '../sim/tuning';
import { createMatch, MODES, type Turns } from './match';
import { random } from './random';
import {
  AXIS, BLOCKER_RULES, BONK_RULES, cardOf, CAKE_RULES, cardsFor, dealVariant, DUOS_RULES, JOUST_RULES, KICKER_RULES, MAYHEM_RULES, METEOR_RULES, MOON_RULES,
  RICOCHET_RULES, VARIANTS, VORTEX_RULES, type CardId, type VariantMode,
} from './variants';

describe('round variants', () => {
  it.each(MODES)('deals every %s card before any repeat, and never the same kind twice in a row', (mode) => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const turns: Turns = {};
      const match = createMatch(mode, seed, undefined, turns);
      expect(match.next().variant).toBeUndefined();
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

describe('expanded surprise cards and new mode recipes', () => {
  const NEW_MODES = [
    ['joust', JOUST_RULES],
    ['ricochet', RICOCHET_RULES],
    ['moon', MOON_RULES],
    ['duos', DUOS_RULES],
    ['mayhem', MAYHEM_RULES],
    ['meteor', METEOR_RULES],
    ['kicker', KICKER_RULES],
    ['vortex', VORTEX_RULES],
    ['blocker', BLOCKER_RULES],
  ] as const;

  it('defines all 46 surprise cards with valid physics and spell changes', () => {
    const ids = Object.keys(AXIS) as CardId[];
    expect(ids).toHaveLength(46);
    for (const id of ids) {
      const { rules } = cardOf(id);
      if (rules?.physics) expect(() => changed(PARTY, rules.physics!), id).not.toThrow();
      if (rules?.spells) expect(() => changed(PARTY, rules.spells!.change), id).not.toThrow();
    }
  });

  it.each(NEW_MODES)('validates %s base rules and deck balance', (name, base) => {
    const mode = name as VariantMode;
    expect(problemWith('dry', base)).toBeUndefined();
    expect(() => physicsOf({ event: 'dry', rules: base })).not.toThrow();

    const deck = VARIANTS[mode];
    const names = deck.map((id) => cardOf(id).name);
    expect(new Set(names).size).toBe(names.length);

    const counts = { loadout: 0, crates: 0, world: 0 };
    for (const id of deck) counts[AXIS[id]] += 1;
    for (const [axis, count] of Object.entries(counts)) {
      expect(count, `${mode} ${axis}`).toBeLessThanOrEqual(Math.floor(deck.length / 2));
    }

    const cards = cardsFor(mode, 'dry', base);
    expect(cards.map(({ id }) => id)).toEqual(deck);
    for (const { id, rules: changes, twist } of cards) {
      expect(problemWith('dry', changes ?? {}), `${mode}:${id}`).toBeUndefined();
      expect(() => physicsOf({ event: 'dry', rules: changes }), `${mode}:${id}`).not.toThrow();
      expect(
        twist !== undefined || JSON.stringify(rulesOf({ event: 'dry', rules: changes })) !== JSON.stringify(rulesOf({ event: 'dry', rules: base })) || changes?.physics !== undefined,
        `${mode}:${id}`,
      ).toBe(true);
      const { crates, deal, loadout } = rulesOf({ event: 'dry', rules: changes });
      if (AXIS[id] === 'crates') expect(crates, `${mode}:${id}`).toBeDefined();
      if (!crates) continue;
      if (deal === 'same') for (const own of loadout) expect(crates.pool.some((entry) => !sameKit(kitOf(entry), kitOf(own))), `${mode}:${id}`).toBe(true);
    }

    for (let seed = 1; seed <= 20; seed += 1) {
      const turns: Turns = {};
      const next = random(seed);
      const dealt: CardId[] = [];
      for (let round = 0; round < deck.length * 3; round += 1) {
        const { variant } = dealVariant(mode, 'dry', base, turns, next);
        dealt.push(deck.find((id) => cardOf(id).name === variant!.name)!);
      }
      dealt.slice(1).forEach((id, at) => expect(id).not.toBe(dealt[at]));
      const kinds = dealt.map((id) => AXIS[id]);
      expect(kinds.slice(1).filter((kind, at) => kind === kinds[at]), `${mode} seed ${seed}`).toEqual([]);
    }
  });
});
