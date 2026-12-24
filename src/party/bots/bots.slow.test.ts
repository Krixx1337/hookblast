import { distance, vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '../sim';
import { block, deck, anchor } from '../sim/arenas/arena';
import { room, run } from '../sim/fixtures';
import { LOW_GRAVITY } from '../sim/tuning';
import { WIDTH, type BotId, type Difficulty, type Round, type RoundSetup } from '../sim/types';
import { mindOf } from './mind';
import { strength } from './personalities/pip';
import { isMine } from './volley';

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];

const match = (seed: number, difficulty: Difficulty = 'normal', event: RoundSetup['event'] = 'dry'): RoundSetup => ({
  event, arena: event === 'dry' ? 'raft' : 'court', seed, difficulty, standings: [1, 3, 0, 2],
  drivers: BOTS.map((_, i) => ({ kind: 'bot', bot: BOTS[(i + seed) % 4] })),
});

const seatOf = (round: Round, bot: BotId): number =>
  round.players.findIndex(({ driver }) => driver.kind === 'bot' && driver.bot === bot);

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
function alone(bot: BotId, seed: number, position = vec(300, 485), places = [...deck(200, 500, 384), anchor(100, 250), block('solid', 1100, 500, 150)]) {
  const round = room([position, vec(1170, 485)], places);
  Object.assign(round.setup, { seed, difficulty: 'normal' });
  round.players[0].driver = { kind: 'bot', bot };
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
      const round = alone(BOTS[seed % 4], seed, position);
      Object.assign(round.players[0], { velocity: { ...velocity }, airJumpsUsed, grounded: false });
      run(round, 200);
      if (!round.players[0].out) saved++;
    }
    expect(saved).toBeGreaterThanOrEqual(14);
  });
});

it('retries failed crossings when gravity changes', () => {
  const spot = vec(300, 486);
  const round = alone('pip', 1, spot);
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

it.each(BOTS)('%s never walks off a ledge by itself', bot => {
  for (let seed = 0; seed < 6; seed++) {
    const round = alone(bot, seed, vec(300, 485), [block('solid', 200, 500, 220), block('solid', 1100, 500, 150)]);
    run(round, 900);
    expect(round.players[0].out).toBeUndefined();
  }
});

it('gives every bot its own way of playing', () => {
  const stats = Object.fromEntries(BOTS.map(bot => [bot, { grabs: 0, planks: 0, shots: 0, leader: 0, wobbliest: 0, away: 0, ticks: 0 }]));
  for (let seed = 0; seed < 24; seed++) {
    const round = createRound(match(seed));
    const names = round.players.map(({ driver }) => (driver.kind === 'bot' ? driver.bot : 'pip'));
    while (!round.over && round.tick < 3000) {
      step(round, []);
      for (const event of round.events) {
        if (event.type === 'grab') stats[names[event.seat]].grabs++;
        if (event.type === 'fire' && event.weapon === 'grenade') stats[names[event.seat]].shots++;
        if (event.type === 'break' && event.by !== undefined) stats[names[event.by]].planks += event.blocks.length;
      }
      for (const bot of BOTS) {
        const self = round.players[seatOf(round, bot)];
        const { target } = mindOf(round, self.seat);
        const rivals = round.players.filter(player => player !== self && !player.out);
        if (self.out || target === undefined || rivals.length < 3) continue;
        const best = (value: (player: typeof self) => number) => value(round.players[target]) >= Math.max(...rivals.map(value)) - 0.01;
        const stat = stats[bot];
        stat.ticks++;
        stat.away += distance(round.players[target].position, self.position);
        if (best(player => strength(round, player))) stat.leader++;
        if (best(({ wobble }) => wobble)) stat.wobbliest++;
      }
    }
  }
  const most = (value: (stat: (typeof stats)[string]) => number) => [...BOTS].sort((a, b) => value(stats[b]) - value(stats[a]))[0];
  expect(most(({ grabs, ticks }) => grabs / ticks)).toBe('mochi');
  expect(most(({ planks, shots }) => planks / shots)).toBe('zest');
  expect(most(({ leader, ticks }) => leader / ticks)).toBe('pip');
  expect(most(({ wobbliest, ticks }) => wobbliest / ticks)).toBe('taffy');
  // Pip and Mochi get in your face; Zest and Taffy keep their distance.
  const away = (bot: BotId) => stats[bot].away / stats[bot].ticks;
  expect(Math.max(away('pip'), away('mochi'))).toBeLessThan(Math.min(away('zest'), away('taffy')));
}, 30_000);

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
