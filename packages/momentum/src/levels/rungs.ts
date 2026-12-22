import { TILE, TILE_SIZE } from '../heist-types';
import { BLOCK, type Canvas } from './canvas';
import { JUMP_LIMIT, JUMP_UNREACHED, jumpReachRaw, type Passable, RouteMap } from './routes';
import type { TileGrid } from './tile-grid';
import type { Vec2 } from '../types';

const RUNG_WIDTH = 3;
const MOST_RUNGS = 14;

/**
 * Adds ledges until a double jump alone gets from one point to another, so no way in or out
 * depends on hook skill. Each one goes as far along the open route as jumping already reaches.
 * Mutates `canvas`, `grid`, and `passable` in place. False if the way can't be fixed.
 */
export function addRungs(
  canvas: Canvas, grid: TileGrid, passable: Passable, from: Vec2, to: Vec2, initialPath?: readonly number[],
): boolean {
  const start = grid.indexAt(from);
  const goal = grid.indexAt(to);
  let path = initialPath;
  for (let count = 0; count <= MOST_RUNGS; count++) {
    const reach = jumpReachRaw(grid, start, passable, JUMP_LIMIT, goal);
    if (reach[goal] !== JUMP_UNREACHED) return true;
    if (count === MOST_RUNGS) return false;
    if (path === undefined || path.some(tile => !passable[tile])) {
      const route = new RouteMap(grid, start, passable, goal).to(goal);
      if (route === undefined) return false;
      path = route.path;
    }
    const rung = bestRung(canvas, grid, passable, reach, path);
    if (rung === undefined) return false;
    canvas.fill(rung.x, rung.y, RUNG_WIDTH, 1, '=');
    const tileX = rung.x * 2;
    const tileY = rung.y * 2;
    grid.fill(tileX, tileY, RUNG_WIDTH * 2, 1, TILE.steel);
    for (let y = tileY - 1; y <= tileY + 1; y++) {
      passable.fill(0, y * grid.columns + tileX - 1, y * grid.columns + tileX + RUNG_WIDTH * 2 + 1);
    }
  }
  return false;
}

function bestRung(
  canvas: Canvas, grid: TileGrid, passable: Uint8Array, reach: Int16Array, route: readonly number[],
): { x: number; y: number } | undefined {
  let stuck = route.length - 1;
  while (stuck > 0 && reach[route[stuck]] === JUMP_UNREACHED) stuck--;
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
      if (!passable[standing] || reach[standing] === JUMP_UNREACHED) continue;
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
