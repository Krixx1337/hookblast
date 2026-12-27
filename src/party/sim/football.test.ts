import { vec, type Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { createRound, step } from '.';
import { idle, only, run, setup, sizeOf } from './fixtures';
import { random, type State } from './state';
import { FOOTBALL, HOLD_TICKS, TICK_RATE } from './tuning';
import type { Input, RoundEvent, Seat } from './types';

/** A round in play, with the ball somewhere and everyone standing in their corners. */
function kicked(position: Vec2, velocity = vec(), seed = 1): State {
  const round = createRound(setup('football', 'pitch', seed)) as State;
  round.tick = round.startsAt;
  Object.assign(round.ball!, { position, velocity, servedAt: 0 });
  return round;
}

const place = (round: State, seat: Seat, position: Vec2) => { round.players[seat].position = position; };
const FLOOR = 608;

const { width: WIDTH } = sizeOf('pitch');
const SERVE = vec(WIDTH / 2, 112);

it('counts a goal once the whole ball is in, then starts over from the middle', () => {
  const round = kicked(vec(1690, FLOOR - 252), vec(700, -100));
  round.pitch!.touches[0] = { seat: 1, tick: round.tick };
  place(round, 0, vec(1000, FLOOR - 15));
  const events = run(round, 30);
  expect(only(events, 'point')).toMatchObject([{ team: 0, seat: 1, own: undefined }]);
  expect(round.score).toEqual([1, 0]);
  run(round, FOOTBALL.celebrate);
  expect(round.ball!.position).toEqual(SERVE);
  expect(round.players.map(({ position }) => position.x)).toEqual(round.spawns.map(({ x }) => x));
  expect(round.score).toEqual([1, 0]);
});

it('does not count a ball sitting on the line', () => {
  const line = WIDTH - FOOTBALL.goal.depth;
  const round = kicked(vec(line + 30, FLOOR - FOOTBALL.goal.sill - FOOTBALL.radius));
  expect(only(run(round, 60), 'point')).toEqual([]);
});

it('blames an own goal on whoever did it, unless a rival had just shot', () => {
  for (const [ago, credit] of [[60, { seat: 2, own: undefined }], [600, { seat: undefined, own: 0 }]] as const) {
    const round = kicked(vec(230, FLOOR - 252), vec(-700, -100));
    round.tick = 1000;
    round.pitch!.touches = [{ seat: 0, tick: 990 }, { seat: 2, tick: 1000 - ago }];
    expect(only(run(round, 30), 'point')).toMatchObject([{ team: 1, ...credit }]);
  }
});

/** Seat 0 hooks the ball from the left of it. */
function hooked(): { round: State; pull: Input } {
  const round = kicked(vec(1000, FLOOR - 492));
  place(round, 0, vec(660, FLOOR - 492));
  const pull: Input = { ...idle, aim: vec(1, 0), hook: true };
  run(round, 6, [pull]);
  expect(round.players[0].hauling).toBeDefined();
  return { round, pull };
}

it('reels the ball in, and flings it past the thrower on letting go', () => {
  const { round, pull } = hooked();
  run(round, 12, [pull]);
  const before = round.ball!.velocity.x;
  expect(before).toBeLessThan(-500);
  expect(round.players[0].velocity.x).toBeGreaterThan(0);
  step(round, [idle]);
  expect(round.players[0].hauling).toBeUndefined();
  expect(round.ball!.velocity.x).toBeLessThan(before * 1.1);
  run(round, 20, [idle]);
  expect(round.ball!.position.x).toBeLessThan(round.players[0].position.x);
});

it('lets nobody keep the ball: the hold runs out, and has to rest', () => {
  const { round, pull } = hooked();
  run(round, HOLD_TICKS, [pull]);
  expect(round.players[0].hauling).toBeUndefined();
  run(round, 2, [idle]);
  const { x, y } = round.players[0].position;
  Object.assign(round.ball!, { position: vec(x + 200, y), velocity: vec() });
  run(round, 5, [pull]);
  expect(round.players[0].hauling).toBeUndefined();
});

it('makes a hooker drop the ball when a rival hits them, but not a partner', () => {
  for (const [shooter, drops] of [[2, true], [1, false]] as const) {
    const { round, pull } = hooked();
    const { x, y } = round.players[0].position;
    place(round, shooter, vec(x - 120, y));
    run(round, 8, [0, 1, 2].map(seat => (seat === 0 ? pull : seat === shooter ? { ...idle, fire: true } : idle)));
    expect(round.players[0].hauling === undefined).toBe(drops);
    expect(round.players[0].wobble).toBe(0);
  }
});

it('brings a stuck ball back to the middle without a goal', () => {
  const round = kicked(vec(200, FLOOR - FOOTBALL.radius));
  place(round, 1, vec(700, FLOOR - 15));
  const events = run(round, FOOTBALL.stuck + 5);
  expect(only(events, 'serve')).toHaveLength(1);
  expect(round.ball!.position).toEqual(SERVE);
  expect(round.score).toEqual([0, 0]);
});

it('ends on time for a leader, and as a draw after golden goal', () => {
  for (const [score, winners, extra] of [[[2, 1], [0, 1], 0], [[1, 1], [], FOOTBALL.golden]] as const) {
    const round = kicked(vec(WIDTH / 2, FLOOR - 92));
    round.score = [...score];
    round.clock = 3;
    const events: RoundEvent[] = [];
    // Keep it moving, or it counts as stuck.
    for (let i = 0; i < extra * TICK_RATE + 3 && !round.over; i++) {
      round.ball!.position.x = WIDTH / 2 + Math.sin(i / 30) * 200;
      events.push(...run(round, 1));
    }
    expect(round.over).toBe(true);
    expect(round.winners).toEqual(winners);
  }
});

it('plays the same in a mirror, whoever sits where', () => {
  const across = (seat: Seat): Seat => (seat + 2) % 4;
  for (let seed = 1; seed <= 6; seed++) {
    const one = createRound(setup('football', 'pitch', seed)) as State;
    const other = createRound(setup('football', 'pitch', seed)) as State;
    const dice = { random: seed * 7919 };
    let inputs: Input[] = [];
    // Any longer and rounding alone can turn a graze into a miss.
    for (let i = 0; i < 360; i++) {
      if (i % 12 === 0) {
        inputs = one.players.map(({ position }) => {
          const { x, y } = one.ball?.position ?? SERVE;
          return {
            move: Math.sign(x - position.x) * (random(dice) < 0.7 ? 1 : -1), jump: random(dice) < 0.3, fire: random(dice) < 0.3,
            hook: random(dice) < 0.4, aim: vec(x - position.x + 0.5, y - position.y),
          };
        });
      }
      step(one, inputs);
      step(other, inputs.map((_, seat) => ({ ...inputs[across(seat)], move: -inputs[across(seat)].move, aim: vec(-inputs[across(seat)].aim.x, inputs[across(seat)].aim.y) })));
      // Two blasts on the ball in one tick count one after the other, by seat, so from here on it is a hair off.
      if (only(one.events, 'touch').filter(({ weapon }) => weapon).length > 1) break;
      expect(!other.ball, `seed ${seed}, tick ${i}`).toBe(!one.ball);
      if (one.ball) expect(Math.abs(other.ball!.position.x + one.ball.position.x - WIDTH), `seed ${seed}, tick ${i}`).toBeLessThan(0.001);
      // The bang has to be fair as well.
      else for (const { seat, position } of one.players) expect(Math.abs(other.players[across(seat)].position.x + position.x - WIDTH), `seed ${seed}, tick ${i}`).toBeLessThan(0.001);
    }
    expect(other.score).toEqual([one.score[1], one.score[0]]);
  }
});

/** A shot flying into the right net, with one player right in front of it and the others wherever they are told. */
function shot(speed: number, change: (round: State) => void = () => {}): State {
  const round = kicked(vec(1770, FLOOR - 252), vec(speed, -60));
  round.pitch!.touches[0] = { seat: 0, tick: round.tick };
  [vec(1690, FLOOR - 212), vec(300, FLOOR - 15), vec(1700, FLOOR - 292), vec(700, FLOOR - 15)].forEach((at, seat) => place(round, seat, at));
  change(round);
  return round;
}

/** Until the ball has blown up. */
function untilBang(round: State): Extract<RoundEvent, { type: 'bang' }> {
  for (let i = 0; i < 60; i++) {
    const [bang] = only(run(round, 1), 'bang');
    if (bang) return bang;
  }
  throw new Error('nothing blew up');
}

it('blows the ball up in the net, and throws the scorer and the keeper alike', () => {
  const round = shot(1300);
  const bang = untilBang(round);
  expect(round.ball).toBeUndefined();
  expect(bang.team).toBe(0);
  expect(bang.position.x).toBeGreaterThan(WIDTH - FOOTBALL.goal.depth);
  expect(bang.thrown.map(({ seat }) => seat)).toEqual([0, 2]);
  for (const seat of [0, 2]) {
    expect(round.players[seat].velocity.x).toBeLessThan(-300);
    expect(round.players[seat].velocity.y).toBeLessThan(0);
  }
  expect(Math.abs(round.players[1].velocity.x)).toBeLessThan(1);
});

it('makes a bigger bang the harder the shot', () => {
  const [soft, hard] = [450, 1300].map(speed => untilBang(shot(speed)));
  expect(soft.force).toBe(0);
  expect(hard.force).toBeGreaterThan(0.8);
  const most = ({ thrown }: typeof soft) => Math.max(0, ...thrown.map(({ power }) => power));
  expect(most(hard)).toBeGreaterThan(most(soft) * 2.5);
});

it('changes nothing but where people are, whatever hits do in this round', () => {
  for (const strike of ['throw', 'catch', 'out'] as const) {
    const round = shot(1300, state => { Object.assign(state, { rules: { ...state.rules, strike } }); });
    const events = run(round, 40);
    expect(only(events, 'bang')[0].thrown.length, strike).toBeGreaterThan(0);
    expect(round.score, strike).toEqual([1, 0]);
    expect(only(events, 'point'), strike).toHaveLength(1);
    for (const type of ['hit', 'touch', 'caught', 'splash', 'freeze'] as const) expect(only(events, type), `${strike} ${type}`).toEqual([]);
    expect(round.players.every(({ out, caught, wobble }) => !out && !caught && !wobble), strike).toBe(true);
  }
});

it('goes on without a ball until the kick-off, even with shots and hooks about', () => {
  const round = shot(1300);
  untilBang(round);
  place(round, 0, vec(1000, FLOOR - 15));
  run(round, 30, [{ ...idle, aim: vec(1, 0.3), fire: true, hook: true }]);
  expect(round.ball).toBeUndefined();
  run(round, FOOTBALL.celebrate);
  expect(round.ball!.position).toEqual(SERVE);
  expect(round.ball!.fuse).toBeUndefined();
});

it('blows up after the winning goal too', () => {
  const round = shot(1300, ({ score }) => { score[0] = FOOTBALL.goals - 1; });
  untilBang(round);
  expect(round.over).toBe(true);
  expect(round.winners).toEqual([0, 1]);
  run(round, 120);
  expect(round.score).toEqual([FOOTBALL.goals, 0]);
});
