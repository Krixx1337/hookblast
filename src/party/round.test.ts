import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { botInput } from './bots';
import { createRound, step } from './round';
import type { Input, Round } from './types';

const idle: Input = { direction: 0, aimDirection: vec(1, 0), jump: false, hook: false, fire: false };

function advance(round: Round, ticks: number) {
  for (let i = 0; i < ticks; i++) step(round, idle);
}

describe('Ring Out', () => {
  function ring() {
    const round = createRound('ring', 0);
    round.tick = 300;
    for (const p of round.players.slice(1)) p.respawn = 600;
    return round;
  }

  it.each([
    [[100, 240, 1], [70, 300, 2], 1],
    [[100, 240, 1], [100, 300, 2], 2],
    [[100, 300, 2], [100, 300, 1], 1],
    [[100, 121, 1], [70, 300, 2], 2],
  ] as const)('credits strength, recency, then lower ID (%j, %j)', (a, b, winner) => {
    const round = ring();
    round.hits = [a, b].map(([strength, tick, attacker]) => ({ strength, tick, attacker, victim: 0 }));
    round.players[0].position.y = 700;
    step(round, idle);
    expect(round.players.map(p => p.score)).toEqual(round.players.map(p => Number(p.id === winner)));
    expect(round.hits).toHaveLength(0);
  });

  it('clears credit at 30 safe ticks and charges the next unassisted fall', () => {
    const round = ring();
    round.hits.push({ tick: 299, attacker: 1, victim: 0, strength: 200 });
    advance(round, 29);
    expect(round.hits).toHaveLength(1);
    step(round, idle);
    expect(round.hits).toHaveLength(0);
    round.players[0].position.y = 701;
    step(round, idle);
    expect(round.players[0].score).toBe(-1);
  });

  it('protects the spawn tick against a real blast until the player fires', () => {
    const round = ring();
    const player = round.players[0];
    const position = { ...player.position };
    player.position.y = 710;
    advance(round, 60);
    expect(player.respawn).toBe(1);
    round.grenades.push({ position, velocity: vec(0, 1000), owner: 1 });
    step(round, idle);
    expect(round.blasts).toHaveLength(1);
    expect(round.hits).toHaveLength(0);
    expect(player.velocity).toEqual(vec());
    expect(player.shield).toBe(59);
    step(round, { ...idle, aimDirection: vec(0, 1), fire: true });
    expect(player.shield).toBe(0);
    expect(player.velocity.y).toBeLessThan(0);
  });

  it.each([480, 800])('releases a hook trapped under the stage at x=%i', x => {
    const round = ring();
    const bot = round.players[1];
    bot.respawn = 0;
    bot.position = vec(x, 576);
    bot.hook.phase = 'attached';
    bot.hook.position = vec(x < 640 ? 340 : 940, 562);
    step(round, idle);
    expect(bot.hook.phase).toBe('idle');
    expect(Math.sign(bot.velocity.x)).toBe(Math.sign(x - 640));
    advance(round, 45);
    expect(bot.respawn > 0 || bot.position.y < 510).toBe(true);
  });
});

