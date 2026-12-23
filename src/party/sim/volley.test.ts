import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, run, setup, shoot } from './fixtures';
import type { State } from './state';
import { VOLLEY } from './tuning';
import { WIDTH } from './types';

const MIDDLE = WIDTH / 2;
/** Where the ball's middle is when it touches the floor, and a player's when standing. */
const LANDED = 960 - VOLLEY.radius;
const STANDING = 946;

function rally(seed = 1): State {
  const round = createRound(setup('volley', 'court', seed)) as State;
  round.tick = round.startsAt;
  round.ball!.servedAt = 0;
  return round;
}

function drop(round: State, x: number) {
  round.ball!.servedAt = 0;
  round.ball!.position = vec(x, LANDED - 1);
  round.ball!.velocity = vec(0, 200);
  step(round, []);
  return round.events;
}

describe('Sky Volley', () => {
  it.each([[449, true], [445, false]])('orders a running save at x=%i against the floor within one tick', (x, scores) => {
    const round = rally();
    run(round, 1);
    round.ball!.position = vec(400, LANDED - 1);
    round.ball!.velocity = vec(0, 600);
    round.players[0].position = vec(x, STANDING);
    round.players[0].velocity.x = -500;
    const events = run(round, 1, [{ ...idle, move: -1 }]);
    expect(only(events, 'point')).toHaveLength(Number(scores));
    expect(only(events, 'touch')).toHaveLength(Number(!scores));
  });

  it('serves to the side that lost the point, after a pause, and ends at three', () => {
    const round = rally();
    expect(only(drop(round, 100), 'point')).toMatchObject([{ team: 1 }]);
    expect(round.ball!.velocity.x).toBeLessThan(0);
    const held = { ...round.ball!.position };
    run(round, VOLLEY.pause - 1);
    expect(round.ball!.position).toEqual(held);
    run(round, 2);
    expect(round.ball!.position).not.toEqual(held);
    drop(round, 1500);
    expect(round.ball!.velocity.x).toBeGreaterThan(0);
    drop(round, 1500);
    drop(round, 1500);
    expect(round).toMatchObject({ over: true, score: [3, 1], winners: [0, 1] });
  });

  it('bounces players off the curtain above the net, and lets the ball through', () => {
    const round = rally();
    round.players[0].position = vec(880, 400);
    round.players[0].velocity = vec(1200, 0);
    round.ball!.position = vec(880, 200);
    round.ball!.velocity = vec(900, 0);
    const events = run(round, 12, [{ ...idle, move: 1 }]);
    const net = round.blocks.find(({ kind }) => kind === 'net')!;
    expect(only(events, 'bounce')).toMatchObject([{ block: net.id }]);
    expect(round.players[0].position.x).toBeLessThan(net.x);
    expect(round.ball!.position.x).toBeGreaterThan(MIDDLE);
  });

  it('kicks the ball back off the bumpers up high, but a trampoline in the corner is still floor', () => {
    const round = rally();
    round.ball!.position = vec(23.5 * 32, 150);
    round.ball!.velocity = vec(0, -600);
    expect(only(run(round, 6), 'bounce')).toHaveLength(1);
    expect(round.ball!.velocity.y).toBeGreaterThan(600);
    expect(only(drop(round, 50), 'point')).toMatchObject([{ team: 1 }]);
  });

  it('plays the last rally out, and one more on a level score', () => {
    const ahead = rally();
    ahead.clock = 0;
    drop(ahead, 100);
    expect(ahead).toMatchObject({ over: true, winners: [2, 3] });

    const behind = rally();
    behind.score = [1, 0];
    behind.clock = 0;
    drop(behind, 100);
    expect(behind.over).toBe(false);
    drop(behind, 1500);
    expect(behind).toMatchObject({ over: true, winners: [0, 1] });
  });

  it('lets the ball bounce on after the last point, without scoring again', () => {
    const round = rally();
    round.score = [2, 0];
    round.ball!.position = vec(1500, 700);
    round.ball!.velocity = vec(0, 500);
    while (!round.over) step(round, []);
    const events = run(round, 300, [shoot]);
    expect(only(events, 'ball-bounce').length).toBeGreaterThan(1);
    expect(events.filter(({ type }) => ['point', 'over', 'serve', 'touch'].includes(type))).toEqual([]);
    expect(round).toMatchObject({ score: [3, 0], winners: [0, 1] });
  });

  it('flies the same arc in less time the longer a rally lasts, and starts calm again', () => {
    const fly = (touches: number) => {
      const round = rally();
      round.rally.touches = touches;
      round.ball!.position = vec(500, 500);
      round.ball!.velocity = vec(200, -300);
      let ticks = 0;
      let x = 0;
      while (!round.score[0] && !round.score[1]) {
        for (const player of round.players) player.position = vec(player.seat < 2 ? 40 : WIDTH - 40, STANDING);
        x = only((step(round, []), round.events), 'point')[0]?.position.x ?? x;
        ticks++;
      }
      return { ticks, x, touches: round.rally.touches };
    };
    const [calm, hot] = [fly(VOLLEY.calm), fly(100)];
    expect(calm.ticks / hot.ticks).toBeCloseTo(VOLLEY.hottest, 0);
    expect(Math.abs(calm.x - hot.x)).toBeLessThan(25);
    expect(hot.touches).toBe(0);
  });

  it('is a draw when overtime runs out level', () => {
    const round = rally();
    round.clock = 0;
    for (let tick = 0; tick < VOLLEY.overtime * 60; tick++) {
      round.ball!.position = vec(MIDDLE + tick % 300, 200);
      round.ball!.velocity = vec();
      step(round, []);
    }
    expect(round).toMatchObject({ over: true, winners: [] });
  });

  it('serves again when the ball gets stuck on the net', () => {
    const round = rally();
    round.ball!.position = vec(MIDDLE, 704 - VOLLEY.radius - 0.01);
    round.ball!.velocity = vec();
    round.rally.stillAt = { ...round.ball!.position };
    run(round, 119);
    expect(round.ball!.position.y).toBeGreaterThan(640);
    expect(only(run(round, 1), 'serve')).toHaveLength(1);
    expect(round.score).toEqual([0, 0]);
  });

  it('smashes the ball far faster than a bump, and credits the shooter', () => {
    const round = rally();
    round.players[0].position = vec(560, STANDING);
    round.ball!.position = vec(650, 800);
    round.ball!.velocity = vec(-200, 300);
    const events = run(round, 8, [{ ...shoot, aim: vec(0.6, -1) }]);
    const [touch] = only(events, 'touch');
    expect(touch).toMatchObject({ seat: 0, smash: true });
    expect(touch.power).toBeGreaterThan(1200);
    expect(round.ball!.velocity.x).toBeGreaterThan(300);
    for (let i = 0; i < 400 && !round.score[0]; i++) step(round, []);
    expect(round.score).toEqual([1, 0]);
  });

  it('lets a hook yank the ball back into play, on your own half only', () => {
    for (const x of [770, 1080]) {
      const round = rally();
      round.players[0].position = vec(620, 700);
      round.ball!.position = vec(x, 700);
      round.ball!.velocity = vec(0, 300);
      const events = run(round, 9, [{ ...idle, hook: true, aim: vec(1, 0.1) }]);
      expect(only(events, 'touch')).toHaveLength(x < MIDDLE ? 1 : 0);
      if (x < MIDDLE) expect(round.ball!.velocity).toMatchObject({ x: expect.closeTo(-480, -2) });
      expect(round.ball!.velocity.y < 0).toBe(x < MIDDLE);
    }
  });

  it('spikes the ball for a player landing on top, and a smash stings who receives it', () => {
    const round = rally();
    round.players[0].position = vec(500, 600);
    round.players[0].velocity = vec(0, 300);
    round.ball!.position = vec(505, 655);
    round.ball!.velocity = vec(0, 0);
    expect(only(run(round, 2), 'touch')).toMatchObject([{ seat: 0, smash: true }]);
    expect(round.ball!.velocity.x).toBeGreaterThan(600);

    round.ball!.position = vec(1400, LANDED - 5);
    round.ball!.velocity = vec(1400, 0);
    round.players[2].position = vec(1460, STANDING);
    run(round, 3);
    expect(round.players[2].velocity.x).toBeGreaterThan(200);
    expect(round.ball!.velocity.y).toBeLessThan(0);
  });

  it('stops shots at the net and never pushes other players', () => {
    const round = rally();
    round.ball!.position = vec(1700, 200);
    round.ball!.velocity = vec();
    round.players[2].position = vec(1010, 800);
    round.players[0].position = vec(860, 800);
    const before = structuredClone(round.players[2].velocity);
    const events = run(round, 8, [shoot]);
    expect(only(events, 'fire')).toHaveLength(1);
    expect(only(events, 'hit').filter(({ seat }) => seat !== 0)).toHaveLength(0);
    expect(round.players[2].velocity.x).toBe(before.x);
  });

  it('keeps everybody on their half, in the air too', () => {
    const round = rally();
    round.players[0].position = vec(900, 800);
    round.players[0].velocity = vec(900, -300);
    for (let i = 0; i < 40; i++) {
      run(round, 1, [{ ...idle, move: 1 }]);
      expect(round.players[0].position.x).toBeLessThanOrEqual(914);
    }
  });
});

describe('yanking the ball', () => {
  /** Hold the ball above a player on the left and hook it. */
  function yank(round: State): number {
    const [player] = round.players;
    player.position = vec(400, STANDING);
    player.velocity = vec();
    player.hook.phase = 'idle';
    run(round, 1);
    round.ball!.position = vec(400, STANDING - 200);
    round.ball!.velocity = vec();
    return only(run(round, 12, [{ ...idle, aim: vec(0, -1), hook: true }]), 'touch').length;
  }

  it('works once per side until the ball crosses the net', () => {
    const round = rally();
    expect(yank(round)).toBe(1);
    expect(yank(round)).toBe(0);
    round.ball!.position = vec(MIDDLE + 300, 300);
    run(round, 1, [{ ...idle, hook: true }]);
    expect(yank(round)).toBe(1);
  });
});
