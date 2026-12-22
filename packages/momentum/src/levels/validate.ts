import { TILE, TILE_SIZE, type LevelDefinition, type LevelKind } from '../heist-types';
import type { Vec2 } from '../types';
import { isNear, tiles } from './geometry';
import { BODY_ROOM, SAFE_START } from './placer';
import { canJumpReach, dropsOntoSpikes, JUMP_LIMIT, passableTiles, RouteMap } from './routes';
import { TileGrid } from './tile-grid';

const PLAYER_HALF = 14;
/** How long the way out through brittle may be, next to the open one. Training's is straight more than short. */
const SHORTCUT_SHARE = { vault: 0.8, training: 0.95 };
const MOST = { enemies: 70, gems: 80, hearts: 1, weapons: 1, lasers: 8 };
const FEWEST_GEMS: Readonly<Record<LevelKind, number>> = { vault: 35, boss: 15, rush: 30, training: 20 };
const BOSS_STRETCH = 2500;
/** Training is where you learn to go higher than a double jump. */
const TRAINING_LIMIT = 15;

/** Everything wrong with a level, in words. Empty is good. */
export function validateLevel(level: LevelDefinition): string[] {
  const problems: string[] = [];
  const grid = new TileGrid(level.columns, level.rows, level.tiles);
  if (level.tiles.length !== level.columns * level.rows) return ['tiles do not fill the grid'];
  if (level.tiles.some(tile => tile > TILE.bouncer)) problems.push('unknown tile');
  problems.push(...checkShape(grid), ...checkContents(level, grid));
  if (!(level.parSeconds > 0)) problems.push('no par');
  if (level.kind === 'vault' || level.kind === 'training') problems.push(...checkRoutes(level, grid));
  if (level.kind === 'boss') problems.push(...checkBoss(level, grid));
  return problems;
}

function checkShape(grid: TileGrid): string[] {
  const problems: string[] = [];
  const isSolid = (column: number, row: number): boolean => !grid.isOpen(column, row);
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      const isBorder = row === 0 || column === 0 || row === grid.rows - 1 || column === grid.columns - 1;
      if (isBorder) {
        if (grid.at(column, row) !== TILE.steel) problems.push(`open border at ${column},${row}`);
        continue;
      }
      const beside = [isSolid(column - 1, row), isSolid(column + 1, row), isSolid(column, row - 1), isSolid(column, row + 1)];
      if (isSolid(column, row) && !beside.includes(true)) problems.push(`lone tile at ${column},${row}`);
      if (!isSolid(column, row) && (beside[0] && beside[1] || beside[2] && beside[3])) problems.push(`one-tile gap at ${column},${row}`);
    }
  }
  return problems;
}

function checkContents(level: LevelDefinition, grid: TileGrid): string[] {
  const problems: string[] = [];
  const needRoom = (what: string, position: Vec2, half: number): void => {
    if (!grid.hasRoom(position, half - 0.01)) problems.push(`${what} is blocked at ${Math.round(position.x)},${Math.round(position.y)}`);
  };
  needRoom('spawn', level.playerSpawn, PLAYER_HALF);
  if (level.core) needRoom('core', level.core, 40);
  if (level.exit && !grid.isClear(level.exit)) problems.push('exit is blocked');
  if (level.kind !== 'rush' && (!level.core || !level.exit)) problems.push('no core or exit');

  const reachable = smashingReachable(grid, grid.indexAt(level.playerSpawn));

  for (const { kind, position, weapon } of level.pickups) {
    needRoom(kind, position, 12);
    if (!reachable[grid.indexAt(position)]) problems.push(`${kind} is unreachable at ${Math.round(position.x)},${Math.round(position.y)}`);
    if ((kind === 'weapon') !== (weapon !== undefined)) problems.push(`${kind} pickup with weapon ${weapon}`);
  }
  const count = (kind: string): number => level.pickups.filter(pickup => pickup.kind === kind).length;
  if (count('gem') < FEWEST_GEMS[level.kind] || count('gem') > MOST.gems) problems.push(`${count('gem')} gems`);
  if (count('heart') > MOST.hearts) problems.push('too many hearts');
  if (count('weapon') > MOST.weapons) problems.push('too many weapons');

  if (level.enemies.length > MOST.enemies) problems.push(`${level.enemies.length} enemies`);
  const nearStart = level.enemies.filter(({ position }) => isNear(position, level.playerSpawn, SAFE_START)).map(({ kind }) => kind);
  if (nearStart.length > 2 || new Set(nearStart).size < nearStart.length || nearStart.some(kind => kind !== 'drone' && kind !== 'crate')) {
    problems.push(`${nearStart.join(', ')} near the start`);
  }
  for (let i = 0; i < level.enemies.length; i++) {
    const { kind, position, normal } = level.enemies[i];
    needRoom(kind, position, BODY_ROOM[kind]);
    if (!reachable[grid.indexAt(position)]) problems.push(`${kind} is unreachable at ${Math.round(position.x)},${Math.round(position.y)}`);
    for (let j = i + 1; j < level.enemies.length; j++) {
      const other = level.enemies[j];
      if (isNear(position, other.position, BODY_ROOM[kind] + BODY_ROOM[other.kind])) {
        problems.push(`${kind} and ${other.kind} overlap`);
      }
    }
    if (kind !== 'turret') continue;
    if (!normal || Math.abs(normal.x) + Math.abs(normal.y) !== 1) problems.push('turret without a normal');
    else if (grid.tiles[grid.indexAt({ x: position.x - normal.x * TILE_SIZE, y: position.y - normal.y * TILE_SIZE })] !== TILE.steel) problems.push('turret off its wall');
  }
  if (level.kind === 'boss' && level.enemies.filter(({ kind }) => kind === 'warden').length !== 1) problems.push('needs one warden');

  if (level.reinforcements.length < (level.kind === 'training' ? 2 : 8)) problems.push('too few reinforcement points');
  for (const point of level.reinforcements) {
    needRoom('reinforcement', point, 40);
    if (!reachable[grid.indexAt(point)]) problems.push(`reinforcement is unreachable at ${Math.round(point.x)},${Math.round(point.y)}`);
  }

  if (level.lasers.length > MOST.lasers) problems.push('too many lasers');
  for (const { from, to, periodSeconds, onSeconds } of level.lasers) {
    if (!grid.seesLine(from, to)) problems.push('laser through a wall');
    if (from.x !== to.x && from.y !== to.y) problems.push('slanted laser');
    if (periodSeconds - onSeconds < 1.2) problems.push('laser leaves no time to pass');
  }
  return problems;
}

