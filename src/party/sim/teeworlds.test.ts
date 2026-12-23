import { distance, vec, type Vec2 } from '@hookblast/physics';
import { expect, it } from 'vitest';
import { block } from './arenas/arena';
import { idle, room, run } from './fixtures';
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
    const tick = (i + 1) * 6;
    const off = Math.min(...ours.slice(tick - ALLOWED.ticksEarly, tick + ALLOWED.ticksLate + 1).map(position => distance(position, spot)));
    expect(off, `after ${(i + 1) / 10}s`).toBeLessThan(ALLOWED.pixels + gone * ALLOWED.share);
  });
});
