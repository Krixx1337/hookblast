import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { FLOOR, idle, only, room, run, shoot } from './fixtures';
import { createRound, step } from '.';
import { MODS } from './mods';
import { pickKit, startAgain } from './practice';
import { FOOTBALL, VOLLEY } from './tuning';
import type { State } from './state';
import { WIDTH, type Kit, type ModId } from './types';
import { WEAPONS } from './weapons';

const KITS = (Object.keys(WEAPONS) as Kit['weapon'][]).flatMap((weapon): Kit[] =>
  [{ weapon }, ...(Object.keys(MODS) as ModId[]).filter(mod => MODS[mod].weapons.includes(weapon)).map(mod => ({ weapon, mod }))]);
const yard = () => room([vec(200, 606), vec(300, 606)], [FLOOR], 'playground');
/** Pressed and let go, again and again: every weapon goes off with that. */
const press = (round: ReturnType<typeof yard>, times: number) =>
  Array.from({ length: times }, () => run(round, 4, [{ ...shoot, aim: vec(1, -0.05) }]).concat(run(round, 40, [idle]))).flat();

describe('picking a kit', () => {
  it.each(KITS)('$weapon $mod is in hand at once, goes off and never runs out', kit => {
    const round = yard();
    pickKit(round, 0, kit);
    expect(round.players[0]).toMatchObject({ ...kit, own: kit, ammo: Infinity, cooldown: 0 });
    const events = press(round, 8);
    expect(events.filter(({ type }) => type === 'fire' || type === 'slash').length).toBeGreaterThan(3);
    expect(round.players[0]).toMatchObject({ ...kit, ammo: Infinity });
  });

  it('leaves everybody else alone', () => {
    const round = yard();
    pickKit(round, 0, { weapon: 'laser' });
    expect(round.players[1]).toMatchObject({ weapon: 'grenade', own: { weapon: 'grenade' } });
  });

  it('takes the boomerang that is out there along, and hands out a new one', () => {
    const round = yard();
    pickKit(round, 0, { weapon: 'boomerang' });
    run(round, 30, [{ ...shoot, aim: vec(1, -0.5) }]);
    run(round, 5, [{ ...idle, aim: vec(1, -0.5) }]);
    expect(round.shots).toHaveLength(1);
    pickKit(round, 0, { weapon: 'boomerang', mod: 'triple' });
    expect(round.shots).toEqual([]);
    expect(round.players[0]).toMatchObject({ hand: 1, mod: 'triple' });
  });

  it('does not wind up a throw with the press for the old weapon', () => {
    const round = yard();
    run(round, 2, [shoot]);
    pickKit(round, 0, { weapon: 'boomerang' });
    run(round, 30, [shoot]);
    expect(round.players[0].charge).toBeUndefined();
    run(round, 1, [idle]);
    run(round, 30, [shoot]);
    expect(round.players[0].charge).toBeGreaterThan(0);
  });

  it('stays after falling in and after starting over', () => {
    const round = yard();
    pickKit(round, 0, { weapon: 'hammer', mod: 'big' });
    round.players[0].position = vec(200, 900);
    expect(only(run(round, 1), 'splash')).toHaveLength(1);
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', mod: 'big' });
    startAgain(round);
    run(round, 1);
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', mod: 'big', ammo: Infinity });
  });
});

it('starting over puts everybody back, unhurt, and clears what is in the air', () => {
  const round = yard();
  press(round, 4);
  run(round, 2, [{ ...shoot, aim: vec(1, -1), hook: true }]);
  expect(round.players[1].wobble).toBeGreaterThan(0);
  expect(round.shots).not.toEqual([]);
  startAgain(round);
  run(round, 1);
  expect(round.shots).toEqual([]);
  round.players.forEach(({ position, wobble, hook, heldBy, holding }, seat) => {
    expect(Math.hypot(position.x - round.spawns[seat].x, position.y - round.spawns[seat].y)).toBeLessThan(2);
    expect({ wobble, phase: hook.phase, heldBy, holding }).toEqual({ wobble: 0, phase: 'idle', heldBy: undefined, holding: undefined });
  });
});

const court = (event: 'football' | 'volley', people = 1) => createRound({
  event, arena: event === 'volley' ? 'court' : 'pitch', seed: 3, difficulty: 'normal',
  rules: { practice: true, endless: true, crates: false }, drivers: Array.from({ length: people }, () => ({ kind: 'human' as const })),
}) as State;

