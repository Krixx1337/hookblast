import { TILE, TILE_SIZE, type Tile } from './heist-types';
import { isBreakable } from './tiles';
import { DT } from './tuning';
import type { Vec2 } from './types';
import type { World } from './world';

export const DEMOLITION = {
  brittleHealth: 12,
  safeHealth: 60,
  safeLoot: 15,
  /** A hole reaches this much past whoever made it, so nobody has to thread it. */
  margin: 20,
  wreckingMargin: 56,
  /** Moving into a wall slower than this leans on it instead of going through. */
  ramSpeed: 250,
  /** Blasts break tiles out to this share of their radius. */
  blastShare: 0.6,
  tntFuseTicks: 14,
  /** Neighbours go off this much apart. */
  tntStagger: 7,
  tntRamTicks: 3,
  tnt: {
    radius: 170, fullRadius: 70, bodyImpulse: 1000, bodyDamage: 60, playerImpulse: 950, tileDamage: 60,
  },
} as const;

type Cause = 'hit' | 'tnt' | 'collapse';

interface Ram {
  /** Damage to safes in the way. */
  readonly power: number;
  readonly margin: number;
}

/** Everything that removes tiles. Tiles are only ever taken away, so nothing can end up inside one. */
export class Demolition {
  /** Damage on tiles that take more than one hit. */
  private readonly damage = new Map<number, number>();
  private fuses: { tile: number; position: Vec2; ticks: number }[] = [];

  constructor(private readonly world: World) {}

  step(): void {
    const due = this.fuses.filter((fuse) => (fuse.ticks -= 1) <= 0);
    if (due.length === 0) return;
    this.fuses = this.fuses.filter((fuse) => fuse.ticks > 0);
    for (const { tile, position } of due) {
      if (this.world.grid.tiles[tile] === TILE.tnt) this.remove([tile], position, { x: 0, y: -1 }, 'tnt');
      this.world.blasts.explode({ ...DEMOLITION.tnt, position, cause: 'tnt' });
    }
  }

