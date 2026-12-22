import { type LevelDefinition, type PickupSpawn, type ThemeId } from '../heist-types';
import { Random } from '../random';
import type { BodyKind, Vec2, WeaponId } from '../types';
import { BLOCK, type Canvas } from './canvas';
import { carve, type Shortcut } from './carve';
import { PITCH_Y } from './chunks';
import { GemLines } from './gems';
import { closest, isNear, samplePath, tiles } from './geometry';
import { planLayout, type LayoutSize } from './layout';
import { growMasonry, sweepSlivers } from './masonry';
import { shuffle } from './pick';
import { crossingLasers, Placer, spreadPoints } from './placer';
import { canJumpReach, dropsOntoSpikes, isFooting, JUMP_LIMIT, passableTiles, RouteMap, type Route } from './routes';
import { addRungs } from './rungs';
import type { TileGrid } from './tile-grid';

export interface VaultOptions {
  /** The run's seed. Each depth draws from its own stream. */
  readonly seed: number;
  /** 0..5 */
  readonly depth: number;
  readonly heat: number;
}

interface DepthPlan {
  readonly theme: ThemeId;
  readonly names: readonly string[];
  readonly sizes: readonly LayoutSize[];
  readonly drones: number;
  readonly crates: number;
  readonly poppers: number;
  readonly bruisers: number;
  readonly turrets: number;
  readonly lasers: number;
  /** What this depth hasn't introduced yet, and what stands in for it. */
  readonly swap: Readonly<Record<string, string>>;
  /** Seconds of par for fights and finding the way. */
  readonly fightSeconds: number;
}

const size = (columns: number, rows: number, least: number, most: number, treasures: number): LayoutSize =>
  ({ columns, rows, steps: [least, most], treasures });

const NO_TNT = { t: 'b', o: '#', '^': '.' };
const NO_SPIKES = { o: '#', '^': '.' };
const NO_BOUNCERS = { o: '#' };

/** Each depth adds one new thing. Add a depth by adding a row. */
const DEPTHS: readonly DepthPlan[] = [
  {
    theme: 'depot', names: ['Loading Dock', 'Night Depot', 'Dry Storage', 'Lost Property'], swap: NO_TNT,
    sizes: [size(5, 3, 5, 6, 1), size(4, 4, 5, 6, 1)],
    drones: 10, crates: 8, poppers: 0, bruisers: 1, turrets: 0, lasers: 0, fightSeconds: 12,
  },
  {
    theme: 'depot', names: ['Powder Store', 'Freight Yard', 'Blast Depot', 'Fuse Hall'], swap: NO_SPIKES,
    sizes: [size(5, 3, 6, 7, 1), size(4, 4, 6, 8, 2)],
    drones: 11, crates: 8, poppers: 5, bruisers: 1, turrets: 0, lasers: 0, fightSeconds: 13,
  },
  {
    theme: 'foundry', names: ['The Crucible', 'Smelting Floor', 'Slag Works', 'Iron Lung'], swap: NO_BOUNCERS,
    sizes: [size(5, 4, 6, 8, 2)],
    drones: 12, crates: 8, poppers: 5, bruisers: 1, turrets: 4, lasers: 0, fightSeconds: 14,
  },
  {
    theme: 'foundry', names: ['Hammer Mill', 'Spring Works', 'Rolling Mill', 'The Anvil'], swap: {},
    sizes: [size(5, 4, 7, 9, 2), size(4, 5, 7, 9, 2)],
    drones: 12, crates: 9, poppers: 5, bruisers: 4, turrets: 4, lasers: 0, fightSeconds: 15,
  },
  {
    theme: 'cryo', names: ['Cold Storage', 'Glass Cellar', 'The Icebox', 'Deep Freeze'], swap: {},
    sizes: [size(5, 4, 8, 10, 2), size(4, 5, 8, 10, 2)],
    drones: 13, crates: 9, poppers: 6, bruisers: 2, turrets: 4, lasers: 4, fightSeconds: 17,
  },
  {
    theme: 'reactor', names: ['The Reactor', 'Critical Mass', 'Heart of the Vault', 'Meltdown'], swap: {},
    sizes: [size(5, 5, 9, 11, 2)],
    drones: 15, crates: 10, poppers: 8, bruisers: 3, turrets: 5, lasers: 4, fightSeconds: 18,
  },
];

