import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, run, setup, shoot } from './fixtures';
import type { State } from './state';
import { DT, VOLLEY } from './tuning';
import { WIDTH } from './types';
import { forecast } from './volleyball';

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

  it('still counts a trampoline in the corner as floor', () => {
    expect(only(drop(rally(), 50), 'point')).toMatchObject([{ team: 1 }]);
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
    expect(calm.ticks / hot.ticks).toBeCloseTo(VOLLEY.hottest, 1);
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

  it('lets a hook take the ball on your own half only', () => {
    for (const x of [770, 1080]) {
      const round = rally();
      round.players[0].position = vec(620, 700);
      round.ball!.position = vec(x, 700);
      round.ball!.velocity = vec(0, 300);
      run(round, 9, [{ ...idle, hook: true, aim: vec(1, 0.1) }]);
      expect(round.players[0].hauling !== undefined).toBe(x < MIDDLE);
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

describe('how the ball flies', () => {
  /** A rally with everybody out of the way. */
  function free(x: number, y: number, velocity: { x: number; y: number }, smashed = false): State {
    const round = rally();
    round.players.forEach(({ seat }) => { round.players[seat].position = vec(seat < 2 ? 40 : WIDTH - 40, STANDING); });
    Object.assign(round.ball!, { position: vec(x, y), velocity: { ...velocity }, smashed });
    return round;
  }

  it.each([[0, 0], [300, -1000], [1700, 200], [1200, -1300], [1500, 1300]])('gravity pulls just as hard at %i,%i', (x, y) => {
    for (const smashed of [false, true]) {
      const round = free(400, 500, { x, y }, smashed);
      step(round, []);
      expect(round.ball!.velocity.y - y).toBeCloseTo(VOLLEY.gravity * DT * (smashed ? VOLLEY.dip : 1));
    }
  });

  it('loses only speed along the court over the cruising speed', () => {
    const speedAfter = (x: number) => {
      const round = free(400, 300, { x, y: 0 });
      step(round, []);
      return round.ball!.velocity.x;
    };
    expect(speedAfter(900)).toBe(900);
    expect(speedAfter(-900)).toBe(-900);
    expect(speedAfter(1700)).toBeLessThan(1700);
    expect(speedAfter(1700)).toBeGreaterThan(VOLLEY.cruise);
  });

  it.each([[false, 0], [true, 0], [true, 20]])('lands where the forecast says (smashed %s, after %i touches)', (smashed, touches) => {
    // Off the ceiling on the way, and clear of everybody.
    const round = free(500, 400, { x: 100, y: -1300 }, smashed);
    round.rally.touches = touches;
    const path = forecast(round, round.ball!);
    const events = run(round, path.length - 1);
    const [point] = only(events, 'point');
    expect(point.position.x).toBeCloseTo(path[path.length - 1].x);
  });

  it('comes off the net dead, off the walls lively and off the ceiling dull', () => {
    const net = free(860, 850, { x: 800, y: 0 });
    run(net, 5);
    expect(net.ball!.velocity.x).toBeCloseTo(-800 * VOLLEY.bounce.net);
    const side = free(60, 400, { x: -800, y: 0 });
    run(side, 5);
    expect(side.ball!.velocity.x).toBeCloseTo(800 * VOLLEY.bounce.side);
    const ceiling = free(500, 50, { x: 0, y: -1000 });
    run(ceiling, 2);
    expect(ceiling.ball!.velocity.y).toBeGreaterThan(400);
    expect(ceiling.ball!.velocity.y).toBeLessThan(1000 * VOLLEY.bounce.ceiling + 50);
  });

  it('never leaves a hammer faster upwards than it may rise', () => {
    const round = rally();
    round.players[0].position = vec(500, STANDING);
    round.ball!.position = vec(500, STANDING - 70);
    round.ball!.velocity = vec();
    round.ball!.smashed = false;
    const events = run(round, 8, [{ ...shoot, aim: vec(0, -1) }]);
    expect(only(events, 'touch')[0]).toMatchObject({ smash: true, power: VOLLEY.rise });
  });

  it('bumps a hard ball higher than a soft one', () => {
    const height = (speed: number) => {
      const round = rally();
      round.players[0].position = vec(500, STANDING);
      round.ball!.position = vec(500, STANDING - 60);
      round.ball!.velocity = vec(0, speed);
      expect(only(run(round, 1), 'touch')).toHaveLength(1);
      return -round.ball!.velocity.y;
    };
    expect(height(1100)).toBeGreaterThan(height(700) + 50);
  });

  it('spikes harder the faster you come down on it, at the same angle', () => {
    const spike = (fall: number) => {
      const round = rally();
      round.players[0].position = vec(500, 600);
      round.players[0].velocity = vec(0, fall);
      round.ball!.position = vec(500, 652);
      round.ball!.velocity = vec();
      expect(only(run(round, 1), 'touch')).toMatchObject([{ smash: true }]);
      return round.ball!.velocity;
    };
    const [soft, hard] = [spike(200), spike(900)];
    expect(hard.x).toBeGreaterThan(soft.x * 1.1);
    expect(hard.y / hard.x).toBeCloseTo(soft.y / soft.x, 1);
  });
});

describe('holding the ball', () => {
  const { ticks, least, fastest } = VOLLEY.rope;
  const hold = { ...idle, aim: vec(0, -1), hook: true };

  /** Somebody on the left with the ball on their hook. */
  function holding(seat = 0): State {
    const round = rally();
    round.players[0].position = vec(400, STANDING);
    round.players[1].position = vec(700, STANDING);
    grab(round, seat);
    return round;
  }
  function grab(round: State, seat = 0) {
    const { x, y } = round.players[seat].position;
    round.ball!.position = vec(x, y - 120);
    round.ball!.velocity = vec();
    for (let i = 0; i < 12 && round.players[seat].hauling === undefined; i++) run(round, 1, by(seat, hold));
  }
  const by = (seat: number, input: typeof hold) => (seat ? [idle, input] : [input]);

  it('keeps it above the holder, also on the run and late in a rally', () => {
    for (const touches of [0, 30]) {
      const round = holding();
      round.rally.touches = touches;
      run(round, 50, [{ ...hold, move: 1 }]);
      const [{ position }] = round.players;
      expect(round.ball!.position.x).toBeGreaterThan(550);
      expect(Math.abs(round.ball!.position.x - position.x)).toBeLessThan(70);
      expect(position.y - round.ball!.position.y).toBeGreaterThan(50);
      expect(round.score).toEqual([0, 0]);
    }
  });

  it.each([0, 30])('never swings into the floor by itself, from as far as a hook reaches, after %i touches', touches => {
    for (const [x, y, fall] of [[0, -340, 0], [0, -340, 900], [240, -240, 0], [-330, -60, 0], [200, -200, 600]]) {
      const round = rally();
      round.rally.touches = touches;
      round.players[0].position = vec(500, STANDING);
      round.players[0].hook = { ...round.players[0].hook, phase: 'attached' };
      round.players[0].previousHook = true;
      round.players[0].hauling = round.tick;
      round.rally.side = 0;
      round.ball!.roped = 0;
      round.ball!.position = vec(500 + x, STANDING + y);
      round.ball!.velocity = vec(0, fall);
      run(round, ticks - 2, [hold]);
      expect(round.score, `${x} ${y} ${fall}`).toEqual([0, 0]);
      expect(round.players[0].hauling).toBeDefined();
    }
  });

  it('throws it the way it moves on letting go, slower than a smash and past the thrower', () => {
    const round = holding();
    run(round, 30, [{ ...hold, move: 1 }]);
    const events = run(round, 1, [{ ...idle, move: 1 }]);
    expect(only(events, 'touch')).toMatchObject([{ seat: 0, smash: false }]);
    expect(round.ball!.velocity.x).toBeGreaterThan(400);
    expect(fastest).toBeLessThan(VOLLEY.sting);
    expect(only(run(round, 10, [{ ...idle, move: 1 }]), 'touch')).toEqual([]);
  });

  it('burns through in the end, drops the ball, and costs the point if nobody gets it', () => {
    const round = holding();
    const events = run(round, ticks + 5, [hold]);
    expect(only(events, 'burnt')).toMatchObject([{ seat: 0 }]);
    expect(round.players[0].hauling).toBeUndefined();
    round.players[0].position = vec(100, STANDING);
    expect(only(run(round, 90), 'point')).toMatchObject([{ team: 1 }]);
  });

  it('shares the rope in a team, and quick hooks cost some too', () => {
    const round = holding();
    let holds = 1;
    for (; holds < 20; holds++) {
      run(round, 2);
      grab(round, holds % 2);
      if (round.players.every(({ hauling }) => hauling === undefined)) break;
    }
    expect(holds).toBeLessThanOrEqual(Math.ceil(ticks / least));
    expect(holds).toBeGreaterThan(2);
  });

  it('has a new rope once the ball was on the other side', () => {
    const round = holding();
    run(round, ticks + 1, [hold]);
    run(round, 1);
    round.ball!.position = vec(MIDDLE + 300, 300);
    run(round, 1);
    grab(round);
    expect(round.players[0].hauling).toBeDefined();
    expect(round.ball!.roped).toBeLessThan(10);
  });

  it('goes to a teammate who hooks it, and lets go when somebody hits it', () => {
    const round = holding();
    round.players[1].position = vec(480, STANDING);
    for (let i = 0; i < 15; i++) run(round, 1, [hold, { ...hold, aim: vec(round.ball!.position.x - 480, round.ball!.position.y - STANDING) }]);
    expect(round.players.map(({ hauling }) => hauling !== undefined)).toEqual([false, true, false, false]);
    round.players[0].position = vec(460, STANDING);
    round.ball!.position = vec(480, STANDING - 80);
    const events = run(round, 4, [{ ...shoot, aim: vec(0.3, -1) }, hold]);
    expect(only(events, 'touch')).toMatchObject([{ seat: 0, weapon: 'hammer', smash: true }]);
    expect(round.players[1].hauling).toBeUndefined();
  });

  it('is over with the point', () => {
    const round = holding();
    round.ball!.position.y = LANDED - 1;
    round.ball!.velocity = vec(0, 3000);
    run(round, 1, [hold]);
    expect(round.score).toEqual([0, 1]);
    expect(round.players[0].hauling).toBeUndefined();
  });
});