  /**
   * Opens the way for a box about to move into breakable tiles, in the same small steps the move will
   * take. True if anything broke.
   */
  ram(position: Vec2, velocity: Vec2, halfSize: number, { power, margin }: Ram): boolean {
    const { grid } = this.world;
    const box = { x: halfSize, y: halfSize };
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(velocity.x), Math.abs(velocity.y)) * DT / 4));
    const move = { x: velocity.x * DT / steps, y: velocity.y * DT / steps };
    let at = position;
    let broke = false;
    for (let step = 0; step < steps; step += 1) {
      for (const axis of ['x', 'y'] as const) {
        if (move[axis] === 0) continue;
        const next = { ...at, [axis]: at[axis] + move[axis] };
        if (grid.overlapsBox(next, box)) {
          if (Math.abs(velocity[axis]) >= DEMOLITION.ramSpeed) {
            const heading = { x: 0, y: 0, [axis]: Math.sign(move[axis]) };
            const broken = grid.overlapping(next, box)
              .filter((tile) => this.strike(tile, power, DEMOLITION.tntRamTicks, true));
            if (broken.length > 0) {
              this.open(next, heading, halfSize, margin, broken);
              broke = true;
            }
          }
          if (grid.overlapsBox(next, box)) {
            move[axis] = 0;
            continue;
          }
        }
        at = next;
      }
    }
    return broke;
  }

  /** A bullet, pellet or shell. */
  shoot(tile: number, position: Vec2, heading: Vec2, amount: number): void {
    if (tile >= 0 && this.strike(tile, amount, DEMOLITION.tntFuseTicks)) {
      this.open(position, heading, 8, DEMOLITION.margin, [tile]);
    }
  }

  /** Breaks everything breakable inside a square. */
  smash(centre: Vec2, halfSize: number, heading: Vec2): void {
    this.breakAll(this.world.grid.overlapping(centre, { x: halfSize, y: halfSize }), Infinity, centre, heading, 'hit');
  }

  blast(centre: Vec2, reach: number, amount: number, cause: Cause): void {
    const inReach = this.world.grid.overlapping(centre, { x: reach, y: reach }).filter((tile) => {
      const middle = this.world.grid.centre(tile);
      const x = Math.max(0, Math.abs(middle.x - centre.x) - TILE_SIZE / 2);
      const y = Math.max(0, Math.abs(middle.y - centre.y) - TILE_SIZE / 2);
      return x * x + y * y < reach * reach;
    });
    this.breakAll(inReach, amount, centre, { x: 0, y: -1 }, cause);
  }

  /** The collapse takes any tile. */
  swallow(tiles: readonly number[], position: Vec2, heading: Vec2): void {
    this.remove(tiles, position, heading, 'collapse');
  }

  private breakAll(tiles: readonly number[], amount: number, centre: Vec2, heading: Vec2, cause: Cause): void {
    const stagger = cause === 'tnt' ? DEMOLITION.tntStagger : DEMOLITION.tntFuseTicks;
    const broken = tiles.filter((tile) => this.strike(tile, amount, stagger));
    this.remove(this.withLoose(broken), centre, heading, cause);
  }

  /** Damages one tile. True once it should go. Rammed TNT gives way at once and goes off behind whoever rammed it. */
  private strike(tile: number, amount: number, fuseTicks: number, rammed = false): boolean {
    const { grid, random } = this.world;
    const kind = grid.tiles[tile] as Tile;
    if (!isBreakable(kind)) return false;
    if (kind === TILE.tnt) {
      const lit = this.fuses.find((fuse) => fuse.tile === tile);
      const ticks = fuseTicks + Math.floor(random.next() * fuseTicks / 2);
      if (lit) lit.ticks = Math.min(lit.ticks, ticks);
      else {
        const position = grid.centre(tile);
        this.fuses.push({ tile, position, ticks });
        this.world.emit({ type: 'tnt-lit', position: { ...position }, tile });
      }
      return rammed;
    }
    const taken = (this.damage.get(tile) ?? 0) + amount;
    this.damage.set(tile, taken);
    return taken >= (kind === TILE.safe ? DEMOLITION.safeHealth : DEMOLITION.brittleHealth);
  }

  /** Widens a break into a hole: brittle tiles beside and just behind it go too. */
  private open(centre: Vec2, heading: Vec2, halfSize: number, margin: number, broken: readonly number[]): void {
    const { grid } = this.world;
    const wide = halfSize + margin;
    const deep = halfSize + TILE_SIZE / 2;
    const upright = Math.abs(heading.x) > Math.abs(heading.y);
    const middle = { x: centre.x + heading.x * TILE_SIZE / 2, y: centre.y + heading.y * TILE_SIZE / 2 };
    const around = grid.overlapping(middle, upright ? { x: deep, y: wide } : { x: wide, y: deep })
      .filter((tile) => grid.tiles[tile] === TILE.brittle);
    this.remove(this.withLoose([...new Set([...broken, ...around])]), centre, heading, 'hit');
  }

  /** Adds brittle tiles that would be left on their own: single stubs only catch the player. */
  private withLoose(broken: readonly number[]): readonly number[] {
    const { grid } = this.world;
    const gone = new Set(broken);
    const beside = (tile: number): number[] => {
      const column = tile % grid.columns;
      return [
        ...(column > 0 ? [tile - 1] : []), ...(column < grid.columns - 1 ? [tile + 1] : []),
        ...(tile >= grid.columns ? [tile - grid.columns] : []),
        ...(tile + grid.columns < grid.tiles.length ? [tile + grid.columns] : []),
      ];
    };
    const stands = (tile: number): boolean => !gone.has(tile) && isBreakable(grid.tiles[tile] as Tile);
    for (const tile of broken) {
      for (const other of beside(tile)) {
        if (stands(other) && grid.tiles[other] === TILE.brittle && !beside(other).some(stands)) gone.add(other);
      }
    }
    return [...gone];
  }

  private remove(tiles: readonly number[], position: Vec2, direction: Vec2, cause: Cause): void {
    if (tiles.length === 0) return;
    const { grid } = this.world;
    const was = tiles.map((tile) => grid.tiles[tile] as Tile);
    for (const tile of tiles) {
      grid.clear(tile);
      this.damage.delete(tile);
    }
    this.world.emit({
      type: 'tiles-broken', position: { ...position }, tiles: [...tiles], was, direction: { ...direction }, cause,
    });
    if (cause === 'collapse') return;
    for (const [index, kind] of was.entries()) {
      if (kind === TILE.safe) this.world.kills.gainLoot(grid.centre(tiles[index]), DEMOLITION.safeLoot);
    }
  }
}
