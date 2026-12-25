import { distance, vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { block, deck, anchor } from '../sim/arenas/arena';
import { room, run, sizeOf } from '../sim/fixtures';
import { HITS, LOW_GRAVITY } from '../sim/tuning';
import type { BotId, Difficulty, RoundSetup } from '../sim/types';
import { mindOf } from './mind';
import { PREYS, RANGES, rollOf, seedOf, strength, type PreyId } from './temper';
import { isMine } from './volley';

const { width: WIDTH } = sizeOf('court');
const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];

const match = (seed: number, difficulty: Difficulty = 'normal', event: RoundSetup['event'] = 'dry'): RoundSetup => ({
  event, arena: event === 'dry' ? 'raft' : 'court', seed, difficulty, standings: [1, 3, 0, 2],
  drivers: BOTS.map(bot => ({ kind: 'bot', bot })),
});

describe.each(['dry', 'volley'] as const)('%s', event => {
  it('plays the same round again from the same setup', () => {
    const [a, b] = [1, 2].map(() => createRound(match(5, 'hard', event)));
    for (let i = 0; i < 1200; i++) {
      step(a, []);
      step(b, []);
    }
    expect(b).toEqual(a);
    expect(a.tick).toBeGreaterThan(300);
  });
});

/** One bot among broken ground, with a rival who does nothing far away. */
function alone(seed: number, position = vec(300, 485), places = [...deck(200, 500, 384), anchor(100, 250), block('solid', 1100, 500, 150)]) {
  const round = room([position, vec(1170, 485)], places);
  Object.assign(round.setup, { seed, difficulty: 'normal' });
  round.players[0].driver = { kind: 'bot', bot: 'pip' };
  return round;
}

describe('getting back to safety', () => {
  it.each([
    ['falling beside the deck', vec(130, 470), vec(-150, 200), 0],
    ['thrown away from the deck', vec(150, 380), vec(-350, -250), 0],
    ['without a jump left, near an anchor', vec(120, 430), vec(-50, 100), 1],
  ])('usually works when %s', (_, position, velocity, airJumpsUsed) => {
    let saved = 0;
    for (let seed = 0; seed < 20; seed++) {
      const round = alone(seed, position);
      Object.assign(round.players[0], { velocity: { ...velocity }, airJumpsUsed, grounded: false });
      run(round, 200);
      if (!round.players[0].out) saved++;
    }
    expect(saved).toBeGreaterThanOrEqual(14);
  });
});

it('retries failed crossings when gravity changes', () => {
  const spot = vec(300, 486);
  const round = alone(1, spot);
  round.players[0].grounded = true;
  const mind = mindOf(round, 0);
  Object.assign(mind, { spot, spotUntil: round.tick + 10, hopAt: round.tick + 10 });
  run(round, 1);

  const barred = '1100,500';
  mind.barred.add(barred);
  round.spell = { change: LOW_GRAVITY, from: round.tick + 2, until: round.tick + 3 };
  run(round, 1);
  expect(mind.barred.has(barred)).toBe(true);
  run(round, 1);
  expect(mind.barred.size).toBe(0);

  mind.barred.add(barred);
  run(round, 1);
  expect(mind.barred.size).toBe(0);
});

it('never walks off a ledge by itself, whatever it rolled', () => {
  for (let seed = 0; seed < 24; seed++) {
    const round = alone(seed, vec(300, 485), [block('solid', 200, 500, 220), block('solid', 1100, 500, 150)]);
    run(round, 900);
    expect(round.players[0].out).toBeUndefined();
  }
});

