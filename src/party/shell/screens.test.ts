import { expect, it } from 'vitest';
import { fakeCanvas } from '../render/fakeCanvas';
import { castOf } from './cast';
import { createMatch, type Fixture, type MatchMode } from './match';
import { parseProfile } from './profile';
import { resultCues, ringStack } from './ringStack';
import { intro, title } from './screens';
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

const score = (before: number[], after: number[], target?: number) => {
  const html = ringStack('Photo finish!', 'A point each.', castOf([]), before, after, target);
  const count = (pattern: RegExp) => html.match(pattern)?.length ?? 0;
  return { html, count, rings: count(/class="hoop/g), crowns: count(/class="crown"/g), broken: count(/bunting (right )?broken/g), shaken: count(/bunting (right )?shaken/g) };
};

it('marks scorers separately from tied match leaders and shows the bounty bonus', () => {
  const { html, count, rings, crowns } = score([1, 4, 3, 0], [3, 4, 4, 0]);
  expect(count(/class="stander \w+ gained/g)).toBe(2);
  expect(rings).toBe(11);
  expect(count(/class="hoop new"/g)).toBe(3);
  expect(crowns).toBe(0);
  expect(html).toContain('aria-label="Pip: 3 points, +2 this round"');
  expect(html).toContain('aria-label="Zest: 4 points, Match point!"');
  expect(html).toContain('aria-label="First to 5"');
});

it('crowns only a leader who is alone at the top', () => {
  const { html, crowns } = score([2, 1, 0, 0], [3, 1, 0, 0]);
  expect(crowns).toBe(1);
  expect(html).toContain('Pip: 3 points, +1 this round, in the lead');
  expect(score([2, 3, 0, 0], [3, 3, 0, 0]).crowns).toBe(0);
});

it('leaves a scoreless draw unmarked and dunks everybody', () => {
  const zero = [0, 0, 0, 0];
  const { html, count, rings, crowns } = score(zero, zero);
  expect([rings, crowns]).toEqual([0, 0]);
  expect(html).not.toContain('gained');
  expect(count(/class="stander \w+ dunked"/g)).toBe(4);
  expect(html).toContain('Pip: 0 points"');
});

it('breaks the bunting for a winner, and only shakes it for a tie that needs a decider', () => {
  const win = score([4, 2, 4, 1], [5, 2, 4, 1]);
  expect([win.broken, win.shaken]).toEqual([2, 0]);
  expect(win.html).toContain('class="confetti"');
  expect(win.html).not.toContain('Match point!');
  const tie = score([4, 5, 4, 1], [5, 5, 4, 1]);
  expect([tie.broken, tie.shaken]).toEqual([0, 2]);
  expect(tie.count(/class="news"[^>]*>Showdown!/g)).toBe(2);
  expect(tie.html).not.toContain('Match point!');
  expect(tie.html).not.toContain('class="confetti"');
});

it.each([[[4, 0, 0, 0], [6, 0, 0, 0], 5], [[5, 9, 0, 0], [5, 10, 0, 0], 5], [[8, 0, 0, 0], [9, 0, 0, 0], 10]])('shows every point and fits the tallest stack: %j to %j of %i', (before, after, target) => {
  const { html, rings } = score(before, after, target);
  expect(rings).toBe(after.reduce((sum, points) => sum + points));
  const tops = [...html.matchAll(/class="hoop[^"]*" style="bottom:([\d.-]+)px;height:([\d.]+)px/g)].map(([, bottom, height]) => Number(bottom) + Number(height));
  expect(Math.max(...tops)).toBeLessThan(280);
});

it('makes a sound for each ring as it lands, or one splash', () => {
  const cues = resultCues([1, 2, 3, 0], [3, 3, 3, 0]);
  expect(cues.map(({ sound }) => sound)).toEqual(['rubber', 'rubber']);
  const { html } = score([1, 2, 3, 0], [3, 3, 3, 0]);
  for (const { at } of cues) expect(html).toContain(`--at:${at.toFixed(2)}s`);
  expect(html).toContain(`--land:${cues[1].at}s`);
  expect(resultCues([1, 0, 0, 0], [1, 0, 0, 0]).map(({ sound }) => sound)).toEqual(['splash']);
});
