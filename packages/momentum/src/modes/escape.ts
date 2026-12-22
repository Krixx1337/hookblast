import { flood, type Flow } from '../flow';
import { TILE } from '../heist-types';
import { DT } from '../tuning';
import type { Vec2 } from '../types';
import { scale } from '../vector';
import type { World } from '../world';
import { alive, reinforce } from './reinforcements';

export const ESCAPE = {
  /** The collapse eats a wall as slowly as this many open tiles. */
  wallCost: 12,
  graceSeconds: 2.2,
  /** The front reaches the exit when a player averaging this speed along the route would, */
  pace: 390,
  /** plus this long to turn round and get going. */
  headStartSeconds: 3,
  /** It starts at this share of its average speed and ends as far above it. */
  startShare: 0.45,
  trainingPace: 0.6,
  /** Tiles it may take in one tick. */
  tilesPerTick: 160,
  /** After catching the player it waits this long. */
  caughtPause: 1.4,
  throwSpeed: 1150,
  /** Always at least this much of the throw goes up. */
  throwLift: 0.35,
  hunterEvery: 8,
  mostHunters: 3,
} as const;

/** From the moment the core is taken: the collapse, Overdrive and the way out. */
export class Escape {
  readonly coreDistance: Float32Array;
  front = 0;
  gap = 0;
  private readonly flow: Flow;
  private swallowed = 0;
  private speed: number;
  private readonly acceleration: number;
  private grace: number = ESCAPE.graceSeconds;
  private hunterIn: number = ESCAPE.hunterEvery / 2;

  constructor(private readonly world: World, origin: Vec2) {
    const { grid, level, state, player, mods } = world;
    this.flow = flood(grid, Math.max(0, grid.indexAt(origin)), { wallCost: ESCAPE.wallCost });
    this.coreDistance = this.flow.distance;

    const exit = exitCentre(world);
    const exitIndex = exit ? grid.indexAt(exit) : -1;
    const distance = exitIndex < 0 || !Number.isFinite(this.coreDistance[exitIndex]) ? 600 : this.coreDistance[exitIndex];
    const route = Math.max(600, distance);
    const seconds = route / ESCAPE.pace + ESCAPE.headStartSeconds;
    const average = route / seconds * mods.collapseSpeed * (level.kind === 'training' ? ESCAPE.trainingPace : 1);
    this.speed = average * ESCAPE.startShare;
    this.acceleration = 2 * average * (1 - ESCAPE.startShare) / (route / average);

    state.hasCore = true;
    state.overdrive = true;
    state.exitOpen = true;
    world.enterPhase('escape');
    world.arsenal.reloadAll();
    world.emit({ type: 'core-grabbed', position: { ...origin } });
    world.emit({ type: 'exit-open', position: { ...(exit ?? player.position) } });
    this.publish();
  }

  step(): void {
    const { world } = this;
    const { player, level, vitals } = world;
    if (this.grace > 0) this.grace -= DT;
    else {
      this.front += this.speed * DT;
      this.speed += this.acceleration * DT;
    }
    this.swallow();
    this.crush();
    this.publish();

    if (player.alive && this.gap < 0) {
      const { guide } = world;
      const thrown = scale(guide, ESCAPE.throwSpeed);
      thrown.y = Math.min(thrown.y, -ESCAPE.throwSpeed * ESCAPE.throwLift);
      if (vitals.hurt('collapse', thrown)) this.grace = ESCAPE.caughtPause;
    }

    const { exit } = level;
    const { x, y } = player.position;
    if (player.alive && exit && x > exit.x && x < exit.x + exit.width && y > exit.y && y < exit.y + exit.height) {
      vitals.finish('escaped');
      return;
    }

    if (level.kind === 'training') return;
    this.hunterIn -= DT;
    if (this.hunterIn > 0) return;
    this.hunterIn = ESCAPE.hunterEvery;
    if (alive(world, 'hunter') < Math.round(ESCAPE.mostHunters * world.mods.hunters)) reinforce(world, 'hunter');
  }

  /** Takes the tiles the front has reached, a bounded number at a time. */
  private swallow(): void {
    const { grid, demolition } = this.world;
    const { order, distance } = this.flow;
    const taken: number[] = [];
    let x = 0;
    let y = 0;
    while (this.swallowed < order.length && distance[order[this.swallowed]] <= this.front && taken.length < ESCAPE.tilesPerTick) {
      const tile = order[this.swallowed];
      this.swallowed += 1;
      if (grid.tiles[tile] === TILE.empty) continue;
      taken.push(tile);
      const centre = grid.centre(tile);
      x += centre.x;
      y += centre.y;
    }
    if (taken.length > 0) demolition.swallow(taken, { x: x / taken.length, y: y / taken.length }, { x: 0, y: 1 });
  }

  private crush(): void {
    const { grid, bodies, kills } = this.world;
    for (const body of bodies) {
      const tile = grid.indexAt(body.position);
      // A held body is in the player's hands, and shares their luck.
      if (!body.dead && !body.held && tile >= 0 && this.coreDistance[tile] < this.front) kills.kill(body, 'collapse');
    }
  }

  private publish(): void {
    const { grid, player, state } = this.world;
    const tile = grid.indexAt(player.position);
    this.gap = (tile < 0 ? 0 : this.coreDistance[tile]) - this.front;
    state.collapse = { front: this.front, gap: this.gap };
  }
}

export function exitCentre({ level: { exit } }: World): Vec2 | undefined {
  return exit && { x: exit.x + exit.width / 2, y: exit.y + exit.height / 2 };
}
