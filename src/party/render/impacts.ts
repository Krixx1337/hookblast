import type { Vec2 } from '@hookblast/physics';
import { SOLID } from '../sim/terrain';
import { BODY_RADIUS } from '../sim/tuning';
import type { Player, Round } from '../sim/types';
import { TELEPORT } from './history';

/** Somebody flew into something: which way, and how much speed that took. */
export interface Splat { way: Readonly<Vec2>; speed: number }

/** Floors have their `land`. */
const WAYS: readonly Readonly<Vec2>[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
/** Whoever keeps or gets back more than this share of it was pushed, turned or bounced, and not stopped. */
const STOPPED = 0.35;
/** Slower than this is never worth a look. */
const LEAST = 200;

/** What a step did to everybody's speed. The simulation doesn't tell who hit a wall, so that shows from being stopped right beside one. */
export class Impacts {
  private readonly before: { position: Vec2; velocity: Vec2 }[] = [];
  /** By seat: how the last step changed their velocity, and what they flew into. */
  readonly changes: Vec2[] = [];
  readonly splats: (Splat | undefined)[] = [];

  constructor(round: Round) {
    this.keep(round);
  }

  observe(round: Round): void {
    for (const player of round.players) {
      const { seat, velocity } = player;
      const was = this.before[seat].velocity;
      this.changes[seat] = { x: velocity.x - was.x, y: velocity.y - was.y };
      this.splats[seat] = this.splatOf(player, round);
    }
    this.keep(round);
  }

  private splatOf({ seat, position, velocity, out, caught }: Player, round: Round): Splat | undefined {
    const was = this.before[seat];
    if (out || caught || Math.hypot(was.velocity.x, was.velocity.y) < LEAST) return undefined;
    if (Math.abs(position.x - was.position.x) + Math.abs(position.y - was.position.y) >= TELEPORT) return undefined;
    if (round.events.some(event => event.type === 'hit' && event.seat === seat || event.type === 'bang' && event.thrown.some(one => one.seat === seat))) return undefined;
    let hardest: Splat | undefined;
    for (const way of WAYS) {
      const into = was.velocity.x * way.x + was.velocity.y * way.y;
      const left = velocity.x * way.x + velocity.y * way.y;
      const speed = into - left;
      if (into < LEAST || Math.abs(left) > into * STOPPED || speed <= (hardest?.speed ?? 0)) continue;
      if (beside(round, position, way)) hardest = { way, speed };
    }
    return hardest;
  }

  private keep(round: Round): void {
    for (const { seat, position, velocity } of round.players) this.before[seat] = { position: { ...position }, velocity: { ...velocity } };
  }
}

/** Whether a body here touches something solid on that side. A corner is not enough. */
function beside({ blocks }: Round, { x, y }: Vec2, way: Readonly<Vec2>): boolean {
  const [atX, atY] = [x + way.x * 2, y + way.y * 2];
  const [wide, high] = [BODY_RADIUS - Math.abs(way.y), BODY_RADIUS - Math.abs(way.x)];
  return blocks.some(b => !b.broken && SOLID.has(b.kind)
    && atX + wide > b.x && atX - wide < b.x + b.width && atY + high > b.y && atY - high < b.y + b.height);
}
