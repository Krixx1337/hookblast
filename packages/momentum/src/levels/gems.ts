import type { Vec2 } from '../types';
import { BLOCK } from './canvas';
import type { Shortcut } from './carve';
import type { TileGrid } from './tile-grid';

/** Sine and cosine of -60 to 60 degrees in steps of 20, written out so every browser agrees. */
const SWING: readonly (readonly [sin: number, cos: number])[] = [
  [-0.866, 0.5], [-0.643, 0.766], [-0.342, 0.94], [0, 1], [0.342, 0.94], [0.643, 0.766], [0.866, 0.5],
];
const SWING_RADIUS = 170;
const LINE_STEP = 52;
const GEM_ROOM = 14;
const GEM_SPACING = 40;

/** Collects gem lines, each one a move worth copying: a swing, a climb or a smash. */
export class GemLines {
  readonly gems: Vec2[] = [];

  constructor(private readonly grid: TileGrid, private readonly most: number) {}

  /** The low half of a swing, centred on `middle`. */
  swing(middle: Vec2): void {
    this.add(SWING.map(([sin, cos]) => ({ x: middle.x + sin * SWING_RADIUS, y: middle.y + (cos - 0.75) * SWING_RADIUS })), 5);
  }

  /** Straight through a brittle wall, from one side to the other. */
  smash({ x, y, vertical }: Shortcut): void {
    // Low in a doorway, where a runner passes.
    const middle = { x: (x + 0.5) * BLOCK, y: (y + (vertical ? 0.5 : 1.5)) * BLOCK };
    const offsets = [-4, -3, -2, 2, 3, 4].map(step => step * LINE_STEP);
    this.add(offsets.map(offset => vertical ? { x: middle.x, y: middle.y + offset } : { x: middle.x + offset, y: middle.y }), 4);
  }

  /** Along part of a route. */
  trail(points: readonly Vec2[]): void {
    this.add(points, 3);
  }

  private add(points: readonly Vec2[], least: number): void {
    const fitting = points.filter(point => this.grid.hasRoom(point, GEM_ROOM)
      && this.gems.every(gem => Math.abs(gem.x - point.x) > GEM_SPACING || Math.abs(gem.y - point.y) > GEM_SPACING));
    if (fitting.length >= least && this.gems.length + fitting.length <= this.most) this.gems.push(...fitting);
  }
}
