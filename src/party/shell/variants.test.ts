import { describe, expect, it } from 'vitest';
import { kitOf, problemWith, rulesOf, sameKit } from '../sim/rules';
import { createMatch, MODES, type Turns } from './match';
import { random } from './random';
import { dealVariant, VARIANTS } from './variants';

describe('round variants', () => {
  it.each(MODES)('deals every %s variant before any repeat', (mode) => {
    const match = createMatch(mode, 7);
    const first = match.next();
    expect(first.variant).toBeUndefined();
    const names = VARIANTS[mode].map(({ name }) => name).sort();
    expect(new Set(names).size).toBeGreaterThanOrEqual(3);
    let previous: string | undefined;
    for (let deck = 0; deck < 3; deck += 1) {
      const seen = names.map(() => {
        const fixture = match.next();
        const name = fixture.variant?.name;
        expect(name).not.toBe(previous);
        expect(problemWith(fixture.event, fixture.rules ?? {}), name).toBeUndefined();
        previous = name;
        return name;
      });
      expect(seen.sort()).toEqual(names);
    }
  });

  it.each(MODES)('never fills the crates of a %s round with only what everyone has', (mode) => {
    const match = createMatch(mode, 7);
    for (let round = 0; round <= VARIANTS[mode].length; round += 1) {
      const fixture = match.next();
      const rules = rulesOf(fixture);
      if (rules.crates) expect(rules.crates.weapons.some((entry) => !sameKit(kitOf(entry), rules)), fixture.variant?.name).toBe(true);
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
    expect(second.next()).toMatchObject({ variant: { name: 'Hammer Time' }, rules: { weapon: 'hammer', endless: true, crates: undefined } });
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
    expect(varied.weapon).toBe(plain.weapon);
  });

  it('deals one freeze grenade per crate without changing the starting grenades', () => {
    const match = createMatch('dry', 1, undefined, { 'variant:dry': ['ice-crates'] });
    match.next();
    const rules = rulesOf(match.next());
    expect(rules.weapon).toBe('grenade');
    expect(rules.mod).toBeUndefined();
    expect(rules.crates).toMatchObject({ weapons: [{ weapon: 'grenade', mod: 'freeze' }], shots: 1 });
  });

  it('resolves one-hit boomerangs into normal round rules', () => {
    const match = createMatch('dry', 1, undefined, { 'variant:dry': ['one-hit'] });
    match.next();
    const fixture = match.next();
    expect(fixture.twist).toBeUndefined();
    expect(rulesOf(fixture)).toMatchObject({ weapon: 'boomerang', endless: true, strike: 'out', crates: undefined });
  });
});