describe('Sky Volley', () => {
  it.each([[443, 1], [436, 0]])('orders a running save at x=%i against the floor on the final tick', (x, points) => {
    const round = createRound('volley', 0);
    round.tick = 4199;
    round.remaining = 0;
    round.ball!.position = vec(400, 595);
    round.ball!.velocity = vec(0, 600);
    round.players[0].position = vec(x, 606);
    round.players[0].velocity.x = -500;
    step(round, { ...idle, direction: -1 });
    expect(round.over).toBe(true);
    expect(round.players[2].score).toBe(points);
    if (!points) expect(round.ball!.velocity.y).toBeLessThan(0);
  });

  function floor(round: Round, x: number) {
    round.ball!.position = vec(x, 595);
    round.ball!.velocity = vec(0, 200);
    step(round, idle);
  }

  it('serves toward the conceding side and ends immediately at three', () => {
    const round = createRound('volley', 0);
    floor(round, 100);
    expect(round.ball!.velocity.x).toBeLessThan(0);
    floor(round, 1000);
    expect(round.ball!.velocity.x).toBeGreaterThan(0);
    floor(round, 1000);
    floor(round, 1000);
    expect(round.players.map(p => p.score)).toEqual([3, 3, 1, 1]);
    expect(round.over).toBe(true);
  });

  it('keeps only the ongoing rally and counts a point on the very last tick', () => {
    const round = createRound('volley', 0);
    round.tick = 3599;
    round.remaining = 1;
    step(round, idle);
    expect(round.over).toBe(false);
    round.tick = 4199;
    floor(round, 100);
    expect(round.over).toBe(true);
    expect(round.players[2].score).toBe(1);
  });

  it('draws after 70 seconds with no point on an airborne ball', () => {
    const round = createRound('volley', 0);
    round.tick = 4199;
    round.remaining = 0;
    step(round, idle);
    expect(round.result).toBe('Draw');
  });

  it.each([0, 3600])('resets a ball trapped on the net only in regulation (%i)', tick => {
    const round = createRound('volley', 0);
    round.tick = tick;
    round.remaining -= tick;
    round.ball!.position = vec(640, 425.99);
    round.ball!.velocity = vec();
    round.still = { position: { ...round.ball!.position }, ticks: 0 };
    advance(round, 119);
    expect(round.ball!.position.y).toBeGreaterThan(420);
    step(round, idle);
    expect(round.tick).toBe(tick + 120);
    expect(round.over).toBe(tick === 3600);
    if (!tick) expect(round.ball!.position.y).toBeLessThan(300);
    expect(round.players.every(p => p.score === 0)).toBe(true);
  });

  it('covers deep for a committed human but moves in when the human misses', () => {
    const round = createRound('volley', 0);
    const [human, mate] = round.players;
    round.ball!.position = vec(500, 300);
    round.ball!.velocity = vec(0, 320);
    human.velocity.x = 380;
    mate.position.x = 330;
    expect(botInput(round, mate).direction).toBe(-1);
    human.position.y = 140;
    expect(botInput(round, mate).direction).toBe(1);
  });

  it('only yields to a stationary human for a ball that will actually hit them', () => {
    const round = createRound('volley', 0);
    const [human, mate] = round.players;
    human.grounded = true;
    mate.position.x = 330;
    round.ball!.velocity = vec(0, 320);
    round.ball!.position = vec(455, 350);
    expect(botInput(round, mate).direction).toBe(1);
    round.ball!.position.x = 415;
    expect(botInput(round, mate).direction).toBe(-1);
  });
});

describe('Switch Run', () => {
  it('rejects out-of-order gates and resets a fall to the last valid checkpoint', () => {
    const round = createRound('race', 0);
    const human = round.players[0];
    human.position = { ...round.gates[1] };
    step(round, idle);
    expect(human.score).toBe(0);
    human.position = { ...round.gates[0] };
    step(round, idle);
    human.position = vec(20, 700);
    step(round, idle);
    expect(human.score).toBe(1);
    expect(human.position).toEqual(round.gates[0]);
    expect(human.velocity).toEqual(vec());
  });

  it('shares simultaneous finishes', () => {
    const round = createRound('race', 0);
    for (const p of round.players.slice(0, 2)) {
      p.score = 5;
      p.position = { ...round.gates[2] };
    }
    step(round, idle);
    expect(round.result).toBe('Tie for first');
    expect(round.players.map(p => p.score)).toEqual([6, 6, 0, 0]);
  });
});

it.each(['race', 'volley', 'ring'] as const)('bots finish %s with an idle human and freeze the result', mode => {
  const round = createRound(mode, 0);
  advance(round, 4200);
  expect(round.over).toBe(true);
  expect(round.result).toBeTruthy();
  expect(round.players.some(p => p.score > 0)).toBe(true);
  if (mode === 'race') {
    expect(round.players.some(p => p.score === 6)).toBe(true);
    expect(round.players.slice(1).every(p => p.score >= 3)).toBe(true);
  }
  const final = structuredClone(round);
  step(round, { ...idle, fire: true });
  expect(round).toEqual(final);
});
