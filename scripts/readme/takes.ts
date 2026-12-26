import { imitate } from '../../src/party/bots/people';
import { createMatch, type MatchMode } from '../../src/party/shell/match';
import { createRound, step } from '../../src/party/sim';
import type { BotId, Round } from '../../src/party/sim/types';

/** One moment of one round. `scout.ts` finds them, and the same seed always plays out the same way. */
export interface Take {
  mode: Exclude<MatchMode, 'quick'>;
  seed: number;
  /** The tick it starts at. */
  from: number;
  /** What the camera is about, in the world. */
  x: number;
  y: number;
  seconds?: number;
  /** 1 shows a whole 1920 x 1080 map, 2 half of it. */
  zoom?: number;
  /** How far the camera leans towards whoever is near, 0 to 1. */
  follow?: number;
  /** Seat 0 is a person, or rather the beginner that the bots get measured with. Only people throw water balloons. */
  person?: boolean;
}

const BOTS: BotId[] = ['pip', 'zest', 'mochi', 'taffy'];

/** The round of a take, from its start, and what moves it on by a tick. */
export function open({ mode, seed, person }: Pick<Take, 'mode' | 'seed' | 'person'>): { round: Round; advance: () => void } {
  const { event, arena, rules, seed: roundSeed } = createMatch(mode, seed, undefined, {}, false).next();
  const round = createRound({
    event, arena, seed: roundSeed, difficulty: 'hard', ...(rules && { rules }),
    drivers: BOTS.map((bot, seat) => (person && !seat ? { kind: 'human' } : { kind: 'bot', bot })),
  });
  return { round, advance: () => step(round, person ? [imitate('weak', round, 0)] : []) };
}

/** Six modes, each with a picture of its own. */
export const CLIPS: readonly Take[] = [
  { mode: 'cake', seed: 27, from: 610, x: 1630, y: 821, zoom: 2.7, follow: 0.7, seconds: 3.6 },
  { mode: 'boomerang', seed: 15, from: 500, x: 900, y: 774, zoom: 2.4, seconds: 3.4 },
  { mode: 'football', seed: 59, from: 375, x: 430, y: 790, zoom: 2.4, follow: 0.6, seconds: 3.7 },
  { mode: 'meteor', seed: 25, from: 810, x: 999, y: 590, zoom: 2.8, follow: 0.8, seconds: 3.4 },
  { mode: 'vortex', seed: 19, from: 490, x: 410, y: 620, zoom: 2.9, follow: 0.8, seconds: 3.4 },
  { mode: 'bonk', seed: 8, from: 400, x: 1696, y: 640, zoom: 2.9, follow: 0.8, seconds: 3.4 },
];

/** The trailer at the top: one short cut after the other. */
export const REEL: readonly Take[] = [
  { mode: 'cake', seed: 27, from: 650, x: 1630, y: 821, zoom: 2.5, follow: 0.8, seconds: 1.4 },
  { mode: 'joust', seed: 9, from: 1375, x: 720, y: 760, zoom: 2.6, follow: 0.8, seconds: 1.5 },
  { mode: 'boomerang', seed: 15, from: 600, x: 890, y: 774, zoom: 2.2, seconds: 1.4 },
  { mode: 'meteor', seed: 25, from: 815, x: 999, y: 590, zoom: 2.6, follow: 0.8, seconds: 1.4 },
  { mode: 'paint', seed: 12, from: 535, x: 690, y: 700, zoom: 2.4, follow: 0.7, seconds: 1.4 },
  { mode: 'football', seed: 16, from: 1412, x: 1590, y: 770, zoom: 2.2, follow: 0.5, seconds: 1.6 },
];

export const DUCK: Take = { mode: 'dry', seed: 24, from: 610, x: 1090, y: 865, zoom: 2.35, follow: 0.3, seconds: 3.6, person: true };

/** A photo of every mode without a clip: the last frame of the take. */
export const WALL: readonly Take[] = [
  { mode: 'dry', seed: 35, from: 370, x: 1141, y: 699, seconds: 1 },
  { mode: 'moon', seed: 9, from: 370, x: 882, y: 547, seconds: 2 },
  { mode: 'volley', seed: 3, from: 370, x: 867, y: 788, seconds: 2.33 },
  { mode: 'joust', seed: 9, from: 1370, x: 690, y: 737, seconds: 2.33 },
  { mode: 'fuse', seed: 8, from: 370, x: 1157, y: 661, seconds: 3.33 },
  { mode: 'blocker', seed: 33, from: 290, x: 1431, y: 554, seconds: 2 },
  { mode: 'ricochet', seed: 34, from: 650, x: 1224, y: 691, seconds: 0.33 },
  { mode: 'paint', seed: 12, from: 440, x: 683, y: 722, seconds: 1.67 },
  { mode: 'catch', seed: 33, from: 310, x: 1111, y: 665, seconds: 3.33 },
  { mode: 'duos', seed: 7, from: 90, x: 738, y: 758, seconds: 2.33 },
  { mode: 'mayhem', seed: 7, from: 370, x: 822, y: 304, seconds: 0.33 },
  { mode: 'kicker', seed: 23, from: 210, x: 668, y: 611, seconds: 0.67 },
  { mode: 'splash', seed: 32, from: 850, x: 708, y: 639, seconds: 3.33 },
];
