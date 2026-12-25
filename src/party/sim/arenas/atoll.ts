import type { Arena, Layout } from './arena';
import { box, gridOf, hold, on, over, spring } from './grid';

const SIZE = { cols: 60, rows: 33.75 };
const COURT_FLOOR_ROW = 30;
const { both } = gridOf(SIZE);

const COURTS: (() => Layout)[] = [
  // Spring Court: tall 23-tile airy ceiling, angled back-corner floor springs that launch players and the ball, and two high spike anchors.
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
        hold(22, 15),
      ]),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(11, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(48, COURT_FLOOR_ROW)],
    crates: over(13, 23, 36, 46),
  }),
  // High Net: taller 10-tile net with a high 23-tile ceiling and two mid-court anchors for big lobs and steep spikes.
  () => ({
    blocks: [
      box('solid', 0, COURT_FLOOR_ROW, 60, 4),
      box('net', 29, 20, 2, 10),
      box('solid', 0, -1, 60, 8),
      box('solid', -1, -1, 1, 35),
      box('solid', 60, -1, 1, 35),
      ...both([
        hold(12, 18),
      ]),
    ],
    spawns: [on(21, COURT_FLOOR_ROW), on(11, COURT_FLOOR_ROW), on(38, COURT_FLOOR_ROW), on(48, COURT_FLOOR_ROW)],
    crates: over(13, 23, 36, 46),
  }),
];

/** Volley court variants: tall court with angled back-corner launch springs, or a taller high-net court. */
export const atoll: Arena = {
  id: 'atoll',
  name: 'Spring Court',
  event: 'volley',
  size: SIZE,
  build: roll => COURTS[Math.floor(roll() * COURTS.length)](),
};
