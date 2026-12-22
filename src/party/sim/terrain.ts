import {
  RectCollisionWorld, type AabbHalfSize, type CollisionWorld, type MoveBoxResult, type SegmentHit, type Vec2,
} from '@hookblast/physics';
import { emit, type Body, type State } from './state';
import { BODY_RADIUS, DT, TUNING } from './tuning';
import type { Block, Round, Seat } from './types';

const SOLID = new Set<Block['kind']>(['solid', 'brittle', 'bumper', 'raft', 'net']);

/**
 * What each thing collides with. Bodies pass anchors and weights, so an anchor is never a place to
 * stand and a weight can never crush anyone. Shots stop at weights. Hooks catch everything.
 */
export class Terrain implements CollisionWorld {
  readonly bodies: RectCollisionWorld;
  readonly shots: RectCollisionWorld;
  readonly hooks: RectCollisionWorld;

  constructor(blocks: readonly Block[]) {
    const whole = blocks.filter(block => !block.broken);
    this.bodies = new RectCollisionWorld(whole.filter(block => SOLID.has(block.kind)));
    this.shots = new RectCollisionWorld(whole.filter(block => block.kind !== 'anchor'));
    this.hooks = new RectCollisionWorld(whole);
  }

  overlapsBox(position: Vec2, halfSize: AabbHalfSize): boolean {
    return this.bodies.overlapsBox(position, halfSize);
  }

  isGrounded(position: Vec2, halfSize: AabbHalfSize, probe?: number): boolean {
    return this.bodies.isGrounded(position, halfSize, probe);
  }

  moveBox(position: Vec2, velocity: Vec2, halfSize: AabbHalfSize, dt: number, elasticity?: Vec2): MoveBoxResult {
    return this.bodies.moveBox(position, velocity, halfSize, dt, elasticity);
  }

  /** The shared character step only casts for the hook. */
  castSegment(from: Vec2, to: Vec2): SegmentHit | undefined {
    return this.hooks.castSegment(from, to);
  }
}

// Derived from the blocks, so it stays out of the round itself.
const cache = new WeakMap<Round, Terrain>();

export function terrainOf(round: Round): Terrain {
  return cache.get(round) ?? refreshTerrain(round);
}

export function refreshTerrain(round: Round): Terrain {
  const terrain = new Terrain(round.blocks);
  cache.set(round, terrain);
  return terrain;
}

/** Let a copy with the same blocks use the same terrain. */
export function shareTerrain(from: Round, to: Round): void {
  cache.set(to, terrainOf(from));
}

/** Shortest distance from a point to a block. */
export function blockDistance(block: Block, point: Vec2): number {
  return Math.hypot(
    Math.max(block.x - point.x, 0, point.x - block.x - block.width),
    Math.max(block.y - point.y, 0, point.y - block.y - block.height),
  );
}

export function blockAt(round: Round, point: Vec2, kind?: Block['kind']): Block | undefined {
  let best: Block | undefined;
  let nearest = 0.5;
  for (const block of round.blocks) {
    if (block.broken || (kind && block.kind !== kind)) continue;
    const gap = blockDistance(block, point);
    if (gap < nearest) [best, nearest] = [block, gap];
  }
  return best;
}

/** The block carrying a player: the one with the most of their feet on it. */
export function supportOf(round: Round, position: Vec2, reach = 3): Block | undefined {
  let best: Block | undefined;
  let widest = 0;
  for (const block of round.blocks) {
    if (block.broken || !SOLID.has(block.kind)) continue;
    const gap = block.y - position.y - BODY_RADIUS;
    if (gap < -1 || gap > reach) continue;
    const overlap = Math.min(position.x + BODY_RADIUS, block.x + block.width) - Math.max(position.x - BODY_RADIUS, block.x);
    if (overlap > widest) [best, widest] = [block, overlap];
  }
  return best;
}

/** Brittle pieces that lose their last neighbour drop too: cut a deck in two places and the middle goes. */
export function strandedBy(blocks: readonly Block[], broken: readonly Block[]): Block[] {
  const whole = blocks.filter(block => !block.broken && !broken.includes(block) && SOLID.has(block.kind));
  const touching = (a: Block, b: Block) => a !== b && a.y === b.y && (Math.abs(a.x + a.width - b.x) < 1 || Math.abs(b.x + b.width - a.x) < 1);
  return whole.filter(block => block.kind === 'brittle'
    && broken.some(gone => touching(block, gone)) && !whole.some(other => touching(block, other)));
}

/** Break brittle blocks. Hooks stuck in them come loose. */
export function breakBlocks(round: State, blocks: readonly Block[], position: Vec2, by?: Seat): void {
  if (!blocks.length) return;
  for (const block of blocks) block.broken = true;
  refreshTerrain(round);
  loosenHooks(round, blocks.map(block => block.id));
  emit(round, { type: 'break', blocks: blocks.map(block => block.id), position: { ...position }, by });
}

/** The hook stays spent until the button is pressed again. */
export function loosenHooks(round: State, blocks: readonly number[]): void {
  for (const player of round.players) {
    if (player.hookedTo === undefined || !blocks.includes(player.hookedTo)) continue;
    player.hookedTo = undefined;
    player.hook.phase = 'retracting';
  }
}

/** Move every block by its velocity, taking along whoever stands on it or hooks it. */
export function moveBlocks(round: State): void {
  const moving = round.blocks.filter(block => block.velocity);
  if (moving.length) {
    const riders = round.players.flatMap(player => {
      if (player.out || player.velocity.y < -1) return [];
      const velocity = supportOf(round, player.position)?.velocity;
      return velocity ? [{ player, velocity: { ...velocity } }] : [];
    });
    for (const block of moving) {
      block.x += block.velocity!.x * DT;
      block.y += block.velocity!.y * DT;
    }
    const terrain = refreshTerrain(round);
    for (const { player, velocity } of riders) {
      player.position = terrain.moveBox(player.position, velocity, TUNING.bodyHalfSize, DT).position;
    }
    for (const player of round.players) {
      if (!player.out) free(terrain, player);
      const block = player.hookedTo !== undefined && moving.find(({ id }) => id === player.hookedTo);
      if (block) {
        player.hook.position.x += block.velocity!.x * DT;
        player.hook.position.y += block.velocity!.y * DT;
      }
    }
  } else refreshTerrain(round);
}

/** Push a body out of any block that moved into it, the shortest way that is really open. */
export function free(terrain: Terrain, player: Body): void {
  const { position } = player;
  const half = TUNING.bodyHalfSize;
  if (!terrain.overlapsBox(position, half)) return;
  const exits = terrain.bodies.rectangles
    .filter(({ x, y, width, height }) => position.x + half.x > x && position.x - half.x < x + width
      && position.y + half.y > y && position.y - half.y < y + height)
    .flatMap(({ x, y, width, height }) => [
      { x: x - half.x, y: position.y }, { x: x + width + half.x, y: position.y },
      { x: position.x, y: y - half.y }, { x: position.x, y: y + height + half.y },
    ])
    .filter(exit => !terrain.overlapsBox(exit, half));
  const distanceTo = (exit: Vec2) => Math.abs(exit.x - position.x) + Math.abs(exit.y - position.y);
  let best = exits.sort((a, b) => distanceTo(a) - distanceTo(b))[0];
  if (!best) {
    // Wedged between blocks: the way up is always open in the end.
    best = { ...position };
    while (terrain.overlapsBox(best, half)) best.y -= 4;
  }
  if (best.y < position.y) player.velocity.y = Math.min(player.velocity.y, 0);
  player.position = best;
}