export const DEPTH_COUNT = DEPTHS.length;

/** The last depth that offers a new weapon. */
const LAST_WEAPON_DEPTH = 3;
const WEAPONS: readonly WeaponId[] = ['grenade', 'shotgun', 'gatling', 'vortex', 'blink'];

const MOST_ATTEMPTS = 400;
const MOST_GEMS = 80;
const HEART_CHANCE = 0.65;
/** The way out through brittle has to beat the open one by more than validation asks for. */
const SHORTCUT_SHARE = 0.75;
const ROUTE_LENGTH = [3600, 9000] as const;

const PLAYER_HALF = 14;

interface Structure {
  readonly canvas: Canvas;
  readonly shortcuts: readonly Shortcut[];
  readonly grid: TileGrid;
  readonly spawn: Vec2;
  readonly core: Vec2;
  readonly route: Route;
  readonly fromSpawn: RouteMap;
  readonly escapeLength: number;
}

export function generateVault({ seed, depth, heat }: VaultOptions): LevelDefinition {
  const plan = DEPTHS[depth];
  if (plan === undefined) throw new Error(`No vault at depth ${depth}`);
  const random = new Random(Math.imul(seed ^ 0x51ab7e3, 0x9e3779b1) + Math.imul(depth + 1, 0x85ebca6b));
  for (let attempt = 0; attempt < MOST_ATTEMPTS; attempt++) {
    const structure = build(random, plan, seed, depth);
    if (structure !== undefined) return furnish(random, structure, plan, { seed, depth, heat });
  }
  throw new Error(`No vault found for seed ${seed}, depth ${depth}`);
}

function build(random: Random, plan: DepthPlan, seed: number, depth: number): Structure | undefined {
  const layout = planLayout(random, seed, depth, plan.sizes[Math.floor(random.next() * plan.sizes.length)]);
  if (layout === undefined) return undefined;
  const { canvas, shortcuts } = carve(random, layout, depth >= 1);
  growMasonry(random, canvas, layout);
  sweepSlivers(canvas);
  const door = layout.rooms[0];
  const floor = 1 + door.row * PITCH_Y + PITCH_Y - 1;
  const spawnMark = { x: 4 * BLOCK, y: floor * BLOCK - PLAYER_HALF };
  const cores = canvas.find('x');
  const core = { x: cores.reduce((sum, { x }) => sum + x, 0) / cores.length, y: cores[0].y };
  const grid = canvas.toTiles(plan.swap);
  const passable = passableTiles(grid);
  // Routes are measured from one tile up, where a 3x3 box stands.
  const standing = { x: spawnMark.x, y: floor * BLOCK - tiles(1.5) };
  const startIndex = grid.indexAt(standing);
  const coreIndex = grid.indexAt(core);

  // Check route length and shortcut before spending time placing rungs.
  const initialRoute = new RouteMap(grid, startIndex, passable, coreIndex).to(coreIndex);
  if (initialRoute === undefined || initialRoute.length < ROUTE_LENGTH[0] - 400 || initialRoute.length > ROUTE_LENGTH[1]) return undefined;
  const initialEscape = new RouteMap(grid, coreIndex, passableTiles(grid, true), startIndex).to(startIndex);
  if (initialEscape === undefined || initialEscape.length > initialRoute.length * SHORTCUT_SHARE + 200) return undefined;

  if (!addRungs(canvas, grid, passable, standing, core, initialRoute.path)
    || !addRungs(canvas, grid, passable, core, standing)) return undefined;
  // A rung placed for the way out can occasionally block the climb on the way in.
  if (!canJumpReach(grid, startIndex, passable, coreIndex, JUMP_LIMIT)) return undefined;

  const fromSpawn = new RouteMap(grid, startIndex, passable);
  const route = fromSpawn.to(coreIndex);
  if (route === undefined || route.length < ROUTE_LENGTH[0] || route.length > ROUTE_LENGTH[1]) return undefined;
  const escape = new RouteMap(grid, coreIndex, passableTiles(grid, true), startIndex).to(startIndex);
  if (escape === undefined || escape.length > route.length * SHORTCUT_SHARE) return undefined;
  if (plan.swap['^'] === undefined) {
    if (dropsOntoSpikes(grid, route)) return undefined;
    const doorIndex = grid.indexAt({ x: BLOCK + tiles(1.5), y: floor * BLOCK - tiles(1.5) });
    const wayOut = new RouteMap(grid, coreIndex, passable, doorIndex).to(doorIndex);
    if (wayOut === undefined || dropsOntoSpikes(grid, wayOut)) return undefined;
  }
  return { canvas, shortcuts, grid, spawn: spawnMark, core, route, fromSpawn, escapeLength: escape.length };
}

