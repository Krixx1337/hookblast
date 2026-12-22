import {
  DEFAULT_MODS, TILE, TILE_CHARS, TILE_SIZE, type EnemySpawn, type HeistEvent, type LevelDefinition, type Mods, type WorldOptions,
} from './heist-types';
import type { Body, PlayerInput, PlayerState, Rect, Vec2 } from './types';
import { WEAPON_ORDER } from './weapons';
import type { WeaponDefinition } from './weapons/types';
import { World } from './world';

export const IDLE: PlayerInput = {
  moveX: 0, aim: { x: 1, y: 0 }, jump: false, fire: false, hook: false, aimAssist: false,
};
export const UP: Vec2 = { x: 0, y: -1 };
export const DOWN: Vec2 = { x: 0, y: 1 };
export const RIGHT: Vec2 = { x: 1, y: 0 };

/** Middle of the flat test level. `on` places things relative to it. */
export const MIDDLE = 6400;
export const FLOOR = 3200;
export const on = (x: number, y: number): Vec2 => ({ x: MIDDLE + x, y });

export interface FlatOptions {
  readonly spawn?: Vec2;
  readonly enemies?: readonly EnemySpawn[];
  /** Steel, on the 32 px grid. */
  readonly blocks?: readonly Rect[];
  /** Tiles other than steel. */
  readonly special?: readonly (Rect & { readonly tile: number })[];
  readonly width?: number;
  readonly height?: number;
  readonly level?: Partial<LevelDefinition>;
}

/** Fills whole tiles. Throws when a rectangle is off the grid, since that would quietly test something else. */
export function fill(tiles: Uint8Array, columns: number, { x, y, width, height }: Rect, tile: number): void {
  for (const value of [x, y, width, height]) if (value % TILE_SIZE !== 0) throw new Error(`${value} is off the grid`);
  for (let row = y / TILE_SIZE; row < (y + height) / TILE_SIZE; row += 1) {
    for (let column = x / TILE_SIZE; column < (x + width) / TILE_SIZE; column += 1) {
      if (column >= 0 && column < columns && row >= 0) tiles[row * columns + column] = tile;
    }
  }
}

/** A huge empty level with a flat floor at FLOOR and the player standing in the middle. It has no goal. */
export function flat({ spawn, enemies = [], blocks = [], special = [], width = 12800, height = FLOOR + 96, level }: FlatOptions = {}): LevelDefinition {
  const columns = width / TILE_SIZE;
  const rows = height / TILE_SIZE;
  const tiles = new Uint8Array(columns * rows);
  if (height > FLOOR) fill(tiles, columns, { x: 0, y: FLOOR, width, height: height - FLOOR }, TILE.steel);
  for (const block of blocks) fill(tiles, columns, block, TILE.steel);
  for (const block of special) fill(tiles, columns, block, block.tile);
  return {
    kind: 'training', name: 'test', theme: 'training', columns, rows, tiles, playerSpawn: spawn ?? on(0, FLOOR - 14), enemies,
    reinforcements: [], pickups: [], lasers: [], hints: [], parSeconds: 60, ...level,
  };
}

/** A level drawn with TILE_CHARS, plus `P` player, `C` core, `E` exit, `r` reinforcement and `*` gem. */
export function drawn(map: string, extra: Partial<LevelDefinition> = {}): LevelDefinition {
  const lines = map.trim().split('\n').map((line) => line.trim());
  const columns = lines[0].length;
  const tiles = new Uint8Array(columns * lines.length);
  const marks: Record<string, Vec2[]> = {};
  lines.forEach((line, row) => {
    if (line.length !== columns) throw new Error(`row ${row} is ${line.length} wide, not ${columns}`);
    [...line].forEach((char, column) => {
      if (char in TILE_CHARS) tiles[row * columns + column] = TILE_CHARS[char];
      else (marks[char] ??= []).push({ x: (column + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE });
    });
  });
  const [exit] = marks.E ?? [];
  return {
    kind: 'vault', name: 'drawn', theme: 'depot', columns, rows: lines.length, tiles, playerSpawn: marks.P[0],
    ...(exit && { exit: { x: exit.x - 32, y: exit.y - 32, width: 64, height: 64 } }), ...(marks.C && { core: marks.C[0] }),
    enemies: [], reinforcements: marks.r ?? [], pickups: (marks['*'] ?? []).map((position) => ({ kind: 'gem', position })),
    lasers: [], hints: [], parSeconds: 60, ...extra,
  };
}

export interface Setup extends Partial<Omit<WorldOptions, 'mods'>> {
  readonly mods?: Partial<Mods>;
  readonly definitions?: readonly WeaponDefinition[];
}

export function createWorld(level: LevelDefinition, { mods, definitions, ...options }: Setup = {}): World {
  return new World(level, {
    seed: 1, weapons: WEAPON_ORDER, health: 3, maxHealth: 6, ...options, mods: { ...DEFAULT_MODS, ...mods },
  }, definitions);
}

export type InputAt = (tick: number, world: World) => Partial<PlayerInput>;

export function run(world: World, ticks: number, input: InputAt = () => ({})): HeistEvent[] {
  const events: HeistEvent[] = [];
  for (let tick = 0; tick < ticks; tick += 1) events.push(...world.step({ ...IDLE, ...input(tick, world) }));
  return events;
}

export function settled(options: FlatOptions = {}, setup: Setup = {}): World {
  const world = createWorld(flat(options), setup);
  run(world, 5);
  return world;
}

/** Sets up a situation directly. Rules themselves are always driven through step. */
export function launch(world: World, velocity: Vec2, position?: Vec2): void {
  const player: PlayerState = world.player;
  player.velocity = { ...velocity };
  if (position) player.position = { ...position };
}

/** Ends the protection a player starts with. */
export function awaken(world: World): void {
  const { position, velocity } = world.player;
  run(world, 95, (tick) => {
    launch(world, velocity, position);
    return { fire: tick === 0, aim: UP };
  });
  launch(world, velocity, position);
}

export const speed = (value: { velocity: Vec2 }): number => Math.hypot(value.velocity.x, value.velocity.y);
export const gap = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const ofKind = (world: World, kind: Body['kind']): Body[] => world.bodies.filter((body) => body.kind === kind);

export function count(events: HeistEvent[], type: HeistEvent['type']): number {
  return events.filter((event) => event.type === type).length;
}

export function find<T extends HeistEvent['type']>(events: HeistEvent[], type: T): (HeistEvent & { type: T }) | undefined {
  return events.find((event): event is HeistEvent & { type: T } => event.type === type);
}

export const all = <T extends HeistEvent['type']>(events: HeistEvent[], type: T): (HeistEvent & { type: T })[] =>
  events.filter((event): event is HeistEvent & { type: T } => event.type === type);

export const insideSolid = (world: World, position: Vec2, halfSize: number): boolean =>
  world.grid.overlapsBox(position, { x: halfSize, y: halfSize });

/** Everything a player could notice, as text, to compare two runs. */
export function snapshot(world: World): string {
  const { tick, player, bodies, shells, vortices, stats, state, pickups, bolts, lasers, guide, weapons, tiles } = world;
  const plain = bodies.map(({ definition, ...body }) => ({ ...body, kind: definition.kind }));
  return JSON.stringify([
    tick, player, plain, shells, vortices, stats, state, pickups, bolts, lasers, guide, weapons, tiles.join(''),
  ]);
}
