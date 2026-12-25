import { BELT, LOW_GRAVITY, TILE } from '../tuning';
import type { Arena, Layout } from './arena';
import { belt, box, gridOf, hold, line, on, over, spring } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const COURT_FLOOR_ROW = 30;
const { both } = gridOf(SIZE);

const COURTS: (() => Layout)[] = [
  // Spring Court: tall 23-tile airy ceiling, angled back-corner floor springs that launch players and the ball, and four spike anchors.
  () => ({
    // `blocks[0]` must stay the flat solid floor: `volleyball.ts` checks `blocks[0].y` for landing points.
    blocks: [
      box('solid', 0, COURT_FLOOR_ROW, 60, 4),
      box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 8),
      box('solid', -1, -1, 1, 35),
      box('solid', 60, -1, 1, 35),
      ...both([
        spring(3, 29, 3, 1, { x: 0.4, y: -1 }),
        hold(11, 19), hold(22, 15),
      ]),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(11, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(48, COURT_FLOOR_ROW)],
    crates: over(13, 23, 36, 46),
  }),
  // Float Net: low-gravity bubble centered over the net, mid-height side wall bumpers, and inward backcourt conveyor strips.
  () => ({
    blocks: [
      box('solid', 0, COURT_FLOOR_ROW, 60, 4),
      box('net', 29, 22, 2, 8),
      box('solid', 0, -1, 60, 10),
      box('solid', -1, -1, 1, 35),
      box('solid', 60, -1, 1, 35),
      ...both([
        box('bumper', 0, 15, 2, 6),
        belt(3, 29, 6, BELT.speed),
        hold(10, 18), hold(23, 15),
      ]),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(11, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(48, COURT_FLOOR_ROW)],
    crates: over(13, 23, 36, 46),
    areas: [{ x: line(30), y: 16 * TILE, radius: 220, change: LOW_GRAVITY }],
  }),
];

/** Volley court variants: tall court with angled back-corner launch springs, or a low-G net bubble with wall bumpers and floor belts. */
export const atoll: Arena = {
  id: 'atoll',
  name: 'Spring Court',
  event: 'volley',
  size: SIZE,
  build: roll => COURTS[Math.floor(roll() * COURTS.length)](),
};
