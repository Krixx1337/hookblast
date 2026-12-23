import { expect, it } from 'vitest';
import { fakeCanvas } from '../render/fakeCanvas';
import { castOf } from './cast';
import { createMatch, type MatchMode } from './match';
import { intro } from './screens';
import { EVENTS, MIXES } from './words';

fakeCanvas();

const card = (mode: MatchMode, extra = {}) => intro({ ...createMatch(mode, 7).next(), ...extra }, castOf([]), [0, 0, 0, 0], true);

it('introduces a mixed mode by its own name and goal, and any other by its event’s', () => {
  const { name, goal } = MIXES.boomerang!;
  expect(card('boomerang')).toContain(name);
  expect(card('boomerang')).toContain(goal);
  expect(card('boomerang')).not.toContain(EVENTS.dry.goal);
  expect(card('dry')).toContain(EVENTS.dry.goal);
  expect(card('cake')).toContain(EVENTS.dry.name);
});

it('calls a decider a showdown in every mode', () => {
  const html = card('boomerang', { decider: [0, 1] });
  expect(html).toContain('Showdown!');
  expect(html).not.toContain(MIXES.boomerang!.goal);
});