/** Tiles reachable from `start` through open or breakable space. */
function smashingReachable(grid: TileGrid, start: number): Uint8Array {
  const { columns, tiles } = grid;
  const seen = new Uint8Array(tiles.length);
  const canEnter = (tile: number): boolean =>
    tile === TILE.empty || tile === TILE.brittle || tile === TILE.safe || tile === TILE.tnt;
  if (start < 0 || start >= tiles.length || !canEnter(tiles[start])) return seen;
  const queue = new Int32Array(tiles.length);
  let head = 0;
  let tail = 0;
  seen[start] = 1;
  queue[tail++] = start;
  const offsets = [1, -1, columns, -columns];
  while (head < tail) {
    const from = queue[head++];
    for (let d = 0; d < 4; d++) {
      const to = from + offsets[d];
      if (to < 0 || to >= tiles.length || seen[to] || !canEnter(tiles[to])) continue;
      seen[to] = 1;
      queue[tail++] = to;
    }
  }
  return seen;
}

/** The middle of a 3x3 box standing where the player stands. */
const standingTile = (grid: TileGrid, feet: Vec2): number => grid.indexAt({ x: feet.x, y: feet.y - tiles(1.5) });

function checkRoutes(level: LevelDefinition, grid: TileGrid): string[] {
  if (!level.core || !level.exit) return [];
  const problems: string[] = [];
  const { exit } = level;
  const start = standingTile(grid, { x: level.playerSpawn.x, y: level.playerSpawn.y + PLAYER_HALF });
  const door = standingTile(grid, { x: exit.x + exit.width / 2, y: exit.y + exit.height });
  const core = grid.indexAt(level.core);
  const passable = passableTiles(grid);
  const wayIn = new RouteMap(grid, start, passable, core).to(core);
  const wayOut = new RouteMap(grid, core, passable, door).to(door);
  if (!wayIn || !wayOut) return ['no open route between door and core'];

  const isTraining = level.kind === 'training';
  const limit = isTraining ? TRAINING_LIMIT : JUMP_LIMIT;
  if (!canJumpReach(grid, start, passable, core, limit)) problems.push('core needs a climb nothing helps with');
  if (!canJumpReach(grid, core, passable, door, limit)) problems.push('way out needs a climb nothing helps with');
  if (dropsOntoSpikes(grid, wayIn) || dropsOntoSpikes(grid, wayOut)) problems.push('a drop on the route ends in spikes');

  const smashing = new RouteMap(grid, core, passableTiles(grid, true), door).to(door);
  if (!smashing || smashing.length > wayOut.length * SHORTCUT_SHARE[isTraining ? 'training' : 'vault']) problems.push('no shortcut worth smashing');
  return problems;
}

function checkBoss(level: LevelDefinition, grid: TileGrid): string[] {
  if (!level.core || !level.exit) return [];
  const start = grid.indexAt(level.core);
  const door = standingTile(grid, { x: level.exit.x + level.exit.width / 2, y: level.exit.y + level.exit.height });
  if (new RouteMap(grid, start, passableTiles(grid), door).to(door)) return ['the way out is not closed'];
  const smashingPassable = passableTiles(grid, true);
  const smashing = new RouteMap(grid, start, smashingPassable, door).to(door);
  if (!smashing || smashing.length < BOSS_STRETCH) return ['the way out is missing or too short'];
  const problems: string[] = [];
  if (!canJumpReach(grid, start, smashingPassable, door, JUMP_LIMIT)) problems.push('boss way out needs a climb nothing helps with');
  if (dropsOntoSpikes(grid, smashing)) problems.push('boss way out drops onto spikes');
  return problems;
}
