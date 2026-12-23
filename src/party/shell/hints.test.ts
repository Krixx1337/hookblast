import { expect, it, vi } from 'vitest';
import type { Round, RoundEvent } from '../sim/types';
import { Hints } from './hints';

function game(event: 'dry' | 'volley' | 'fuse' = 'dry') {
  const learned: string[] = [];
  const saved = vi.fn();
  const hints = new Hints(learned, saved);
  const round = {
    setup: { event }, tick: 0, startsAt: 0, over: false, events: [] as RoundEvent[], crates: [],
    players: [0, 1, 2, 3].map((seat) => ({ seat, wobble: 0 })),
  } as unknown as Round;
  const run = (ticks: number, ...events: RoundEvent[]) => {
    for (let tick = 0; tick < ticks; tick += 1) {
      round.tick += 1;
      round.events = tick === 0 ? events : [];
      hints.watch(round, [1]);
    }
    return hints.current?.id;
  };
  return { learned, saved, hints, round, run };
}

it('goes away once the player does it, and never returns', () => {
  const { run, learned, saved } = game();
  expect(run(40)).toBe('jump');
  expect(run(5, { type: 'jump', seat: 0, air: true })).toBe('jump');
  expect(run(1, { type: 'jump', seat: 1, air: true })).toBeUndefined();
  expect(learned).toEqual(['jump']);
  expect(saved).toHaveBeenCalledOnce();
  expect(run(60)).toBeUndefined();
});

it('stops after a while even if ignored', () => {
  const { run, learned } = game();
  run(400);
  expect(learned).toEqual(['jump']);
});

it('never teaches what was already done', () => {
  const { run } = game();
  run(1, { type: 'jump', seat: 1, air: true });
  expect(run(60)).toBeUndefined();
});

it('talks about the ball in volley, and about ducks when out', () => {
  expect(game('volley').run(40)).toBe('smash');
  const { round, run } = game();
  round.players[1].out = { tick: 1, place: 4 };
  expect(run(40)).toBe('duck');
});

it('swaps a tip about playing for the one about ducks as soon as everyone is out', () => {
  const { round, run, learned } = game();
  expect(run(40)).toBe('jump');
  round.players[1].out = { tick: 40, place: 4 };
  expect(run(2)).toBe('duck');
  expect(learned).toEqual([]);
});

it('tells the bomb carrier to bonk and everyone else to run', () => {
  const chased = game('fuse');
  chased.round.bomb = { holder: 0, fuse: 500, fuseMax: 500, cooldown: 0 };
  expect(chased.run(40)).toBe('run');

  const carrier = game('fuse');
  carrier.round.bomb = { holder: 1, fuse: 500, fuseMax: 500, cooldown: 0 };
  expect(carrier.run(40)).toBe('bomb');
  expect(carrier.run(1, { type: 'hit', seat: 2, by: 1, power: 500, wobble: 0.2, weapon: 'hammer' })).toBeUndefined();
});
