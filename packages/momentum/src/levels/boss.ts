import type { LevelDefinition } from '../heist-types';
import { Random } from '../random';
import { BLOCK, Canvas } from './canvas';
import { CHUNKS, symmetrical } from './chunks';
import { GemLines } from './gems';
import { tiles } from './geometry';
import { pick, shuffle } from './pick';
import { BODY_ROOM, Placer, spreadPoints } from './placer';
import { passableTiles, RouteMap } from './routes';

/** Steel up high to swing from, brittle and TNT down low for the warden to wreck. */
const ARENA = symmetrical(`
  ####...................
  ###.........###........
  ##..........###........
  ............###......##
  .....................##
  ......a.............a..
  .......................
  ====.....======........
  .......................
  ...........d...........
  ......bb..........====.
  ===...bb...............
  ......bb...............
  ......bb.....----------
  ......tt...............
  ==....bb....a..........
  ......bb...............
  .......................
  ..........------...d...
  ====...................
  ................bb.....
  ................bb.....
  ........bb......bb.....
  ===.....bb......tt.....
  ........bb......bb.....
  ........bb......bb.....
  .....c..tt...c..bb...c.
`).split('\n');
const ARENA_WIDTH = ARENA[0].length;
const ARENA_HEIGHT = ARENA.length;

export interface BossOptions {
  readonly seed: number;
  readonly heat: number;
}

export function createBossLevel({ seed, heat }: BossOptions): LevelDefinition {
  const random = new Random(seed ^ 0x1b0555);
  const stretch = pick(random, CHUNKS.filter(chunk => chunk.role === 'long-hall'));
  const columns = ARENA_WIDTH + stretch.art[0].length + 3;
  const canvas = new Canvas(columns, ARENA_HEIGHT + 2, '#');
  canvas.stamp(1, 1, ARENA);
  const stretchTop = 1 + ARENA_HEIGHT - stretch.art.length;
  canvas.stamp(ARENA_WIDTH + 2, stretchTop, stretch.art);
  // The way out, shut until something heavy or fast comes through it.
  canvas.fill(ARENA_WIDTH + 1, stretchTop, 1, stretch.art.length, 'b');
  canvas.fill(ARENA_WIDTH + 1, stretchTop - 1, 1, 1, 't');
  const isMirrored = random.next() < 0.5;
  if (isMirrored) canvas.flip();

  const across = (x: number): number => isMirrored ? columns * BLOCK - x : x;
  const floor = (ARENA_HEIGHT + 1) * BLOCK;
  const spawn = { x: across(5 * BLOCK), y: floor - 14 };
  const core = { x: across((1 + ARENA_WIDTH / 2) * BLOCK), y: (1 + ARENA_HEIGHT * 0.62) * BLOCK };
  const grid = canvas.toTiles();
  const placer = new Placer(random, grid, spawn, []);
  placer.put('warden', { x: across((ARENA_WIDTH - 3.5) * BLOCK), y: floor - BODY_ROOM.warden });
  for (const mark of canvas.find('c')) placer.ground('crate', mark);
  const inArena = new RouteMap(grid, grid.indexAt(core), passableTiles(grid));
  const air = spreadPoints(grid, 24, spawn, inArena.distance);
  const drones = 7 + heat;
  shuffle(random, air).forEach((point, index) => {
    if (index < drones) placer.put('drone', point);
    else if (index < drones + 4) placer.put('popper', point);
    else placer.ground('crate', point);
  });

  const lines = new GemLines(grid, 40);
  for (const mark of canvas.find('a')) lines.swing(mark);
  const exitX = across((columns - 1) * BLOCK - tiles(1.5)) - tiles(1.5);
  return {
    kind: 'boss', name: 'The Warden', theme: 'warden',
    columns: grid.columns, rows: grid.rows, tiles: grid.tiles,
    playerSpawn: spawn, core,
    exit: { x: exitX, y: floor - tiles(8), width: tiles(3), height: tiles(8) },
    enemies: placer.enemies,
    reinforcements: air.slice(0, 14),
    pickups: lines.gems.map(position => ({ kind: 'gem', position })),
    lasers: [], hints: [],
    parSeconds: 45 + heat * 5,
  };
}