function furnish(random: Random, structure: Structure, plan: DepthPlan, { seed, depth, heat }: VaultOptions): LevelDefinition {
  const { canvas, shortcuts, grid, spawn, core, route, fromSpawn } = structure;
  const points = samplePath(grid, route.path, 4);
  const placer = new Placer(random, grid, spawn, points);
  const more = (count: number): number => Math.round(count * (1 + heat * 0.1));

  const isEarly = (mark: Vec2): boolean => isNear(mark, spawn, 900) && mark.y < spawn.y + BLOCK && mark.y > spawn.y - tiles(18) && mark.x < tiles(29);
  const firstDrone = canvas.find('d').find(isEarly);
  const firstCrate = canvas.find('c').find(isEarly);
  if (firstDrone && firstCrate) placer.greet(firstDrone, firstCrate);

  // Heavy things first: they need the most room.
  let bruisers = more(plan.bruisers);
  for (const mark of [...shuffle(random, canvas.find('w')), ...shuffle(random, points)]) {
    if (bruisers > 0 && placer.ground('bruiser', mark)) bruisers--;
  }
  placer.turrets(more(plan.turrets));
  let drones = more(plan.drones);
  let poppers = more(plan.poppers);
  const groupMiddles = [...shuffle(random, canvas.find('d')), ...shuffle(random, points)];
  for (const middle of groupMiddles) {
    if (drones <= 0) break;
    const kinds: BodyKind[] = new Array<BodyKind>(Math.min(drones, 2 + Math.floor(random.next() * 3))).fill('drone');
    // A mine at the end of a chain turns the last hit into a launch.
    if (poppers > 0 && random.next() < 0.5) kinds[kinds.length - 1] = 'popper';
    const placed = placer.enemies.length;
    placer.chain(kinds, middle, headingNear(points, middle));
    for (const { kind } of placer.enemies.slice(placed)) if (kind === 'popper') poppers--; else drones--;
  }
  for (const point of shuffle(random, points)) {
    const side = random.next() < 0.5 ? -1 : 1;
    if (poppers > 0 && placer.put('popper', { x: point.x + side * tiles(3), y: point.y - tiles(2) }, tiles(6))) poppers--;
  }
  let crates = plan.crates;
  for (const mark of [...shuffle(random, canvas.find('c')), ...shuffle(random, points)]) {
    if (crates > 0 && placer.ground('crate', mark)) crates--;
  }

  const pickups: PickupSpawn[] = [];
  if (depth <= LAST_WEAPON_DEPTH) {
    const weapon = shuffle(new Random(seed ^ 0x2f6e2b1), WEAPONS)[depth];
    pickups.push({ kind: 'weapon', position: weaponSpot(grid, route.path, placer), weapon });
  }
  const hearts = canvas.find('h');
  let prize: Vec2 | undefined;
  if (hearts.length > 0) {
    const standing = grid.indexAt({ x: spawn.x, y: spawn.y + PLAYER_HALF - tiles(1.5) });
    const smashing = new RouteMap(grid, standing, passableTiles(grid, true));
    prize = hearts.find(mark => smashing.distance[grid.indexAt(mark)] !== Infinity && grid.hasRoom(mark, 12));
  }
  if (prize && random.next() < HEART_CHANCE) pickups.push({ kind: 'heart', position: prize });

  const taken = pickups.map(pickup => pickup.position);
  const lines = new GemLines(grid, MOST_GEMS);
  for (const shortcut of shortcuts) lines.smash(shortcut);
  const swings = canvas.find('a').sort((a, b) => closest(points, a) - closest(points, b));
  for (const mark of swings) if (lines.gems.length < 56) lines.swing(mark);
  for (const climb of climbs(grid, route.path)) lines.trail(climb);
  for (const gem of lines.gems) {
    if (!taken.some(other => isNear(other, gem, 40))) pickups.push({ kind: 'gem', position: gem });
  }

  const { columns, rows } = grid;
  return {
    kind: 'vault',
    name: plan.names[Math.floor(random.next() * plan.names.length)],
    theme: plan.theme,
    columns, rows,
    tiles: grid.tiles,
    playerSpawn: spawn,
    exit: { x: BLOCK, y: spawn.y + PLAYER_HALF - tiles(6), width: tiles(3), height: tiles(6) },
    core,
    enemies: placer.enemies,
    reinforcements: spreadPoints(grid, 14, spawn, fromSpawn.distance),
    pickups,
    lasers: crossingLasers(random, grid, plan.lasers, spawn, core, route.path, pickups.map(pickup => pickup.position)),
    hints: [],
    parSeconds: Math.round(route.length / 360 + structure.escapeLength / 550 + plan.fightSeconds),
  };
}

