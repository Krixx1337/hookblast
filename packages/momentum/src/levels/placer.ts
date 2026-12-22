import { TILE, TILE_SIZE, type EnemySpawn, type LaserDefinition } from '../heist-types';
import type { Random } from '../random';
import type { BodyKind, Vec2 } from '../types';
import { closest, isNear, tiles } from './geometry';
import { shuffle } from './pick';
import type { TileGrid } from './tile-grid';

/** Px kept free of enemies around the start, apart from the first drone and crate. */
export const SAFE_START = 700;
/** Room each kind needs, half size in px. Generous, so nothing spawns touching a wall. */
export const BODY_ROOM: Readonly<Record<BodyKind, number>> = {
  drone: 20, crate: 14, popper: 26, turret: 14, bruiser: 28, hunter: 24, warden: 84,
};
/** Turrets sit this far off their wall, centre to surface. */
export const TURRET_OFFSET = 16;

/** Puts enemies into a finished grid, refusing spots that are blocked, crowded or too near the start. */
export class Placer {
  readonly enemies: EnemySpawn[] = [];

  constructor(
    private readonly random: Random,
    private readonly grid: TileGrid,
    private readonly spawn: Vec2,
    /** Points along the way in. */
    private readonly route: readonly Vec2[],
  ) {}

  put(kind: BodyKind, position: Vec2, spacing = 72): boolean {
    if (isNear(position, this.spawn, SAFE_START) || !this.fits(kind, position, spacing)) return false;
    this.enemies.push({ kind, position });
    return true;
  }

  /** The drone and crate you can play with before anything happens. */
  greet(drone: Vec2, crate: Vec2): void {
    if (this.fits('drone', drone, 0)) this.enemies.push({ kind: 'drone', position: drone });
    const settled = this.grid.settle(crate, BODY_ROOM.crate);
    if (this.fits('crate', settled, 0)) this.enemies.push({ kind: 'crate', position: settled });
  }

  /** Fliers in a row, spaced so one pass at speed can take them all. */
  chain(kinds: readonly BodyKind[], middle: Vec2, heading: Vec2): number {
    const start = -(kinds.length - 1) / 2;
    let placed = 0;
    kinds.forEach((kind, index) => {
      const along = (start + index) * tiles(4);
      if (this.put(kind, { x: middle.x + heading.x * along, y: middle.y + heading.y * along })) placed++;
    });
    return placed;
  }

  /** Something standing on the ground below a point, on a floor wide enough to walk. */
  ground(kind: 'crate' | 'bruiser', above: Vec2): boolean {
    if (!this.grid.isOpen(Math.floor(above.x / TILE_SIZE), Math.floor(above.y / TILE_SIZE))) return false;
    const position = this.grid.settle(above, BODY_ROOM[kind]);
    const row = Math.round((position.y + BODY_ROOM[kind]) / TILE_SIZE);
    const column = Math.floor(position.x / TILE_SIZE);
    const half = kind === 'bruiser' ? 4 : 1;
    for (let x = column - half; x <= column + half; x++) {
      const below = this.grid.at(x, row);
      if (below === TILE.empty || below === TILE.spikes || below === TILE.bouncer || !this.grid.isOpen(x, row - 1)) return false;
    }
    return this.put(kind, position, kind === 'bruiser' ? tiles(14) : 48);
  }

  /** Turrets on walls and ceilings that overlook the route, spread out. */
  turrets(count: number): void {
    const { grid } = this;
    let placed = 0;
    const faces = shuffle(this.random, [...grid.tiles.keys()].filter(index => grid.tiles[index] === TILE.steel));
    for (const index of faces) {
      if (placed >= count) return;
      const column = index % grid.columns;
      const row = Math.floor(index / grid.columns);
      const face = NORMALS.find(({ x, y }) => grid.isOpen(column + x, row + y)
        // A whole flat face, not a corner or a thin ledge.
        && grid.at(column - x, row - y) === TILE.steel
        && [-1, 1].every(side => grid.at(column + y * side, row + x * side) === TILE.steel
          && grid.isOpen(column + x + y * side, row + y + x * side)));
      if (face === undefined) continue;
      const centre = grid.centre(index);
      const offset = TILE_SIZE / 2 + TURRET_OFFSET;
      const position = { x: centre.x + face.x * offset, y: centre.y + face.y * offset };
      const overlooks = this.route.some(point => isNear(point, position, tiles(16)) && !isNear(point, position, tiles(6))
        && grid.seesLine(position, point));
      const isSpread = this.enemies.every(enemy => enemy.kind !== 'turret' || !isNear(enemy.position, position, tiles(20)));
      // Arriving into a turret's lap isn't fair, so the start stays well clear.
      if (!overlooks || !isSpread || isNear(position, this.spawn, 1100) || !this.fits('turret', position, 60)) continue;
      this.enemies.push({ kind: 'turret', position, normal: { ...face } });
      placed++;
    }
  }

