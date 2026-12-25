import { length, vec, type Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { begin, perform, rehearse, type Move } from '../bots/moves';
import { block } from './arenas/arena';
import { idle, room, run, shoot } from './fixtures';
import { lunge } from './motion';
import type { State } from './state';
import { HAMMER } from './tuning';
import type { Input, ModId } from './types';
import { deal } from './weapons';

/** Alone with a hammer on a floor that goes on for ever. */
function swinger(position: Vec2, velocity = vec(), mod?: ModId): State {
  const round = room([position], [block('solid', -50000, 620, 100000, 50)], 'playground');
  round.water = undefined;
  Object.assign(round, { rules: { ...round.rules, loadout: [{ weapon: 'hammer', mod }] } });
  deal(round);
  // One tick to find out what is below.
  run(round, 1);
  Object.assign(round.players[0], { position: { ...position }, velocity: { ...velocity } });
  return round;
}

const GROUND = vec(0, 606);
const SKY = vec(0, 200);
const CAP = 600;

/** The most speed sideways and overall while keeping something up for a while. */
function fastest(round: State, input: (tick: number) => Input, ticks = 1200): { sideways: number; overall: number } {
  const [player] = round.players;
  let sideways = 0;
  let overall = 0;
  for (let tick = 0; tick < ticks; tick++) {
    run(round, 1, [input(tick)]);
    sideways = Math.max(sideways, Math.abs(player.velocity.x));
    overall = Math.max(overall, length(player.velocity));
  }
  return { sideways, overall };
}

it('running and swinging tops out at the cap', () => {
  const { sideways, overall } = fastest(swinger(GROUND), () => ({ ...shoot, move: 1 }));
  expect(sideways).toBeLessThan(CAP + 1);
  expect(sideways).toBeGreaterThan(CAP - 60);
  // The hop comes on top.
  expect(overall).toBeLessThan(CAP * 1.05);
});

it.each([20, 45, 60, 80])('nobody gets past it sideways with swings %i° up either, jumping or not', degrees => {
  const angle = degrees * Math.PI / 180;
  const aim = vec(Math.cos(angle), -Math.sin(angle));
  for (const jumps of [false, true]) {
    expect(fastest(swinger(GROUND), tick => ({ ...shoot, move: 1, aim, jump: jumps && tick % 20 < 5 })).sideways).toBeLessThan(CAP + 1);
  }
});

it.each([['in the air', SKY], ['on the ground', GROUND]])('somebody faster than the cap is not slowed %s', (_, spot) => {
  const [swung, not] = [shoot, idle].map(input => {
    const round = swinger(spot, vec(1000, 0));
    run(round, 1, [{ ...input, move: 1 }]);
    return round.players[0].velocity.x;
  });
  expect(not).toBeGreaterThan(CAP + 200);
  expect(swung).toBeCloseTo(not, 6);
});

it('from a standstill it is a small hop and a step, and bigger on the ground', () => {
  const [ground, air] = [GROUND, SKY].map(spot => {
    const round = swinger(spot);
    run(round, 1, [{ ...shoot, move: 1 }]);
    return round.players[0].velocity;
  });
  expect(ground.y).toBeLessThan(-100);
  expect(air.y).toBeGreaterThan(0);
  expect(air.x).toBeGreaterThan(240);
  expect(air.x).toBeLessThan(290);
  expect(ground.x).toBeGreaterThan(air.x * 1.2);
});

/** What one swing makes of a speed. */
const swing = (velocity: Vec2, aim: Vec2, grounded = false): Vec2 => {
  const body = { velocity: { ...velocity }, aim, grounded };
  lunge(body, HAMMER);
  return body.velocity;
};

it('pushes harder off the ground, as the floor eats some of it', () => {
  expect(swing(vec(), vec(1, 0)).x).toBe(250);
  expect(swing(vec(), vec(1, 0), true)).toEqual(vec(362.5, -140));
});

it('closes the gap at a slant right after a jump or in a fall, and never goes over the cap up either', () => {
  const slant = Math.SQRT1_2;
  expect(swing(vec(0, -660), vec(slant, -slant))).toEqual(vec(250 * slant, -660));
  expect(swing(vec(0, 1200), vec(slant, slant))).toEqual(vec(250 * slant, 1200));
  expect(swing(vec(0, -500), vec(0, -1)).y).toBe(-CAP);
});

it('a strong hammer goes clearly farther, standing or running', () => {
  for (const speed of [0, 500]) {
    const [usual, strong] = [undefined, 'strong' as const].map(mod => {
      const round = swinger(GROUND, vec(speed, 0), mod);
      run(round, 30, [shoot]);
      return round.players[0].position.x;
    });
    expect(strong / usual).toBeGreaterThan(1.15);
  }
});

it.each([['standing', GROUND, vec()], ['running', GROUND, vec(500, 0)], ['falling', SKY, vec(300, 400)], ['flying fast', SKY, vec(900, -200)]])(
  'bots expect exactly the lunge they get %s', (_, spot, velocity) => {
    const move: Move = { to: 5000, jumps: [], blast: { aim: vec(1, -0.2), below: Infinity } };
    const round = swinger(spot, velocity);
    const [player] = round.players;
    const expected: Vec2[] = [];
    rehearse(round, 0, begin(move, { angle: 0 }), 20, 25, ({ x, y }) => expected.push({ x, y }));
    const play = begin(move, { angle: 0 });
    for (const { x, y } of expected) {
      run(round, 1, [perform(round, player, play, 20)]);
      expect(player.position.x).toBeCloseTo(x, 6);
      expect(player.position.y).toBeCloseTo(y, 6);
    }
    expect(play.fired).toBe(true);
  });
