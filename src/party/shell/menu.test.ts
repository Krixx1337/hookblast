import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ICONS } from './art';
import type { MatchMode } from './match';
import { MODES as CARDS } from './words';

/** The compiler asks for the icon of a new mode, but not for these. */

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const all = Object.keys(ICONS) as MatchMode[];

it.each(all)('%s has one card in the menu, in a colour of its own', mode => {
  expect(CARDS.filter(card => card.mode === mode)).toHaveLength(1);
  expect(css).toContain(`.mode.${mode} { --fill:`);
});

it.each(all.filter(mode => mode !== 'quick' && mode !== 'playground'))('%s has a colour for its intro', mode => {
  expect(css).toContain(`.intro.${mode} { --fill:`);
});
