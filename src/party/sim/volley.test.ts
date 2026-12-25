import { vec } from '@hookblast/physics';
import { describe, expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, room, run, setup, shoot, sizeOf } from './fixtures';
import type { State } from './state';
import { DT, HOLD_TICKS, VOLLEY } from './tuning';
import { forecast, launch } from './volleyball';

const { width: WIDTH } = sizeOf('court');
const MIDDLE = WIDTH / 2;
/** The underside of the roof. */
const ROOF = 320;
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
    round.ball!.position = vec(880, 500);
    round.ball!.velocity = vec(900, 0);
    const events = run(round, 12, [{ ...idle, move: 1 }]);
    const net = round.blocks.find(({ kind }) => kind === 'net')!;
    expect(only(events, 'bounce')).toMatchObject([{ block: net.id }]);
    expect(round.players[0].position.x).toBeLessThan(net.x);
    expect(round.ball!.position.x).toBeGreaterThan(MIDDLE);
  });

  it('counts the floor right up to the wall', () => {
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
    const fly = (pace: number) => {
      const round = rally();
      Object.assign(round.rally, { pace, crossed: 3 });
      round.ball!.position = vec(500, 500);
      round.ball!.velocity = vec(200, -300);
      let ticks = 0;
      let x = 0;
      while (!round.score[0] && !round.score[1]) {
        for (const player of round.players) player.position = vec(player.seat < 2 ? 40 : WIDTH - 40, STANDING);
        x = only((step(round, []), round.events), 'point')[0]?.position.x ?? x;
        ticks++;
      }
      return { ticks, x, rally: round.rally };
    };
    const [calm, hot] = VOLLEY.heat.pace.map(fly);
    expect(calm.ticks / hot.ticks).toBeCloseTo(VOLLEY.heat.pace[1], 1);
    expect(Math.abs(calm.x - hot.x)).toBeLessThan(25);
    expect(hot.rally).toMatchObject({ pace: 1, crossed: 0, half: undefined });
  });

  it('is a draw when overtime runs out level', () => {
    const round = rally();
    round.clock = 0;
    for (let tick = 0; tick < VOLLEY.overtime * 60; tick++) {
      round.ball!.position = vec(MIDDLE + tick % 300, 400);
      round.ball!.velocity = vec();
      step(round, []);
    }
    expect(round).toMatchObject({ over: true, winners: [] });
  });

  it('never serves into the roof', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const round = rally(seed);
      expect(Math.min(...forecast(round, round.ball!).map(({ y }) => y))).toBeGreaterThan(ROOF + VOLLEY.radius);
    }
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

  it('smashes a hot ball far faster than a bump, and credits the shooter', () => {
    const round = rally();
    round.rally.crossed = VOLLEY.heat.crossings;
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
      run(round, 5, [{ ...idle, hook: true, aim: vec(1, 0.1) }]);
      expect(round.players[0].hauling !== undefined).toBe(x < MIDDLE);
      expect(round.ball!.velocity.x < 0).toBe(x < MIDDLE);
    }
  });

  it('stings who receives a smash with their body', () => {
    const round = rally();
    round.rally.last = 0;
    round.ball!.position = vec(1400, LANDED - 5);
    round.ball!.velocity = vec(1400, 0);
    round.players[2].position = vec(1460, STANDING);
    run(round, 3);
    expect(round.players[2].velocity.x).toBeGreaterThan(200);
    expect(round.ball!.velocity.y).toBeLessThan(0);
  });

  it('stops shots at the net and never pushes other players', () => {
    const round = rally();
    round.ball!.position = vec(1700, 400);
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
  function free(x: number, y: number, velocity: { x: number; y: number }, dips = false): State {
    const round = rally();
    round.players.forEach(({ seat }) => { round.players[seat].position = vec(seat < 2 ? 40 : WIDTH - 40, STANDING); });
    Object.assign(round.ball!, { position: vec(x, y), velocity: { ...velocity }, dips });
    return round;
  }

  it.each([[0, 0], [300, -1000], [1700, 200], [1200, -1300], [1500, 1300]])('gravity pulls just as hard at %i,%i', (x, y) => {
    for (const dips of [false, true]) {
      const round = free(400, 500, { x, y }, dips);
      step(round, []);
      expect(round.ball!.velocity.y - y).toBeCloseTo(VOLLEY.gravity * DT * (dips ? VOLLEY.dip : 1));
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

  it.each([[false, 1], [true, 1], [true, 1.4]])('lands where the forecast says (dips %s, at pace %d)', (dips, pace) => {
    // Off the ceiling on the way, and clear of everybody.
    const round = free(500, 400, { x: 100, y: -1300 }, dips);
    round.rally.pace = pace;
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
    const ceiling = free(500, ROOF + 50, { x: 0, y: -1000 });
    run(ceiling, 2);
    expect(ceiling.ball!.velocity.y).toBeGreaterThan(400);
    expect(ceiling.ball!.velocity.y).toBeLessThan(1000 * VOLLEY.bounce.ceiling + 50);
  });

  it('never leaves a hammer faster upwards than it may rise', () => {
    const round = rally();
    round.rally.crossed = VOLLEY.heat.crossings;
    // Under the roof of the court it would be slower still.
    round.blocks = round.blocks.filter(({ y }) => y >= 0);
    round.players[0].position = vec(500, STANDING);
    round.ball!.position = vec(500, STANDING - 70);
    round.ball!.velocity = vec();
    round.ball!.smashed = false;
    const events = run(round, 8, [{ ...shoot, aim: vec(0, -1) }]);
    expect(only(events, 'touch')[0]).toMatchObject({ smash: true, power: VOLLEY.rise });
  });

  it.each([[-1, false], [0.6, true]])('dips after a smash only when that goes down (aim %d)', (y, dips) => {
    const round = rally();
    round.players[0].position = vec(500, 500);
    round.ball!.position = vec(560, 500);
    round.ball!.velocity = vec();
    const events = run(round, 8, [{ ...shoot, aim: vec(1, y) }]);
    expect(only(events, 'touch')[0]).toMatchObject({ smash: true });
    expect(round.ball).toMatchObject({ smashed: true, dips });
  });

  it('sweeps a smash along the court without changing how it rises, and drives one that goes down at the same angle', () => {
    const round = free(500, 800, { x: 0, y: 0 });
    const sent = (x: number, y: number, smash: boolean) => launch(round, round.ball!, vec(x, y), smash).velocity;
    expect(sent(800, -900, false)).toEqual(vec(800, -900));
    expect(sent(800, -900, true)).toEqual(vec(800 * VOLLEY.sweep, -900));
    const down = sent(800, 400, true);
    expect(down.x).toBeCloseTo(800 * VOLLEY.sweep);
    expect(down.y / down.x).toBeCloseTo(0.5);
  });

  it.each([850, 600, 400, ROOF + 40])('stays off the roof when smashed straight up from %i', y => {
    const round = free(500, y, { x: 0, y: 0 });
    Object.assign(round.ball!, launch(round, round.ball!, vec(0, -5000), true));
    const top = Math.min(...forecast(round, round.ball!).map(spot => spot.y));
    expect(top).toBeGreaterThanOrEqual(ROOF + VOLLEY.radius);
    expect(top).toBeLessThanOrEqual(y);
  });

  it('pops up just as softly off a body, however fast the ball comes in', () => {
    const popped = (speed: number) => {
      const round = rally();
      round.players[0].position = vec(500, STANDING);
      round.ball!.position = vec(500, STANDING - 60);
      round.ball!.velocity = vec(0, speed);
      expect(only(run(round, 1), 'touch')).toMatchObject([{ smash: false }]);
      return round.ball!.velocity;
    };
    expect(popped(700).y).toBeCloseTo(-VOLLEY.bump.lift);
    expect(popped(1800).y).toBeCloseTo(-VOLLEY.bump.lift);
  });

  it.each([200, 900])('is only nudged by somebody landing on it at %i', fall => {
    const round = rally();
    round.players[0].position = vec(500, 600);
    round.players[0].velocity = vec(0, fall);
    round.ball!.position = vec(500, 652);
    round.ball!.velocity = vec();
    expect(only(run(round, 1), 'touch')).toMatchObject([{ seat: 0, smash: false }]);
    expect(Math.hypot(round.ball!.velocity.x, round.ball!.velocity.y)).toBeLessThan(400);
  });

  it.each([[700, 1], [200, 0]])('gets over the net off a runner near it, not from the back (x=%i)', (x, over) => {
    const round = rally();
    round.players[0].position = vec(x, STANDING);
    round.players[0].velocity = vec(500, 0);
    round.ball!.position = vec(x, STANDING - 54);
    round.ball!.velocity = vec(0, 500);
    expect(only(run(round, 1, [{ ...idle, move: 1 }]), 'touch')).toHaveLength(1);
    const path = forecast(round, round.ball!);
    expect(Number(path[path.length - 1].x > MIDDLE)).toBe(over);
  });
});

describe('a rally heats the ball up', () => {
  /** Seat 0 swings at a ball in front of them, that has crossed the net this often. */
  function struck(crossed: number): State {
    const round = rally();
    round.players[0].position = vec(500, 600);
    round.ball!.position = vec(560, 600);
    round.ball!.velocity = vec();
    Object.assign(round.rally, { crossed, half: 0 });
    const events = run(round, 1, [{ ...shoot, aim: vec(1, 0.2) }]);
    expect(only(events, 'touch')).toMatchObject([{ smash: true, heat: Math.min(1, crossed / VOLLEY.heat.crossings) }]);
    return round;
  }
  const speedOf = ({ ball }: State) => Math.hypot(ball!.velocity.x, ball!.velocity.y);

  it('makes smashes harder with every crossing, up to a point', () => {
    const [cold, warm, hot, more] = [0, VOLLEY.heat.crossings / 2, VOLLEY.heat.crossings, 50].map(crossed => speedOf(struck(crossed)));
    expect(warm).toBeGreaterThan(cold * 1.3);
    expect(hot).toBeGreaterThan(warm * 1.2);
    expect(more).toBeCloseTo(hot);
  });

  it('counts the ball getting over, but not the serve, nor touches on one side', () => {
    const round = rally();
    round.players.forEach(({ seat }) => { round.players[seat].position = vec(seat < 2 ? 40 : WIDTH - 40, STANDING); });
    const send = (x: number, vx: number) => {
      Object.assign(round.ball!, { position: vec(x, 400), velocity: vec(vx, 0) });
      run(round, 15);
      return round.rally.crossed;
    };
    expect(send(MIDDLE, -600)).toBe(0);
    expect(send(500, 600)).toBe(0);
    expect(send(MIDDLE - 80, 900)).toBe(1);
    expect(send(1300, -600)).toBe(1);
    expect(send(MIDDLE + 80, -900)).toBe(2);
  });

  it('does not speed up in the air, only from the next touch on', () => {
    const round = rally();
    Object.assign(round.ball!, { position: vec(MIDDLE - 80, 400), velocity: vec(900, 0) });
    round.rally.half = 0;
    run(round, 15);
    expect(round.rally).toMatchObject({ crossed: 1, pace: 1 });
    expect(struck(VOLLEY.heat.crossings).rally.pace).toBeCloseTo(VOLLEY.heat.pace[1]);
  });
});

describe('hooking the ball', () => {
  const hold = { ...idle, aim: vec(0, -1), hook: true };

  /** Somebody on the left who just hooked a ball right above them. */
  function hooked(height = 300): State {
    const round = rally();
    round.players[0].position = vec(400, STANDING);
    round.players[1].position = vec(800, STANDING);
    round.ball!.position = vec(400, STANDING - height);
    round.ball!.velocity = vec();
    for (let i = 0; i < 12 && round.players[0].hauling === undefined; i++) run(round, 1, [hold]);
    expect(round.players[0].hauling).toBeDefined();
    return round;
  }

  it('pulls it exactly like a rival', () => {
    // Side by side and level, so that only the ball's own gravity is different.
    const round = rally();
    const rival = room([vec(300, 500), vec(600, 500)]);
    round.players[0].position = vec(300, 500);
    round.ball!.position = vec(600, 500);
    round.ball!.velocity = vec();
    const pull = { ...idle, aim: vec(1, 0), hook: true };
    let held = false;
    for (let i = 0; i < 15; i++) {
      run(round, 1, [pull]);
      run(rival, 1, [pull]);
      if (!held && round.players[0].hauling !== undefined && rival.players[0].holding !== undefined) {
        held = true;
        round.players[0].velocity = vec();
        rival.players[0].velocity = vec();
        round.ball!.velocity = vec();
        rival.players[1].velocity = vec();
        round.ball!.position = vec(600, 500);
        rival.players[1].position = vec(600, 500);
        round.players[0].position = vec(300, 500);
        rival.players[0].position = vec(300, 500);
        run(round, 1, [pull]);
        run(rival, 1, [pull]);
        // Air friction takes some off a rival first, and nothing off standing still.
        expect(round.ball!.velocity.x).toBeCloseTo(rival.players[1].velocity.x, 0);
        expect(round.players[0].velocity.x).toBeCloseTo(rival.players[0].velocity.x, 0);
      }
    }
    expect(held).toBe(true);
  });

  it('keeps its speed when let go', () => {
    const round = hooked(340);
    run(round, 4, [hold]);
    const { y } = round.ball!.velocity;
    expect(y).toBeGreaterThan(200);
    run(round, 1);
    expect(round.players[0].hauling).toBeUndefined();
    expect(round.ball!.velocity.y).toBeGreaterThanOrEqual(y);
    expect(round.ball!.velocity.y).toBeLessThan(y + 60);
  });

  it('bounces off whoever pulls it in, which takes it off the hook', () => {
    const round = hooked();
    const events = run(round, 40, [hold]);
    expect(only(events, 'touch')).toMatchObject([{ seat: 0, smash: false }]);
    expect(round.players[0].hauling).toBeUndefined();
    expect(round.score).toEqual([0, 0]);
  });

  it('lets go by itself after as long as with a rival, and may hook again right away', () => {
    const round = hooked();
    const from = round.players[0].hauling!;
    while (round.players[0].hauling !== undefined && round.tick < from + 200) {
      // Out of reach all the time, so nothing else ends it.
      round.ball!.position = vec(400, STANDING - 250);
      round.ball!.velocity = vec();
      run(round, 1, [hold]);
    }
    expect(round.tick - from).toBe(HOLD_TICKS);
    run(round, 5);
    round.ball!.position = vec(400, STANDING - 250);
    round.ball!.velocity = vec();
    run(round, 6, [hold]);
    expect(round.players[0].hauling).toBeDefined();
  });

  it('lets go over the net, when somebody hits the ball, and with the point', () => {
    const over = hooked();
    over.ball!.position = vec(MIDDLE + 60, 400);
    run(over, 1, [hold]);
    expect(over.players[0].hauling).toBeUndefined();

    const hit = hooked();
    hit.players[1].position = vec(460, STANDING);
    hit.ball!.position = vec(480, STANDING - 80);
    hit.ball!.velocity = vec();
    expect(only(run(hit, 4, [hold, { ...shoot, aim: vec(0.3, -1) }]), 'touch')).toMatchObject([{ seat: 1, weapon: 'hammer', smash: true }]);
    expect(hit.players[0].hauling).toBeUndefined();

    const lost = hooked();
    lost.ball!.position = vec(600, LANDED - 1);
    lost.ball!.velocity = vec(0, 1500);
    run(lost, 1, [hold]);
    expect(lost.score).toEqual([0, 1]);
    expect(lost.players[0].hauling).toBeUndefined();
  });
});
