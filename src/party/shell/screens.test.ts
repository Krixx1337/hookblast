import { expect, it } from 'vitest';
import { fakeCanvas } from '../render/fakeCanvas';
import { castOf } from './cast';
import { createMatch, type Fixture, type MatchMode } from './match';
import { parseProfile } from './profile';
import { intro, result, title } from './screens';
import { EVENTS, MIXES, TWISTS } from './words';

fakeCanvas();

it('links to Classic and the source from the title', () => {
  const [me, ...others] = castOf([]);
  const html = title(me, others, parseProfile({}).stats);
  expect(html.match(/href="[^"]+"/g)).toEqual(['href="/classic.html"', 'href="https://github.com/Krixx1337/hookblast"']);
});

const card = (mode: MatchMode, extra: Partial<Fixture> = {}, first = true) => intro({ ...createMatch(mode, 7).next(), ...extra }, castOf([]), [0, 0, 0, 0], first);

it('introduces a mixed mode by its own name and goal, and any other by its event’s', () => {
  const { name, goal } = MIXES.boomerang;
  expect(card('boomerang')).toContain(name);
  expect(card('boomerang')).toContain(goal);
  expect(card('boomerang')).not.toContain(EVENTS.dry.goal);
  expect(card('dry')).toContain(EVENTS.dry.goal);
  expect(card('cake')).toContain(MIXES.cake.name);
});

it('calls a decider a showdown in every mode', () => {
  const html = card('boomerang', { decider: [0, 1] });
  expect(html).toContain('Showdown!');
  expect(html).not.toContain(MIXES.boomerang.goal);
});

it('names the change on later rounds and keeps the badge on legacy twists', () => {
  const variant = { name: 'One Hit', line: 'A clean hit takes you out.' };
  const changed = card('dry', { variant }, false);
  expect(changed).toContain(`<b>★ ${variant.name}</b><span>${variant.line}</span>`);
  expect(changed).not.toContain(EVENTS.dry.goal);
  expect(card('dry')).not.toContain('variant-badge');
  expect(card('dry', { twist: 'moon' })).toContain(`<b>★ ${TWISTS.moon.name}</b><span>${TWISTS.moon.line}</span>`);
});

it('marks scorers separately from tied match leaders and shows the bounty bonus', () => {
  const html = result('Photo finish!', '', castOf([]), [1, 4, 3, 0], [3, 4, 4, 0]);
  expect(html.match(/class="lane gained"/g)).toHaveLength(2);
  expect(html.match(/class="lead-crown"/g)).toHaveLength(2);
  expect(html).toContain('<small>+2</small>3');
  expect(html).toContain('--from:0.2;--to:0.6');
  expect(html).toContain('First to 5');
});

it('leaves a scoreless draw unmarked and stops swimmers at the finish line', () => {
  const zero = [0, 0, 0, 0];
  const draw = result('Draw', '', castOf([]), zero, zero);
  expect(draw).not.toContain('lead-crown');
  expect(draw).not.toContain('lane gained');
  const win = result('Winner', '', castOf([]), [4, 0, 0, 0], [6, 0, 0, 0]);
  expect(win).toContain('--from:0.8;--to:1"');
  expect(win).toContain('<small>+2</small>6');
});
