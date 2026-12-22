import type { LevelDefinition } from '../heist-types';
import { Random } from '../random';
import { BLOCK, Canvas } from './canvas';
import { symmetrical } from './chunks';
import { GemLines } from './gems';
import { shuffle } from './pick';
import { Placer, spreadPoints } from './placer';
import { passableTiles, RouteMap } from './routes';

/** Every anchor is one swing from the next. The floor is there to be missed. */
const ARENA = symmetrical(`
  #####...................
  ###.........###.........
  ##..........###.......##
  ......................##
  .....##.................
  .....##.....a.......a...
  ........................
  =.........o.............
  ....a.....o......=====..
  ..............a.........
  ..####..................
  ...........d............
  .........====...........
  o.................tt....
  o.................tt...#
  .....a.........a.......#
  ...===.................#
  ........................
  ............##.....d....
  ............##..........
  ===................a....
  .......oo...d...........
  ..................====..
  ...c....................
  ..w........c............
  .....^^^^^......^^^^^...
`).split('\n');

export function createRushLevel({ seed }: { readonly seed: number }): LevelDefinition {
  const random = new Random(seed ^ 0x4a5b00);
  const canvas = new Canvas(ARENA[0].length + 2, ARENA.length + 2, '#');
  canvas.stamp(1, 1, ARENA);
  const grid = canvas.toTiles();
  const spawn = { x: 21 * BLOCK, y: 23 * BLOCK - 14 };
  const placer = new Placer(random, grid, spawn, []);
  const open = new RouteMap(grid, grid.indexAt({ x: spawn.x, y: spawn.y - BLOCK }), passableTiles(grid));
  const air = spreadPoints(grid, 32, spawn, open.distance);
  placer.greet({ x: spawn.x + 6 * BLOCK, y: spawn.y - 4 * BLOCK }, { x: spawn.x + BLOCK, y: spawn.y - 10 });
  for (const mark of shuffle(random, canvas.find('w'))) placer.ground('bruiser', mark);
  for (const mark of shuffle(random, canvas.find('d'))) placer.chain(['drone', 'drone', 'drone'], mark, { x: 1, y: 0 });
  for (const mark of canvas.find('c')) placer.ground('crate', mark);
  shuffle(random, air).forEach((point, index) => {
    if (index < 7) placer.put('drone', point);
    else if (index < 12) placer.put('popper', point);
    else if (index < 14) placer.ground('bruiser', point);
    else if (index < 22) placer.ground('crate', point);
  });
  const lines = new GemLines(grid, 64);
  for (const mark of canvas.find('a')) lines.swing(mark);
  return {
    kind: 'rush', name: 'Rush', theme: 'rush',
    columns: grid.columns, rows: grid.rows, tiles: grid.tiles,
    playerSpawn: spawn,
    enemies: placer.enemies,
    reinforcements: air,
    pickups: lines.gems.map(position => ({ kind: 'gem', position })),
    lasers: [], hints: [],
    parSeconds: 180,
  };
}
