import type { EnemySpawn, LevelDefinition } from '../heist-types';
import type { BodyKind, Vec2 } from '../types';
import { BLOCK, Canvas } from './canvas';
import { GemLines } from './gems';
import { tiles } from './geometry';
import { BODY_ROOM } from './placer';

/**
 * One lesson after another along the top, then the core, then a straight tunnel back underneath.
 * Everything is in characters, 2x2 tiles each. Falling always lands on a way back up.
 */
const COLUMNS = 108;
const ROWS = 24;

type Block = readonly [x: number, y: number, width: number, height: number];

const OPEN: readonly Block[] = [
  [1, 5, 19, 18], // start and the climb out of it
  [20, 1, 6, 10], // first edge
  [26, 1, 12, 16], // pit
  [38, 1, 4, 10], // island
  [42, 1, 12, 16], // pit
  [54, 1, 10, 12], // foot of the high ledge
  [64, 1, 16, 5], // runway
  [80, 1, 19, 10], // crates and drones
  [99, 1, 8, 22], // drop to the core
  [21, 18, 78, 5], // tunnel back
];

const STEEL: readonly Block[] = [
  [9, 21, 2, 2],
  [29, 1, 2, 6], [34, 1, 2, 6], [47, 1, 2, 6],
  [58, 1, 3, 1],
  [30, 18, 3, 1], [42, 18, 3, 1], [54, 18, 3, 1], [66, 18, 3, 1], [78, 18, 3, 1], [90, 18, 3, 1],
];

const LEDGES: readonly Block[] = [
  [14, 19, 6, 1], [8, 15, 5, 1], [15, 11, 5, 1],
  [26, 14, 3, 1], [42, 14, 3, 1],
  // The slow way back over the high ledge.
  [61, 9, 3, 1], [80, 8, 3, 1],
  [99, 11, 2, 1], [99, 15, 2, 1], [105, 19, 2, 1],
];

const BRITTLE: readonly Block[] = [[76, 3, 2, 3], [20, 18, 1, 5], [60, 21, 1, 2]];

const HINTS: readonly (readonly [Block, string])[] = [
  [[1, 16, 8, 7], 'Run with {move}. Jump with {jump}.'],
  [[9, 5, 11, 18], 'Press {jump} again in the air to reach the ledges.'],
  [[20, 1, 6, 10], 'Aim up with {aim}. Hold {hook} and swing across.'],
  [[26, 13, 12, 4], 'Missed? Climb out on the left and swing again.'],
  [[38, 1, 4, 10], 'Hold {hook} through the swing. Let go as you rise.'],
  [[42, 13, 12, 4], 'Missed? Climb out on the left and swing again.'],
  [[54, 1, 10, 12], 'Too high? Aim at the floor, then {jump} and {fire} together.'],
  [[64, 1, 12, 5], 'Fire behind you and ram the brittle wall at full speed.'],
  [[80, 1, 9, 10], 'Hold {hook} on a crate to catch it. Let go to throw.'],
  [[89, 1, 10, 10], 'Glowing means fast enough to kill. Slam into the drones!'],
  [[99, 1, 8, 16], 'Touch the core, then get out before it all collapses.'],
  [[60, 18, 39, 5], 'Fire behind you. Faster!'],
  [[21, 18, 39, 5], 'Smash through the brittle wall. The way out is behind it.'],
];

const at = (x: number, y: number): Vec2 => ({ x: x * BLOCK, y: y * BLOCK });

export function createTrainingLevel(): LevelDefinition {
  const canvas = new Canvas(COLUMNS, ROWS, '#');
  for (const [blocks, char] of [[OPEN, '.'], [STEEL, '#'], [LEDGES, '='], [BRITTLE, 'b']] as const) {
    for (const [x, y, width, height] of blocks) canvas.fill(x, y, width, height, char);
  }
  const grid = canvas.toTiles();
  const flier = (x: number, y: number): EnemySpawn => ({ kind: 'drone', position: at(x, y) });
  const standing = (kind: BodyKind, x: number, floor: number): EnemySpawn =>
    ({ kind, position: { x: x * BLOCK, y: floor * BLOCK - BODY_ROOM[kind] } });

  const lines = new GemLines(grid, 60);
  for (const middle of [at(30, 9.6), at(35, 9.6), at(48, 9.6)]) lines.swing(middle);
  lines.trail([at(62, 10), at(62, 8), at(62, 6), at(62, 4)]);
  lines.smash({ x: 76.5, y: 3, vertical: false });
  lines.smash({ x: 20, y: 20, vertical: false });
  for (let x = 28; x < 96; x += 12) lines.trail([0, 1, 2, 3].map(step => at(x + step, 21)));

  return {
    kind: 'training', name: 'Training Vault', theme: 'training',
    columns: grid.columns, rows: grid.rows, tiles: grid.tiles,
    playerSpawn: { x: 4 * BLOCK, y: 23 * BLOCK - 14 },
    exit: { x: BLOCK, y: 23 * BLOCK - tiles(6), width: tiles(3), height: tiles(6) },
    core: at(103, 20),
    enemies: [
      standing('crate', 82, 11), standing('crate', 84, 11), standing('crate', 86, 11),
      flier(88, 7), flier(91, 8), flier(93.5, 8), flier(96, 8),
    ],
    reinforcements: [at(103, 5), at(90, 4), at(48, 9), at(32, 9)],
    pickups: lines.gems.map(position => ({ kind: 'gem', position })),
    lasers: [],
    hints: HINTS.map(([[x, y, width, height], text]) => (
      { area: { x: x * BLOCK, y: y * BLOCK, width: width * BLOCK, height: height * BLOCK }, text })),
    parSeconds: 90,
  };
}
