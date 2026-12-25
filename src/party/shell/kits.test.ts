import { expect, it } from 'vitest';
import type { Kit } from '../sim/types';
import { kitProblem } from '../sim/rules';
import { modsOf, picked, pressOf, WEAPON_IDS } from './kits';

const hurt = { hurt: true };

it('picks a weapon by its number, and its next modifier when pressed again', () => {
  let kit: Kit = { weapon: 'grenade' };
  const seen = [1, 1, 1, 1, 1, 1].map(slot => (kit = picked(kit, { slot }, hurt)!));
  expect(seen.map(({ weapon, mod }) => `${weapon} ${mod ?? 'plain'}`)).toEqual(['hammer plain', 'hammer freeze', 'hammer strong', 'hammer big', 'hammer quick', 'hammer plain']);
  expect(picked({ weapon: 'yank' }, { slot: 4 }, hurt)).toEqual({ weapon: 'yank' });
  expect(picked({ weapon: 'yank' }, { slot: 5 }, hurt)).toEqual({ weapon: 'spear' });
  expect(picked({ weapon: 'yank' }, { slot: 6 }, hurt)).toBeUndefined();
});

it('goes round in both directions with a D-pad', () => {
  expect(picked({ weapon: 'grenade', mod: 'quick' }, { weapon: -1 }, hurt)).toEqual({ weapon: 'spear' });
  expect(picked({ weapon: 'spear' }, { weapon: 1 }, hurt)).toEqual({ weapon: 'grenade' });
  expect(picked({ weapon: 'boomerang' }, { mod: -1 }, hurt)).toEqual({ weapon: 'boomerang', mod: 'bomb' });
});

it('offers only what fits, and no freezing where nobody gets hurt', () => {
  for (const weapon of WEAPON_IDS) {
    for (const mod of modsOf(weapon, hurt)) expect(kitProblem({ weapon, ...(mod && { mod }) })).toBeUndefined();
    expect(modsOf(weapon, { hurt: false })).not.toContain('freeze');
  }
});

it('knows its keys', () => {
  expect(['Digit1', 'Numpad5', 'KeyR', 'Digit7', 'Digit0', 'NumpadEnter', 'KeyA'].map(pressOf))
    .toEqual([{ slot: 0 }, { slot: 4 }, 'again', undefined, undefined, undefined, undefined]);
});
