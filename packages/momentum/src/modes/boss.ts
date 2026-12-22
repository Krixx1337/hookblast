import type { SimBody } from '../bodies';
import { TILE, type Tile } from '../heist-types';
import { isBreakable, type TileGrid } from '../tiles';
import { DT } from '../tuning';
import type { BodyKind, Vec2 } from '../types';
import type { World } from '../world';
import { Escape, exitCentre } from './escape';
import { alive, reinforce } from './reinforcements';
import type { Mode } from './types';

export const BOSS = {
  /** Bodies kept around in each phase: things to throw, and in later phases things that bite. */
  supply: [
    { crate: 4, drone: 3 },
    { crate: 4, drone: 3, popper: 2 },
    { crate: 4, drone: 2, popper: 3, hunter: 1 },
  ] as readonly Partial<Record<BodyKind, number>>[],
  supplyEvery: 1.6,
  loot: 60,
} as const;

function neighbours(grid: TileGrid, tile: number): number[] {
  const column = tile % grid.columns;
  const found: number[] = [];
  if (column > 0) found.push(tile - 1);
  if (column + 1 < grid.columns) found.push(tile + 1);
  if (tile >= grid.columns) found.push(tile - grid.columns);
  if (tile + grid.columns < grid.tiles.length) found.push(tile + grid.columns);
  return found;
}

function floodEmpty(grid: TileGrid, start: number): Set<number> {
  const seen = new Set<number>();
  if (start < 0 || grid.tiles[start] !== TILE.empty) return seen;
  const queue = [start];
  seen.add(start);
  while (queue.length > 0) {
    const tile = queue.pop()!;
    for (const next of neighbours(grid, tile)) {
      if (grid.tiles[next] === TILE.empty && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** Breakable barrier separating the arena from the escape hallway. */
function findGateTiles(world: World): number[] {
  const exit = exitCentre(world);
  if (!exit) return [];
  const { grid, level } = world;
  const start = grid.indexAt(level.playerSpawn);
  const goal = grid.indexAt(exit);
  if (start < 0 || goal < 0) return [];
  const arenaOpen = floodEmpty(grid, start);
  if (arenaOpen.has(goal)) return [];
  const exitOpen = floodEmpty(grid, goal);

  const visited = new Uint8Array(grid.tiles.length);
  const gate: number[] = [];
  for (let i = 0; i < grid.tiles.length; i += 1) {
    if (visited[i] || !isBreakable(grid.tiles[i] as Tile)) continue;
    const component: number[] = [];
    let touchesArena = false;
    let touchesExit = false;
    const queue = [i];
    visited[i] = 1;
    while (queue.length > 0) {
      const tile = queue.pop()!;
      component.push(tile);
      for (const next of neighbours(grid, tile)) {
        if (arenaOpen.has(next)) touchesArena = true;
        else if (exitOpen.has(next)) touchesExit = true;
        else if (!visited[next] && isBreakable(grid.tiles[next] as Tile)) {
          visited[next] = 1;
          queue.push(next);
        }
      }
    }
    if (touchesArena && touchesExit) gate.push(...component);
  }
  return gate;
}

/** Beat the warden, then run: its death brings the place down. */
export class Boss implements Mode {
  private escape?: Escape;
  private supplyIn: number = BOSS.supplyEvery;
  private readonly warden: SimBody | undefined;
  private readonly gateTiles: readonly number[];

  constructor(private readonly world: World) {
    this.warden = world.bodies.find((body) => body.kind === 'warden');
    // Seal the exit gate with steel while the warden lives so neither side can breach into the escape hall.
    this.gateTiles = this.warden ? findGateTiles(world) : [];
    if (this.gateTiles.length > 0) {
      for (const tile of this.gateTiles) world.grid.tiles[tile] = TILE.steel;
      world.grid.version += 1;
    }
    this.publish(1);
  }

  get goal(): Vec2 | undefined {
    return this.escape && exitCentre(this.world);
  }

  get coreDistance(): Float32Array | undefined {
    return this.escape?.coreDistance;
  }

  killed(): void {}

  step(): void {
    const { world, warden } = this;
    if (this.escape) {
      this.escape.step();
      return;
    }
    if (!warden || warden.dead) {
      const origin = { ...(warden ?? world.player).position };
      this.openGate();
      this.publish(BOSS.supply.length);
      this.escape = new Escape(world, origin);
      world.kills.gainLoot(origin, BOSS.loot);
      return;
    }
    const left = warden.health / warden.maxHealth;
    const phase = left > 2 / 3 ? 1 : left > 1 / 3 ? 2 : 3;
    if (phase !== world.state.boss?.phase) {
      world.emit({ type: 'boss-phase', position: { ...warden.position }, phase });
    }
    this.publish(phase);
    this.supplyIn -= DT;
    if (this.supplyIn > 0) return;
    this.supplyIn = BOSS.supplyEvery;
    const wanted = Object.entries(BOSS.supply[phase - 1]) as [BodyKind, number][];
    const missing = wanted.find(([kind, count]) => alive(world, kind) < count);
    if (missing) reinforce(world, missing[0]);
  }

  private openGate(): void {
    if (this.gateTiles.length === 0) return;
    const { grid, demolition } = this.world;
    let x = 0;
    let y = 0;
    for (const tile of this.gateTiles) {
      const centre = grid.centre(tile);
      x += centre.x;
      y += centre.y;
    }
    demolition.swallow(
      this.gateTiles,
      { x: x / this.gateTiles.length, y: y / this.gateTiles.length },
      { x: 0, y: -1 },
    );
  }

  private publish(phase: number): void {
    const { warden } = this;
    if (warden) {
      this.world.state.boss = { bodyId: warden.id, health: warden.health, maxHealth: warden.maxHealth, phase };
    }
  }
}
