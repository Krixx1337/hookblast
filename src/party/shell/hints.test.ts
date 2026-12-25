import { expect, it, vi } from 'vitest';
import { ROOM } from '../sim/fixtures';
import { kitOf, physicsOf, rulesOf, type Changes } from '../sim/rules';
import type { Round, RoundEvent, Shot } from '../sim/types';
import { Hints } from './hints';

function game(event: 'dry' | 'volley' | 'fuse' = 'dry', people = [1], changes?: Changes) {
  const learned: string[] = [];
  const saved = vi.fn();
  const hints = new Hints(learned, saved);
  const mix = { event, rules: changes };
  const rules = rulesOf(mix);
  const round = {
    setup: { event }, size: ROOM, tick: 0, startsAt: 0, over: false, events: [] as RoundEvent[], crates: [], shots: [], rules, areas: [], physics: physicsOf(mix),
    ball: event === 'volley' ? { position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, radius: 30, spin: 0, servedAt: 0 } : undefined,
    water: event === 'dry' ? 1000 : undefined,
    players: [0, 1, 2, 3].map((seat) => ({ seat, position: { x: 0, y: 0 }, wobble: 0, own: kitOf(rules.loadout[0]), ...kitOf(rules.loadout[0]) })),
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
  // The next thing about the ball comes right after.
  expect(run(1)).not.toBe('smash');
  expect(learned).toEqual(['smash']);
  expect(saved).toHaveBeenCalledOnce();
  const next = new Hints(learned, saved);
  const { round } = game('volley');
  round.tick = 50;
  next.watch(round, [1]);
  expect(next.current?.id).toBe('rope');
});

it('never teaches what was already done', () => {
  const { run } = game('volley');
  run(1, { type: 'touch', seat: 1, position: { x: 0, y: 0 }, power: 500, smash: true, weapon: 'hammer' });
  expect(run(60)).toBe('rope');
});

it('talks about holding the ball only while it is on your side', () => {
  const { round, run } = game('volley', [1]);
  round.ball!.position.x = 1500;
  expect(run(200)).toBeUndefined();
  round.ball!.position.x = 300;
  expect(run(60)).toBe('rope');
});

it('talks about the ball in volley, and about ducks when out', () => {
  expect(game('volley').run(40)).toBe('smash');
  const { round, run } = game('dry', [1, 2]);
  round.players[1].out = { tick: 1, place: 4 };
  expect(run(40)).toBe('duck');
});

it('gives the hammer player a ball tip and skips it when there is no ball', () => {
  const volley = game('volley', [1], { loadout: ['hammer'], crates: false });
  expect(volley.run(13)).toBe('smash');
  expect(volley.hints.current?.text).toBe('Hit the ball with <k fire>');
  const emptyCourt = game('volley');
  emptyCourt.round.ball = undefined;
  expect(emptyCourt.run(40)).toBeUndefined();
});

it('leaves out the balloon tip when there is no water', () => {
  const { round, run } = game('dry', [1, 2]);
  round.water = undefined;
  round.players[1].out = { tick: 1, place: 4 };
  expect(run(40)).toBeUndefined();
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
  chased.learned.push('run');
  expect(chased.run(300)).toBe('slow-runner');
  expect(chased.run(1, { type: 'hit', seat: 2, by: 1, power: 600, wobble: 0, weapon: 'hammer' })).toBeUndefined();

  const carrier = game('fuse');
  carrier.round.bomb = { holder: 1, fuse: 500, fuseMax: 500, cooldown: 0 };
  expect(carrier.run(40)).toBe('bomb');
  expect(carrier.run(1, { type: 'tag', seat: 2, by: 1, position: { x: 0, y: 0 } })).toBeUndefined();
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
  round.players[1].mod = 'freeze';
  expect(run(40)).toBe('freeze');
  expect(run(1, { type: 'freeze', seat: 2, by: 1, position: { x: 0, y: 0 } })).toBeUndefined();
  round.players[2].ice = { from: 40, until: 400, by: 1 };
  expect(run(110)).toBe('smash-ice');
  expect(run(1, { type: 'smash', seat: 2, by: 1, position: { x: 0, y: 0 } })).toBeUndefined();
});

