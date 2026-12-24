import { expect, it, vi } from 'vitest';
import type { Round, RoundEvent, Shot, WeaponId } from '../sim/types';
import { Hints } from './hints';

function game(event: 'dry' | 'volley' | 'fuse' = 'dry', people = [1]) {
  const learned: string[] = [];
  const saved = vi.fn();
  const hints = new Hints(learned, saved);
  const round = {
    setup: { event }, tick: 0, startsAt: 0, over: false, events: [] as RoundEvent[], crates: [], rules: { strike: 'throw', freeze: { by: [] as WeaponId[] } },
    players: [0, 1, 2, 3].map((seat) => ({ seat, wobble: 0 })),
  } as unknown as Round;
  const run = (ticks: number, ...events: RoundEvent[]) => {
    for (let tick = 0; tick < ticks; tick += 1) {
      round.tick += 1;
      round.events = tick === 0 ? events : [];
      hints.watch(round, people);
    }
    return hints.current?.id;
  };
  return { learned, saved, hints, round, run };
}

it('leaves ordinary play quiet, including crate drops and existing warnings', () => {
  const { round, run, learned } = game();
  Object.assign(round, { crates: [{}] });
  expect(run(1200)).toBeUndefined();
  expect(run(1, { type: 'spell', phase: 'start' })).toBeUndefined();
  expect(learned).toEqual([]);
});

it('shows a contextual hint for two seconds and remembers it across sessions', () => {
  const { run, learned, saved } = game('volley');
  expect(run(13)).toBe('smash');
  expect(run(119)).toBe('smash');
  expect(run(1)).toBeUndefined();
  expect(learned).toEqual(['smash']);
  expect(saved).toHaveBeenCalledOnce();
  const next = new Hints(learned, saved);
  const { round } = game('volley');
  round.tick = 50;
  next.watch(round, [1]);
  expect(next.current).toBeUndefined();
});

it('never teaches what was already done', () => {
  const { run } = game('volley');
  run(1, { type: 'touch', seat: 1, position: { x: 0, y: 0 }, power: 500, smash: true });
  expect(run(60)).toBeUndefined();
});

it('talks about the ball in volley, and about ducks when out', () => {
  expect(game('volley').run(40)).toBe('smash');
  const { round, run } = game('dry', [1, 2]);
  round.players[1].out = { tick: 1, place: 4 };
  expect(run(40)).toBe('duck');
});

it('swaps a tip about playing for the one about ducks as soon as everyone is out', () => {
  const { round, run, learned } = game('dry', [1, 2]);
  round.players[1].wobble = 0.6;
  expect(run(40)).toBe('wobble');
  round.players[1].out = round.players[2].out = { tick: 40, place: 4 };
  expect(run(2)).toBe('duck');
  expect(learned).toEqual(['wobble', 'duck']);
});

it('leaves ducks to the offer to stay for whoever plays alone', () => {
  const { round, run } = game();
  round.players[1].wobble = 0.6;
  expect(run(40)).toBe('wobble');
  round.players[1].out = { tick: 40, place: 4 };
  expect(run(2)).toBeUndefined();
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

it('says how to fall and how to climb on Layer Cake, and nowhere else', () => {
  const cake = game();
  Object.assign(cake.round.setup, { arena: 'cake' });
  cake.round.blocks = [{ id: 1, kind: 'brittle', x: 0, y: 200, width: 32, height: 32, broken: false }];
  Object.assign(cake.round.players[1], { grounded: true, position: { x: 0, y: 185 } });
  expect(cake.run(70)).toBe('cake');
  expect(cake.run(1, { type: 'break', blocks: [1], position: { x: 0, y: 0 }, by: 1 })).toBeUndefined();
  expect(cake.run(110)).not.toBe('climb');

  cake.round.players[1].position.y = 400;
  expect(cake.run(110)).toBe('climb');
});

it('teaches the boomerang when it matters, and not the rocket jump', () => {
  const { round, run, learned } = game();
  const shot = { kind: 'boomerang', owner: 1, age: 30 } as Shot;
  round.players[1].weapon = 'boomerang';
  round.shots = [];
  expect(run(40)).toBe('charge');
  expect(run(1, { type: 'fire', seat: 1, weapon: 'boomerang', position: { x: 0, y: 0 }, aim: { x: 1, y: 0 }, charge: 0.9 })).toBeUndefined();
  round.shots = [{ ...shot, returning: true }];
  // Already on its way: nothing to call back.
  expect(run(110)).not.toBe('recall');
  run(110);
  round.shots = [shot];
  expect(run(110)).toBe('recall');
  expect(run(1, { type: 'boomerang', seat: 1, action: 'recall', position: { x: 0, y: 0 } })).toBeUndefined();
  round.shots = [{ ...shot, resting: true }];
  expect(run(110)).toBe('pickup');
  run(1, { type: 'boomerang', seat: 1, action: 'pickup', position: { x: 0, y: 0 } });
  round.shots = [];
  run(1500);
  expect(learned).not.toContain('blast');
});

it('teaches the slash, then the parry only while something flies at them, and grey ones when there are any', () => {
  const { round, run, learned } = game();
  learned.push('charge');
  round.players[1].weapon = 'boomerang';
  round.shots = [];
  expect(run(290)).toBeUndefined();
  expect(run(20)).toBe('slash');
  run(1, { type: 'slash', seat: 1, position: { x: 0, y: 0 }, aim: { x: 1, y: 0 } });
  expect(run(400)).toBeUndefined();
  round.shots = [{ kind: 'boomerang', owner: 2, sentBy: 1, age: 9 } as Shot];
  expect(run(2)).toBeUndefined();
  round.shots = [{ kind: 'boomerang', owner: 2, age: 9 } as Shot];
  expect(run(2)).toBe('parry');
  run(1, { type: 'boomerang', seat: 1, action: 'parry', position: { x: 0, y: 0 } });
  round.shots = [{ kind: 'boomerang', owner: 2, age: 400, resting: true, stray: true } as Shot];
  expect(run(110)).toBe('steal');
  run(1, { type: 'boomerang', seat: 1, action: 'steal', position: { x: 0, y: 0 } });
  // One that circles them is not out there to be called back.
  round.shots = [{ kind: 'boomerang', owner: 1, age: 90, orbiting: true } as Shot];
  expect(run(110)).toBeUndefined();
  round.shots = [{ kind: 'boomerang', owner: 1, age: 9, returning: true } as Shot];
  expect(run(110)).toBe('orbit');
});

it('teaches freezing first, and the smash once somebody is in the ice', () => {
  const { round, run } = game();
  round.players[1].weapon = 'hammer';
  Object.assign(round.rules.freeze, { by: ['hammer'] });
  expect(run(40)).toBe('freeze');
  expect(run(1, { type: 'freeze', seat: 2, by: 1, position: { x: 0, y: 0 } })).toBeUndefined();
  round.players[2].ice = { from: 40, until: 400, by: 1 };
  expect(run(110)).toBe('smash-ice');
  expect(run(1, { type: 'smash', seat: 2, by: 1, position: { x: 0, y: 0 } })).toBeUndefined();
});