/** Which way the route runs past a point, so a chain of fliers lies along it. */
function headingNear(points: readonly Vec2[], to: Vec2): Vec2 {
  let best = 0;
  points.forEach((point, index) => {
    if (closest([point], to) < closest([points[best]], to)) best = index;
  });
  const from = points[Math.max(0, best - 2)];
  const next = points[Math.min(points.length - 1, best + 2)];
  return Math.abs(next.x - from.x) >= Math.abs(next.y - from.y) ? { x: 1, y: 0 } : { x: 0, y: 1 };
}

/** On the ground close below the route, a bit before halfway: early enough to matter, too late to miss. */
function weaponSpot(grid: TileGrid, path: readonly number[], placer: Placer): Vec2 {
  const wanted = path.length * 0.4;
  const nearest = path.map((_, index) => index).sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
  for (const index of nearest) {
    const position = grid.settle(grid.centre(path[index]), tiles(1.5));
    const isClose = position.y - grid.centre(path[index]).y <= tiles(6);
    if (isClose && isFooting(grid, grid.indexAt(position)) && placer.enemies.every(enemy => !isNear(enemy.position, position, tiles(3)))) {
      return position;
    }
  }
  return grid.centre(path[Math.floor(wanted)]);
}

/** Straight vertical stretches of a route, sampled for gems. */
function climbs(grid: TileGrid, path: readonly number[]): Vec2[][] {
  const found: Vec2[][] = [];
  let run: number[] = [];
  for (const tile of path) {
    if (run.length > 0 && Math.abs(tile - run[run.length - 1]) !== grid.columns) {
      if (run.length >= 9) found.push(samplePath(grid, run, 2));
      run = [];
    }
    run.push(tile);
  }
  if (run.length >= 9) found.push(samplePath(grid, run, 2));
  return found;
}