it('shows the freeze tip only while a human has the modified kit', () => {
  const { round, run } = game();
  round.players[0].mod = 'freeze';
  expect(run(40)).toBeUndefined();
  round.players[1].mod = 'freeze';
  expect(run(1)).toBe('freeze');
  round.players[1].mod = undefined;
  expect(run(1)).toBeUndefined();
});

it('teaches the laser for the weapon in hand and skips freezing when hits are off', () => {
  const laser = game('dry', [1], { loadout: ['laser'] });
  expect(laser.run(40)).toBe('laser');

  const noBounce = game('dry', [1], { loadout: ['laser'], physics: { laser: { bounces: 0 } } });
  expect(noBounce.run(40)).toBeUndefined();

  const harmless = game('dry', [1], { loadout: [{ weapon: 'laser', mod: 'freeze' }], hurt: false });
  expect(harmless.run(40)).toBe('laser');
  expect(harmless.learned).not.toContain('freeze');

  const tag = game('fuse', [1], { loadout: ['laser'], carrierOnly: true });
  tag.round.bomb = { holder: 0, fuse: 500, fuseMax: 500, cooldown: 0 };
  expect(tag.run(40)).toBe('run');
  tag.run(300);
  expect(tag.learned).not.toContain('laser');
});

it('clears weapon tips after a swap, including after the last shot from a crate', () => {
  const tag = game('fuse');
  tag.round.bomb = { holder: 0, fuse: 500, fuseMax: 500, cooldown: 0 };
  tag.learned.push('freeze', 'run', 'slow-runner');
  tag.round.players[1].weapon = 'laser';
  expect(tag.run(40)).toBe('laser');
  tag.round.players[1].weapon = 'hammer';
  expect(tag.run(1, { type: 'fire', seat: 1, weapon: 'laser', position: { x: 0, y: 0 }, aim: { x: 1, y: 0 } })).toBeUndefined();

  const disc = game('dry', [1], { loadout: ['boomerang'] });
  expect(disc.run(40)).toBe('charge');
  disc.round.players[1].weapon = 'grenade';
  expect(disc.run(1)).toBeUndefined();
});

it('only promises freedom while somebody can still get it', () => {
  const caught = (left: number) => {
    const { round, run } = game('dry');
    Object.assign(round, { setup: { event: 'catch' }, rules: rulesOf({ event: 'catch' }), clock: left * 60, water: undefined });
    round.players[1].caught = { by: 0, tick: 0 };
    return { round, run };
  };
  expect(caught(10).run(1)).toBeUndefined();
  const { round, run } = caught(30);
  expect(run(1)).toBe('caught');
  round.clock = 10 * 60;
  expect(run(1)).toBeUndefined();
});

it('keeps a momentary wobble tip visible for its full duration after a weapon swap', () => {
  const { round, run } = game();
  round.players[1].wobble = 0.6;
  expect(run(1)).toBe('wobble');
  Object.assign(round.players[1], { wobble: 0, weapon: 'hammer' });
  expect(run(119)).toBe('wobble');
  expect(run(1)).toBeUndefined();
});

it('teaches recoil kick and vortex pull only while a human holds those mods, and skips wobble on one-hit rules', () => {
  const kicker = game('dry', [1], { loadout: [{ weapon: 'grenade', mod: 'kick' }] });
  expect(kicker.run(40)).toBe('kick');

  const vortex = game('dry', [1], { loadout: [{ weapon: 'grenade', mod: 'pull' }] });
  expect(vortex.run(40)).toBe('pull');

  const oneHit = game('dry', [1], { strike: 'out' });
  oneHit.round.players[1].wobble = 0.8;
  expect(oneHit.run(40)).toBeUndefined();
});
