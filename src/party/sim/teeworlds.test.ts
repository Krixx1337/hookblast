import { add, distance, length, normalizeOrZero, scale, sub, vec, type Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { block } from './arenas/arena';
import { idle, only, room, run, shoot } from './fixtures';
import type { State } from './state';
import type { Input } from './types';

/**
 * Where a tee is every tenth of a second in real Teeworlds, from a start at x 0 between a ceiling at y 0 and a floor
 * at y 1000. The numbers come from CCharacterCore::Tick, Move and Quantize (src/game/gamecore.cpp) with the defaults of
 * tuning.h, as in krx-client e67b49dd (DDNet), at 50 ticks a second. They were made on 2026-12-24 with a port of those
 * functions to TypeScript, checked against that source line by line, not with the C++ itself.
 */
interface Recorded { start: Vec2; speed?: Vec2; keys(seconds: number): Partial<Input>; path: [number, number][] }

const ahead = vec(1, -1);
const up = vec(0, -1);
const FLOOR_Y = 986;

const RUNS: Record<string, Recorded> = {
  'running': {
    start: vec(0, FLOOR_Y), keys: () => ({ move: 1 }),
    path: [[30, 986], [80, 986], [130, 986], [180, 986], [230, 986], [280, 986], [330, 986], [380, 986], [430, 986], [480, 986]],
  },
  'stopping': {
    start: vec(0, FLOOR_Y), speed: vec(500, 0), keys: () => ({}),
    path: [[10, 986], [10, 986], [10, 986], [10, 986], [10, 986], [10, 986], [10, 986], [10, 986], [10, 986], [10, 986]],
  },
  'a jump': {
    start: vec(0, FLOOR_Y), keys: seconds => ({ jump: seconds < 0.1 }),
    path: [[0, 925], [0, 876], [0, 840], [0, 816], [0, 805], [0, 806], [0, 820], [0, 846], [0, 885], [0, 936]],
  },
  'a running double jump': {
    start: vec(0, FLOOR_Y), keys: seconds => ({ move: 1, jump: seconds < 0.1 || seconds >= 0.4 && seconds < 0.5 }),
    path: [[20, 925], [45, 876], [70, 840], [95, 816], [120, 762], [145, 721], [170, 692], [195, 676], [220, 672], [245, 681]],
  },
  'flying fast': {
    start: vec(0, 300), speed: vec(1200, -400), keys: () => ({ move: 1 }),
    path: [[105, 269], [210, 250], [318, 244], [427, 250], [532, 269], [637, 300], [742, 344], [847, 400], [952, 469], [1057, 550]],
  },
  'turning in the air': {
    start: vec(0, 300), speed: vec(600, -400), keys: () => ({ move: -1 }),
    path: [[38, 269], [39, 250], [15, 244], [-10, 250], [-35, 269], [-60, 300], [-85, 344], [-110, 400], [-135, 469], [-160, 550]],
  },
  'a hook straight up': {
    start: vec(0, 300), keys: () => ({ hook: true, aim: up }),
    path: [[0, 300], [0, 249], [0, 184], [0, 119], [0, 55], [0, 15], [0, 26], [0, 50], [0, 41], [0, 15]],
  },
  'a hook ahead, steering along': {
    start: vec(0, 250), keys: () => ({ move: 1, hook: true, aim: ahead }),
    path: [[26, 252], [85, 230], [151, 211], [221, 200], [291, 186], [356, 156], [403, 101], [423, 31], [423, 16], [405, 23]],
  },
  'a swing, let go halfway': {
    start: vec(0, 250), speed: vec(300, 0), keys: seconds => ({ move: 1, hook: seconds < 0.4, aim: ahead }),
    path: [[36, 252], [100, 228], [165, 214], [234, 203], [304, 202], [374, 213], [444, 237], [514, 273], [584, 322], [650, 383]],
  },
  'a hook that falls short': {
    start: vec(0, 400), keys: () => ({ hook: true, aim: up }),
    path: [[0, 409], [0, 430], [0, 464], [0, 510], [0, 569], [0, 640], [0, 724], [0, 820], [0, 929], [0, 986]],
  },
};

/** Our 60 ticks a second fall a little before or after their 50, and our hook starts to pull 15 to 30 ms later. */
const ALLOWED = { pixels: 5, share: 0.02, ticksEarly: 1, ticksLate: 2 };

/** How far off we are from where a tee is this many tenths of a second in, give or take those ticks. `ours` has where we were every tick. */
const offBy = (ours: readonly Vec2[], tenths: number, spot: Vec2): number =>
  Math.min(...ours.slice(tenths * 6 - ALLOWED.ticksEarly, tenths * 6 + ALLOWED.ticksLate + 1).map(position => distance(position, spot)));

it.each(Object.entries(RUNS))('moves like Teeworlds: %s', (_, { start, speed = vec(), keys, path }) => {
  const round = room([start], [block('solid', -3000, 1000, 6000, 64), block('solid', -3000, -64, 6000, 64)], 'playground');
  round.water = undefined;
  const [player] = round.players;
  player.velocity = { ...speed };
  const ours = [{ ...player.position }];
  for (let tick = 0; tick < path.length * 6 + ALLOWED.ticksLate; tick++) {
    run(round, 1, [{ ...idle, ...keys((tick + 0.01) / 60) }]);
    ours.push({ ...player.position });
  }
  let gone = 0;
  path.forEach(([x, y], i) => {
    const spot = vec(x, y);
    gone += distance(spot, i ? vec(...path[i - 1]) : start);
    expect(offBy(ours, i + 1, spot), `after ${(i + 1) / 10}s`).toBeLessThan(ALLOWED.pixels + gone * ALLOWED.share);
  });
});

/** Two tees in the air, the first with its hook in the second. Neither presses left or right. */
interface Tee { at: Vec2; speed: Vec2 }

/**
 * One of their 50 ticks a second, speeds in pixels a tick, from the same source: gravity and friction out of
 * CCharacterCore::Tick, the hook influence of TickDeferred, and Move with its velocity ramp. They never touch here, so
 * bodies bumping is left out, and so is rounding to whole pixels.
 */
function theirTick([holder, held]: [Tee, Tee]): void {
  const LENGTH = 380, ACCEL = 3, SPEED = 15, BODY = 28;
  for (const tee of [holder, held]) tee.speed = vec(tee.speed.x * 0.95, tee.speed.y + 0.5);
  const apart = distance(holder.at, held.at);
  if (apart > BODY * 1.5) {
    const way = normalizeOrZero(sub(holder.at, held.at));
    const accel = ACCEL * (apart / LENGTH);
    const saturated = (now: number, more: number) => more < 0 ? (now < -SPEED ? now : Math.max(-SPEED, now + more)) : now > SPEED ? now : Math.min(SPEED, now + more);
    held.speed = vec(saturated(held.speed.x, accel * way.x * 1.5), saturated(held.speed.y, accel * way.y * 1.5));
    holder.speed = vec(saturated(holder.speed.x, -accel * way.x * 0.25), saturated(holder.speed.y, -accel * way.y * 0.25));
  }
  for (const tee of [holder, held]) {
    const fast = length(tee.speed) * 50;
    const ramp = fast < 550 ? 1 : 1 / 1.4 ** ((fast - 550) / 2000);
    tee.at = add(tee.at, vec(tee.speed.x * ramp, tee.speed.y));
  }
}

/**
 * The force and the top speed are theirs, but we move between friction and pull and they move after both. So in the
 * air our rope drags at 720 px/s where theirs does 750, and somebody comes in a little slower. On a floor friction is
 * much stronger, so there somebody who just stands comes in about half as fast as theirs. Not tested here.
 */
const PULL_SHARE = 0.05;

it.each([
  ['level', vec(300, 0), vec()],
  ['hanging below', vec(0, 300), vec()],
  ['up at a slant', vec(200, -200), vec()],
  ['flying away', vec(150, 0), vec(500, -200)],
  // Faster than the hook drags.
  ['already coming in fast', vec(350, 0), vec(-900, -100)],
])('a hook pulls a rival like Teeworlds: %s', (_, offset, velocity) => {
  const start = vec(0, 300);
  const round = room([start, vec(200, 300)], [block('solid', -3000, 3000, 6000, 64)], 'playground');
  round.water = undefined;
  const grip = { ...idle, hook: true };
  let grabbed = false;
  for (let tick = 0; tick < 20 && !grabbed; tick++) grabbed = only(run(round, 1, [grip]), 'grab').length > 0;
  expect(grabbed).toBe(true);
  // Only the pull counts here, so both start from the moment it has them.
  const [holder, held] = round.players;
  Object.assign(holder, { position: { ...start }, velocity: vec() });
  Object.assign(held, { position: add(start, offset), velocity: { ...velocity } });
  const tees: [Tee, Tee] = [{ at: start, speed: vec() }, { at: add(start, offset), speed: scale(velocity, 1 / 50) }];
  const ours = [[{ ...holder.position }], [{ ...held.position }]];
  for (let tick = 0; tick < 24 + ALLOWED.ticksLate; tick++) {
    run(round, 1, [grip]);
    ours[0].push({ ...holder.position });
    ours[1].push({ ...held.position });
  }
  const gone = [0, 0];
  let compared = 0;
  for (let tenth = 1; tenth <= 4; tenth++) {
    for (let tick = 0; tick < 5; tick++) {
      const before = tees.map(({ at }) => at);
      theirTick(tees);
      tees.forEach(({ at }, i) => { gone[i] += distance(at, before[i]); });
    }
    // Close by, bodies bump.
    if (distance(tees[0].at, tees[1].at) < 60) break;
    tees.forEach(({ at }, i) => {
      expect(offBy(ours[i], tenth, at), `${i ? 'held' : 'holder'} after ${tenth / 10}s`).toBeLessThan(ALLOWED.pixels + gone[i] * PULL_SHARE);
    });
    compared++;
  }
  expect(compared).toBeGreaterThan(1);
});

/** CCharacter::FireWeapon (src/game/server/entities/character.cpp), hammer_strength 1. It adds this much, however often. */
const theirHammer = (way: Vec2): Vec2 => scale(add(scale(normalizeOrZero(add(normalizeOrZero(way), vec(0, -1.1))), 10), vec(0, -1)), 50);

/** A real swing at somebody standing next to you: the speed it gives them, and how much wobblier they get. */
function swingAt(wobble: number, event: 'playground' | 'dry' = 'playground'): { power: number; more: number } {
  const round = room([vec(300, 606), vec(360, 606)], undefined, event) as State;
  Object.assign(round.players[0], { weapon: 'hammer' });
  round.players[1].wobble = wobble;
  const [hit] = only(run(round, 1, [shoot]), 'hit');
  expect(hit).toMatchObject({ seat: 1, weapon: 'hammer' });
  return { power: hit.power, more: hit.wobble - wobble };
}
const bonk = (...at: Parameters<typeof swingAt>): number => swingAt(...at).power;

/** Ours is different on purpose: hits build up, so the first is about theirs and the later ones are not. */
it('a hammer hits a fresh rival a little harder than Teeworlds, and a wobbly one a lot', () => {
  const theirs = length(theirHammer(vec(1, 0)));
  expect(theirs).toBeCloseTo(538, 0);
  expect(bonk(0) / theirs).toBeGreaterThan(1);
  expect(bonk(0) / theirs).toBeLessThan(1.15);
  expect(bonk(0.5) / theirs).toBeCloseTo(1050 / 538, 1);
  expect(bonk(1) / theirs).toBeCloseTo(1500 / 538, 1);
  expect(swingAt(0).more).toBeCloseTo(0.18);
});

it('Last One Dry has a harder hammer, to get people into the water', () => {
  expect(bonk(0, 'dry')).toBe(780);
  expect(bonk(1, 'dry')).toBe(2130);
  expect(swingAt(0, 'dry').more).toBeCloseTo(0.24);
});
