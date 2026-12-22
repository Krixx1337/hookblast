import { TILE_SIZE } from '../heist-types';
import { BLOCK, type Canvas } from './canvas';
import { jumpReach, passableTiles, RouteMap } from './routes';
import type { TileGrid } from './tile-grid';
import type { Vec2 } from '../types';

const RUNG_WIDTH = 3;
const MOST_RUNGS = 14;

/**
 * Adds ledges until a double jump alone gets from one point to another, so no way in or out
 * depends on hook skill. Each one goes as far along the open route as jumping already reaches.
 * False if the way can't be fixed.
 */
export function addRungs(canvas: Canvas, toGrid: () => TileGrid, from: Vec2, to: Vec2): boolean {
  for (let count = 0; count <= MOST_RUNGS; count++) {
    const grid = toGrid();
    const passable = passableTiles(grid);
    const start = grid.indexAt(from);
    const goal = grid.indexAt(to);
    const reach = jumpReach(grid, start, passable);
    if (reach[goal] !== Infinity) return true;
    const route = new RouteMap(grid, start, passable).to(goal);
    if (route === undefined || count === MOST_RUNGS) return false;
    const rung = bestRung(canvas, grid, passable, reach, route.path);
    if (rung === undefined) return false;
    canvas.fill(rung.x, rung.y, RUNG_WIDTH, 1, '=');
  }
  return false;
}

function bestRung(
  canvas: Canvas, grid: TileGrid, passable: Uint8Array, reach: Float64Array, route: readonly number[],
): { x: number; y: number } | undefined {
  let stuck = route.length - 1;
  while (stuck > 0 && reach[route[stuck]] === Infinity) stuck--;
  const near = grid.centre(route[stuck]);
  const middleX = Math.floor(near.x / BLOCK);
  const middleY = Math.floor(near.y / BLOCK);
  let best: { x: number; y: number } | undefined;
  let bestScore = -Infinity;
  for (let y = middleY - 2; y <= middleY + 4; y++) {
    for (let x = middleX - 8; x <= middleX + 6; x++) {
      if (!isFree(canvas, x, y)) continue;
      // The box stands two tiles above the rung's top row.
      const standing = (y * 2 - 2) * grid.columns + x * 2 + RUNG_WIDTH;
      if (!passable[standing] || reach[standing] === Infinity) continue;
      const touchesWall = canvas.get(x - 1, y) === '#' || canvas.get(x + RUNG_WIDTH, y) === '#';
      const away = Math.abs((x + RUNG_WIDTH / 2) * BLOCK - near.x) / TILE_SIZE;
      const score = -y * 2 - Math.max(0, away - 7) - Math.max(0, 4 - away) + (touchesWall ? 3 : 0);
      if (score > bestScore) [best, bestScore] = [{ x, y }, score];
    }
  }
  return best;
}

/** Open around the rung, with a proper lane left on at least one side of it. */
function isFree(canvas: Canvas, x: number, y: number): boolean {
  for (let row = y - 2; row <= y + 2; row++) {
    for (let column = x; column < x + RUNG_WIDTH; column++) if (canvas.get(column, row) !== '.') return false;
  }
  const lane = (from: number): boolean => [0, 1, 2].every(step => canvas.get(from + step, y) === '.');
  const left = lane(x - 3);
  const right = lane(x + RUNG_WIDTH);
  // A gap narrower than a lane next to the rung would be a trap.
  const flush = (column: number): boolean => canvas.get(column, y) !== '.';
  const crowdsCore = canvas.marks.some(({ char, position }) => char === 'x'
    && Math.abs(position.x / BLOCK - x - RUNG_WIDTH / 2) < RUNG_WIDTH && Math.abs(position.y / BLOCK - y) < 3);
  if (crowdsCore) return false;
  return (left || flush(x - 1)) && (right || flush(x + RUNG_WIDTH)) && (left || right);
}
