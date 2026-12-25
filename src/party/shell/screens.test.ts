import { expect, it } from 'vitest';
import { fakeCanvas } from '../render/fakeCanvas';
import { castOf } from './cast';
import { createMatch, POINTS_TO_WIN, type Fixture, type MatchMode } from './match';
import { portrait } from './portrait';
import { parseProfile } from './profile';
import { resultCues, ringStack, takeDue } from './ringStack';
import { intro, modes, title } from './screens';
import { EVENTS, MIXES, MODES as MODE_CARDS, TWISTS } from './words';

fakeCanvas();

it('links to Classic and the source from the title', () => {
  const [me, ...others] = castOf([]);
  const html = title(me, others, parseProfile({}).stats);
  expect(html.match(/href="[^"]+"/g)).toEqual(['href="/classic.html"', 'href="https://github.com/Krixx1337/hookblast"']);
});

const card = (mode: MatchMode, extra: Partial<Fixture> = {}, first = true) => intro({ ...createMatch(mode, 7).next(), ...extra }, castOf([]), { points: [0, 0, 0, 0], target: POINTS_TO_WIN }, first);

it('introduces a mixed mode by its own name and goal, and any other by its event’s', () => {
  const { name, goal } = MIXES.boomerang;
  expect(card('boomerang')).toContain(name);
  expect(card('boomerang')).toContain(goal);
  expect(card('boomerang')).not.toContain(EVENTS.dry.goal);
  expect(card('dry')).toContain(EVENTS.dry.goal);
  expect(card('cake')).toContain(MIXES.cake.name);
  for (const mix of ['joust', 'ricochet', 'moon', 'duos', 'mayhem', 'meteor', 'kicker', 'vortex', 'blocker'] as const) {
    const html = card(mix);
    expect(html).toContain(MIXES[mix].name);
    expect(html).toContain(MIXES[mix].goal);
  }
});

it('renders featured Quick Play & Playground plus all 19 modes in the mode menu', () => {
  const html = modes('joust', 'normal', []);
  expect(html.match(/data-do="start"/g)).toHaveLength(MODE_CARDS.length);
  expect(html.match(/class="card featured-card mode /g)).toHaveLength(2);
  expect(html.match(/class="card mode /g)).toHaveLength(19);
  expect(html).toContain('class="card mode joust first"');
  expect(html).toContain('class="card mode blocker "');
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

const score = (before: number[], after: number[], target = POINTS_TO_WIN) => {
  const html = ringStack('Photo finish!', 'A point each.', castOf([]), before, after, target);
  const count = (pattern: RegExp) => html.match(pattern)?.length ?? 0;
  return { html, count, rings: count(/class="hoop/g), crowns: count(/class="crown"/g), broken: count(/bunting (right )?broken/g), shaken: count(/bunting (right )?shaken/g) };
};

it('marks scorers separately from tied match leaders and shows the bounty bonus', () => {
  const { html, count, rings, crowns } = score([0, 3, 2, 0], [2, 3, 3, 0]);
  expect(count(/class="stander \w+ gained/g)).toBe(2);
  expect(rings).toBe(8);
  expect(count(/class="hoop new"/g)).toBe(3);
  expect(crowns).toBe(0);
  expect(html).toContain('aria-label="Pip: 2 points, +2 this round"');
  expect(html).toContain('aria-label="Zest: 3 points, Match point!"');
  expect(html).toContain('aria-label="First to 4"');
});

it('shows how far a shorter match goes', () => {
  const { html, count } = score([1, 0, 1, 0], [2, 0, 1, 0], 3);
  expect(html).toContain('aria-label="First to 3"');
  expect(count(/class="news"[^>]*>Match point!/g)).toBe(1);
  expect(intro(createMatch('dry', 7).next(), castOf([]), { points: [2, 0, 0, 0], target: 3 }, false)).toContain('Match point');
  expect(intro(createMatch('dry', 7).next(), castOf([]), { points: [2, 0, 0, 0], target: 4 }, false)).not.toContain('Match point');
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
  const win = score([3, 2, 3, 1], [4, 2, 3, 1]);
  expect([win.broken, win.shaken]).toEqual([2, 0]);
  expect(win.html).toContain('class="confetti"');
  expect(win.html).not.toContain('Match point!');
  const tie = score([3, 4, 3, 1], [4, 4, 3, 1]);
  expect([tie.broken, tie.shaken]).toEqual([0, 2]);
  expect(tie.count(/class="news"[^>]*>Showdown!/g)).toBe(2);
  expect(tie.html).not.toContain('Match point!');
  expect(tie.html).not.toContain('class="confetti"');
});

it.each([[[1, 0, 0, 0], [3, 0, 0, 0], 3], [[3, 0, 0, 0], [5, 0, 0, 0], 4], [[4, 0, 0, 0], [6, 0, 0, 0], 5], [[5, 9, 0, 0], [5, 10, 0, 0], 5], [[8, 0, 0, 0], [9, 0, 0, 0], 10]])('shows every point and fits the tallest stack: %j to %j of %i', (before, after, target) => {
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

it('plays each cue once when its time comes, and all of them when nothing moves', () => {
  const cues = resultCues([1, 0, 0, 0], [3, 0, 0, 0]);
  const [first, second] = [...cues];
  expect(takeDue(cues, first.at - 0.01)).toEqual([]);
  expect(takeDue(cues, first.at)).toEqual([first]);
  expect(takeDue(cues, first.at)).toEqual([]);
  expect(takeDue(cues, second.at)).toEqual([second]);
  expect(takeDue(resultCues([1, 0, 0, 0], [3, 0, 0, 0]), Infinity)).toHaveLength(2);
});

/** The classes of everybody's stack. The cast is a cat, a blob, a bunny and a candy. */
const stacks = (before: number[], after: number[], target?: number) => [...score(before, after, target).html.matchAll(/class="stander ([^"]+)"/g)].map(([, looks]) => looks.split(' '));

it('keeps long ears under the bunting before and after the landing, until their owner wins', () => {
  const bunny = (from: number, to: number, target?: number) => stacks([0, 0, from, 0], [0, 0, to, 0], target)[2];
  expect(bunny(1, 2)).not.toContain('ducking');
  expect(bunny(2, 3)).toContain('ducking');
  expect(bunny(2, 3)).not.toContain('ducked');
  expect(bunny(3, 3)).toEqual(expect.arrayContaining(['ducked', 'ducking']));
  expect(bunny(3, 4)).toContain('ducked');
  expect(bunny(3, 4)).not.toContain('ducking');
  expect(bunny(7, 8, 10)).toContain('ducking');
  expect(stacks([3, 0, 4, 0], [4, 0, 4, 0])[2]).toContain('ducking');
});

it('lets a leader who already had the crown keep it on', () => {
  expect(stacks([3, 1, 0, 0], [4, 1, 0, 0])[0]).toContain('led');
  expect(stacks([3, 3, 0, 0], [4, 3, 0, 0])[0]).not.toContain('led');
});

it('gives scorers, leaders and the rest a face each, and the sash the winners’ colours', () => {
  const cast = castOf([]);
  const { html } = score([1, 2, 3, 1], [2, 2, 3, 2]);
  const face = (id: number, mood: Parameters<typeof portrait>[1]) => portrait(cast[id].look, mood).replace(/gradient-\d+/g, '');
  const plain = html.replace(/gradient-\d+/g, '');
  const faces = [...plain.matchAll(/<i class="now">(<svg class="gummy".*?<\/svg>)<\/i>/gs)].map(([, art]) => art);
  expect(faces).toEqual([face(0, 'joy'), face(1, 'sulk'), face(2, 'scheming'), face(3, 'joy')]);
  const sash = /class="sash" style="([^"]+)"/.exec(html)![1];
  expect(sash.match(/#[0-9a-f]{6}/g)).toEqual(['#ff3f95', '#ffd829']);
});
