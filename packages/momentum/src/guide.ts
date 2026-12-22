import { descend, flood, type Flow } from './flow';
import type { Vec2 } from './types';
import { direction, sub } from './vector';
import type { World } from './world';

/** Walls count as this many open tiles, so the guide points through one only when there is no other way. */
const WALL_COST = 25;
/** Broken tiles may open a shorter way, but looking again costs a whole flood. */
const RETHINK_TICKS = 30;
const POINT_TICKS = 3;

/** The way to the current goal. */
export class Guide {
  heading: Vec2 = { x: 1, y: 0 };
  private flow?: Flow;
  private goal?: Vec2;
  private version = -1;
  private wait = 0;

  constructor(private readonly world: World) {}

  step(): void {
    const { grid, mode, player, tick } = this.world;
    const { goal } = mode;
    this.wait -= 1;
    if (!goal) return;
    const moved = !this.goal || this.goal.x !== goal.x || this.goal.y !== goal.y;
    if (moved || (this.version !== grid.version && this.wait <= 0)) {
      this.goal = { ...goal };
      this.version = grid.version;
      this.wait = RETHINK_TICKS;
      this.flow = flood(grid, Math.max(0, grid.indexAt(goal)), { wallCost: WALL_COST });
    } else if (tick % POINT_TICKS !== 0) return;
    if (!this.flow) return;
    this.heading = descend(grid, this.flow, player.position, goal) ?? direction(sub(goal, player.position), this.heading);
  }
}