  private fits(kind: BodyKind, position: Vec2, spacing: number): boolean {
    return this.grid.hasRoom(position, BODY_ROOM[kind] - 0.01)
      && this.enemies.every(enemy => !isNear(enemy.position, position, Math.max(spacing, BODY_ROOM[kind] + BODY_ROOM[enemy.kind])));
  }
}

const NORMALS: readonly Vec2[] = [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: -1, y: 0 }];

/** Points in open air as far apart as possible, for late arrivals. */
export function spreadPoints(grid: TileGrid, count: number, spawn: Vec2, reachable: Float64Array): Vec2[] {
  const options: Vec2[] = [];
  for (let row = 2; row < grid.rows; row += 3) {
    for (let column = 2; column < grid.columns; column += 3) {
      const index = row * grid.columns + column;
      const point = grid.centre(index);
      if (reachable[index] !== Infinity && !isNear(point, spawn, SAFE_START) && grid.hasRoom(point, 60)) options.push(point);
    }
  }
  const chosen: Vec2[] = [];
  const gaps = options.map(point => closest([spawn], point));
  while (chosen.length < count && options.length > 0) {
    let best = 0;
    for (let index = 1; index < options.length; index++) if (gaps[index] > gaps[best]) best = index;
    if (gaps[best] < tiles(8)) break;
    const point = options[best];
    chosen.push(point);
    options.forEach((option, index) => { gaps[index] = Math.min(gaps[index], closest([point], option)); });
  }
  return chosen;
}

const LASER_PERIOD = 2.6;
const LASER_ON = 1;

/** Beams across the route, from steel to steel, each off long enough to dash through. */
export function crossingLasers(
  random: Random, grid: TileGrid, count: number, spawn: Vec2, core: Vec2, route: readonly number[], avoid: readonly Vec2[] = [],
): LaserDefinition[] {
  const lasers: LaserDefinition[] = [];
  const middles: Vec2[] = [];
  for (const index of shuffle(random, route.slice(1, -1))) {
    if (lasers.length >= count) break;
    const at = grid.centre(index);
    if (isNear(at, spawn, 1100) || isNear(at, core, tiles(9)) || middles.some(middle => isNear(at, middle, tiles(22)))) continue;
    const candidates = [beamThrough(grid, index, 0, 1), beamThrough(grid, index, 1, 0)];
    const beam = candidates.find(candidate => candidate !== undefined
      && !avoid.some(point => nearSegment(point, candidate.from, candidate.to, TILE_SIZE)));
    if (beam === undefined) continue;
    middles.push(at);
    lasers.push({ ...beam, periodSeconds: LASER_PERIOD, onSeconds: LASER_ON, offsetSeconds: Math.floor(random.next() * 4) * LASER_PERIOD / 4 });
  }
  return lasers;
}

function nearSegment(point: Vec2, from: Vec2, to: Vec2, reach: number): boolean {
  const minX = Math.min(from.x, to.x);
  const maxX = Math.max(from.x, to.x);
  const minY = Math.min(from.y, to.y);
  const maxY = Math.max(from.y, to.y);
  const cx = Math.max(minX, Math.min(maxX, point.x));
  const cy = Math.max(minY, Math.min(maxY, point.y));
  const dx = point.x - cx;
  const dy = point.y - cy;
  return dx * dx + dy * dy < reach * reach;
}

function beamThrough(grid: TileGrid, index: number, dx: number, dy: number): { from: Vec2; to: Vec2 } | undefined {
  const column = index % grid.columns;
  const row = Math.floor(index / grid.columns);
  const reach = (direction: number): number => {
    let steps = 0;
    while (grid.isOpen(column + dx * direction * (steps + 1), row + dy * direction * (steps + 1))) steps++;
    const end = steps + 1;
    return grid.at(column + dx * direction * end, row + dy * direction * end) === TILE.steel ? steps + 0.5 : NaN;
  };
  const back = reach(-1);
  const ahead = reach(1);
  // Shorter ones hide, longer ones can't be read on one screen.
  if (!(back + ahead >= 7 && back + ahead <= 24)) return undefined;
  const centre = grid.centre(index);
  return {
    from: { x: centre.x - dx * tiles(back), y: centre.y - dy * tiles(back) },
    to: { x: centre.x + dx * tiles(ahead), y: centre.y + dy * tiles(ahead) },
  };
}