describe.each(['football', 'volley'] as const)('practising %s', event => {
  it.each([1, 2, 3, 4])('starts at once and never ends or counts, with %i playing', people => {
    const round = court(event, people);
    expect(round.startsAt).toBe(0);
    let serves = 0;
    // Longer than a whole match and its overtime.
    for (let i = 0; i < 200 * 60; i++) {
      step(round, [{ ...idle, move: Math.sin(i / 90), jump: i % 50 === 0, hook: i % 80 < 40, fire: i % 60 === 0, aim: vec(Math.sin(i / 37), -0.6) }]);
      serves += only(round.events, 'serve').length;
    }
    expect(round).toMatchObject({ over: false, score: [0, 0] });
    expect(round.clock).toBeUndefined();
    expect(serves).toBeGreaterThan(2);
  });

  it.each(KITS.filter(({ mod }) => event === 'football' || mod !== 'freeze'))('$weapon $mod works on the ball', kit => {
    const round = court(event);
    pickKit(round, 0, kit);
    let hits = 0;
    for (let i = 0; i < 400 && !hits; i++) {
      // Hang it in front of them.
      const { position } = round.players[0];
      const ball = round.ball!;
      Object.assign(ball, { position: vec(position.x + 90, position.y - 10), velocity: vec(), servedAt: 0 });
      step(round, [{ ...idle, fire: i % 60 < 5, aim: vec(1, 0) }]);
      hits += only(round.events, 'touch').filter(({ weapon }) => weapon === kit.weapon).length;
    }
    expect(hits).toBeGreaterThan(0);
  });

  it('lets you hook the ball, and it comes to you', () => {
    const round = court(event);
    const { position } = round.players[0];
    Object.assign(round.ball!, { position: vec(position.x + 150, position.y - 150), velocity: vec(), servedAt: 0 });
    let [caught, nearest] = [false, Infinity];
    for (let i = 0; i < 50; i++) {
      const [at, ball] = [round.players[0].position, round.ball!.position];
      step(round, [{ ...idle, hook: true, aim: vec(ball.x - at.x, ball.y - at.y) }]);
      if (round.players[0].hauling === undefined) continue;
      caught = true;
      nearest = Math.min(nearest, Math.hypot(round.ball!.position.x - round.players[0].position.x, round.ball!.position.y - round.players[0].position.y));
    }
    expect(caught).toBe(true);
    expect(nearest).toBeLessThan(110);
  });

  it('starting over brings a new ball and the same kit', () => {
    const round = court(event);
    pickKit(round, 0, { weapon: 'hammer', mod: 'big' });
    for (let i = 0; i < 90; i++) step(round, [{ ...idle, move: 1 }]);
    startAgain(round);
    step(round, []);
    expect(only(round.events, 'serve')).toHaveLength(1);
    const { x, y } = (event === 'volley' ? VOLLEY : FOOTBALL).serve;
    expect(round.ball!.position).toEqual({ x, y });
    expect(round.players[0]).toMatchObject({ weapon: 'hammer', mod: 'big' });
    expect(Math.abs(round.players[0].position.x - round.spawns[0].x)).toBeLessThan(2);
  });
});

it('serves to whoever is there: always to you when alone, and to both sides with people on each', () => {
  const sides = (people: number) => {
    const round = court('volley', people);
    const seen = new Set<number>();
    for (let i = 0; i < 60 * 60; i++) {
      step(round, []);
      // Land one on the other side now and then.
      if (i % 400 === 0) round.ball!.position.x = WIDTH * 0.75;
      for (const { team } of only(round.events, 'serve')) seen.add(team);
    }
    return [...seen].sort();
  };
  expect(sides(1)).toEqual([0]);
  expect(sides(4)).toEqual([0, 1]);
});

it('a football goal in practice blows up and brings the next ball', () => {
  const round = court('football');
  for (let i = 0; i < 120; i++) step(round, []);
  round.ball!.position = vec(WIDTH - 60, 760);
  const events = run(round, 60 * 8);
  expect(only(events, 'point')).toHaveLength(1);
  expect(only(events, 'bang')).toHaveLength(1);
  expect(only(events, 'serve').length).toBeGreaterThan(0);
  expect(round.over).toBe(false);
});