it('bots play the way they rolled', () => {
  const keys = ['grabs', 'floorShots', 'range', 'rest'] as const;
  const blank = () => ({ grabs: 0, floored: 0, shots: 0, leader: 0, wobbliest: 0, away: 0, ticks: 0, alive: 0 });
  const bots: { much: Record<string, boolean>; after: PreyId; stat: ReturnType<typeof blank> }[] = [];
  // Fewer rounds say little about the range: after 24 of them luck counts for as much as the roll.
  for (let seed = 0; seed < 96; seed++) {
    // With the usual grenades. Harder ones throw everybody so far that it hides how close each likes to be.
    const round = createRound({ ...match(seed), rules: { physics: { hits: { grenade: HITS.grenade } } } });
    const own = round.players.map(({ seat }) => {
      const { after, traits } = rollOf(seedOf(round, seat));
      const much = Object.fromEntries(keys.map(key => [key, traits[key] > (RANGES[key].low + RANGES[key].high) / 2]));
      // All the way to the end they are nearest to, to see what each does. All are eager, or they hardly mind how far away they are.
      const mind = mindOf(round, seat);
      mind.style = { ...mind.style, drive: RANGES.drive.high, ...Object.fromEntries(keys.map(key => [key, RANGES[key][much[key] ? 'high' : 'low']])) };
      return { much, after, stat: blank() };
    });
    bots.push(...own);
    while (!round.over && round.tick < 3000) {
      step(round, []);
      for (const event of round.events) {
        if (event.type === 'grab') own[event.seat].stat.grabs++;
        if (event.type === 'fire' && event.weapon === 'grenade') own[event.seat].stat.shots++;
      }
      for (const self of round.players) {
        const { target, atFloor } = mindOf(round, self.seat);
        const rivals = round.players.filter(player => player !== self && !player.out);
        if (!self.out && round.tick > round.startsAt) own[self.seat].stat.alive++;
        if (!self.out && atFloor) own[self.seat].stat.floored++;
        if (self.out || target === undefined || rivals.length < 3) continue;
        const best = (value: (player: typeof self) => number) => value(round.players[target]) >= Math.max(...rivals.map(value)) - 0.01;
        const { stat } = own[self.seat];
        stat.ticks++;
        stat.away += distance(round.players[target].position, self.position);
        if (best(player => strength(round, player))) stat.leader++;
        if (best(({ wobble }) => wobble)) stat.wobbliest++;
      }
    }
  }
  type Count = keyof ReturnType<typeof blank>;
  /** So many of one for each of the other, of everybody who rolled like this. */
  const rate = (one: Count, each: Count, which: (bot: (typeof bots)[0]) => boolean) => {
    const some = bots.filter(which);
    const sum = (key: Count) => some.reduce((total, { stat }) => total + stat[key], 0);
    return sum(one) / sum(each);
  };
  /** How many times as much of it those with the most of a trait do as those with the least. */
  const more = (trait: (typeof keys)[number], one: Count, each: Count) => rate(one, each, ({ much }) => much[trait]) / rate(one, each, ({ much }) => !much[trait]);
  expect(more('grabs', 'grabs', 'alive')).toBeGreaterThan(1.5);
  expect(more('floorShots', 'floored', 'alive')).toBeGreaterThan(2);
  expect(more('range', 'away', 'ticks')).toBeGreaterThan(1.05);
  expect(more('rest', 'shots', 'alive')).toBeLessThan(0.95);
  const keenest = (count: Count) => [...PREYS].sort((a, b) => rate(count, 'ticks', ({ after }) => after === b) - rate(count, 'ticks', ({ after }) => after === a))[0];
  expect(keenest('leader')).toBe('leader');
  expect(keenest('wobbliest')).toBe('wobbly');
}, 60_000);

it('two equally careful partners still share the court', () => {
  // The same roll for everybody, so nobody is the more careful one.
  const drivers = BOTS.map(bot => ({ kind: 'bot', bot, temper: 7 }) as const);
  const round = createRound({ ...match(1, 'normal', 'volley'), drivers });
  round.ball!.servedAt = Infinity;
  for (let i = 0; i < 300; i++) {
    // Too high for anybody, over the other side: only the front and the back are left to choose.
    Object.assign(round.ball!, { position: vec(WIDTH * 0.9, 100), velocity: vec() });
    step(round, []);
  }
  const [a, b] = round.players.map(({ position }) => position.x);
  expect(Math.abs(a - b)).toBeGreaterThan(200);
});

describe('a volley bot next to a person', () => {
  function pair(human: { x: number; speed: number }) {
    const round = createRound({ ...match(1, 'normal', 'volley'), drivers: [{ kind: 'human' }, { kind: 'bot', bot: 'pip' }, { kind: 'bot', bot: 'zest' }, { kind: 'bot', bot: 'mochi' }] });
    round.players[0].position.x = human.x;
    round.players[0].velocity.x = human.speed;
    return round;
  }
  const x = WIDTH * 0.3;

  it('leaves the ball to them when they go for it', () => {
    expect(isMine(pair({ x: x - 150, speed: 400 }), 1, { x, ticks: 30 })).toBe(false);
  });
  it('leaves it to them when they already stand there', () => {
    expect(isMine(pair({ x: x + 5, speed: 0 }), 1, { x, ticks: 10 })).toBe(false);
  });
  it('steps in when they stay put', () => {
    expect(isMine(pair({ x: x - 150, speed: 0 }), 1, { x, ticks: 25 })).toBe(true);
  });
  it('steps in when they run the other way or cannot make it', () => {
    expect(isMine(pair({ x: x - 150, speed: -400 }), 1, { x, ticks: 25 })).toBe(true);
    expect(isMine(pair({ x: x - 300, speed: 400 }), 1, { x, ticks: 12 })).toBe(true);
  });
  it('claims a ball on its own side right away when the human is far and not running for it', () => {
    const round = pair({ x: WIDTH * 0.42, speed: 0 });
    round.players[1].position.x = WIDTH * 0.16;
    expect(isMine(round, 1, { x: WIDTH * 0.18, ticks: 60 })).toBe(true);
  });
});
