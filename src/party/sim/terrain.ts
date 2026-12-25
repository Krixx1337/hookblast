import {
  RectCollisionWorld, type AabbHalfSize, type CollisionWorld, type MoveBoxResult, type Rect, type SegmentHit, type Vec2,
} from '@hookblast/physics';
import { loosen, squeeze } from './hazards/timber';
import { emit, type Body, type State } from './state';
import { BELT, BODY_HALF, BODY_RADIUS, CRUMBLE_TICKS, DT } from './tuning';
import type { Block, Round, Seat } from './types';

/** Whole tiles as few big rectangles, so mass costs little however many tiles it has. */
function joined(blocks: readonly Block[]): Rect[] {
  const rows: Rect[] = [];
  for (const { x, y, width, height } of blocks) {
    const last = rows.at(-1);
    if (last && last.y === y && last.height === height && Math.abs(last.x + last.width - x) < 0.01) last.width = x + width - last.x;
    else rows.push({ x, y, width, height });
  }
  const joints = new Map<string, Rect>();
  return rows.filter(row => {
    const above = joints.get(`${row.x},${row.width},${row.y}`);
    if (above) above.height += row.height;
    const whole = above ?? row;
    joints.set(`${row.x},${row.width},${row.y + row.height}`, whole);
    return !above;
  });
}

/** What bodies and falling timber stop at. */
export const SOLID = new Set<Block['kind']>(['solid', 'brittle', 'bumper', 'raft', 'net', 'belt', 'spring']);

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
    const floors = joined(whole.filter(block => SOLID.has(block.kind)));
    const weights = whole.filter(block => block.kind === 'weight');
    this.bodies = new RectCollisionWorld(floors);
    this.shots = new RectCollisionWorld([...floors, ...weights]);
    this.hooks = new RectCollisionWorld([...floors, ...weights, ...whole.filter(block => block.kind === 'anchor')]);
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

/** Fewer connected tiles than this cannot hold on by themselves. */
const CRUMBS = 3;

/** Bits of floor that a break leaves hanging alone drop too, so nobody hides on a crumb. */
export function strandedBy(blocks: readonly Block[], broken: readonly Block[]): Block[] {
  const whole = blocks.filter(block => !block.broken && !broken.includes(block) && SOLID.has(block.kind));
  const stranded = new Set<Block>();
  for (const start of whole) {
    if (stranded.has(start) || start.kind !== 'brittle' || !broken.some(gone => touching(start, gone))) continue;
    const piece = [start];
    for (let i = 0; i < piece.length && piece.length < CRUMBS; i++) {
      piece.push(...whole.filter(other => !piece.includes(other) && touching(piece[i], other)));
    }
    if (piece.length < CRUMBS && piece.every(({ kind }) => kind === 'brittle')) piece.forEach(block => stranded.add(block));
  }
  return [...stranded];
}

/** Side by side or one on top of the other, sharing an edge. */
function touching(a: Block, b: Block): boolean {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.abs(across) < 1 && down > 1 || Math.abs(down) < 1 && across > 1;
}

/** Brittle blocks this close to a spot. */
export const tilesNear = (round: Round, position: Vec2, reach: number): Block[] =>
  round.blocks.filter(block => block.kind === 'brittle' && !block.broken && blockDistance(block, position) < reach);

/** Whether one more blast takes this brittle block out. */
export const isWeak = ({ tough, cracked }: Block): boolean => !tough || !!cracked;

/** One blast on these brittle blocks: weak ones break, and crumbs with them. Tough ones crack first. Returns what broke. */
export function damageBlocks(round: State, blocks: readonly Block[], position: Vec2, by?: Seat): Block[] {
  const broken = blocks.filter(isWeak);
  broken.push(...strandedBy(round.blocks, broken));
  const cracked = blocks.filter(block => !broken.includes(block));
  for (const block of cracked) block.cracked = true;
  if (cracked.length) emit(round, { type: 'crack', blocks: cracked.map(({ id }) => id), position: { ...position }, by });
  breakBlocks(round, broken, position, by);
  return broken;
}

/** Make brittle blocks shake. They fall by themselves a moment later, tough or not. */
export function crumbleBlocks(round: State, blocks: readonly Block[]): void {
  const shaking = blocks.filter(({ kind, broken, crumbleAt }) => kind === 'brittle' && !broken && crumbleAt === undefined);
  if (!shaking.length) return;
  for (const block of shaking) block.crumbleAt = round.tick + CRUMBLE_TICKS;
  emit(round, { type: 'crumble', blocks: shaking.map(({ id }) => id) });
}

/** Drop whatever has shaken long enough, and the crumbs it leaves. */
export function dropCrumbled(round: State): void {
  const due = round.blocks.filter(({ broken, crumbleAt = Infinity }) => !broken && round.tick >= crumbleAt);
  if (!due.length) return;
  due.push(...strandedBy(round.blocks, due));
  const middle = due.reduce((sum, { x, y, width, height }) => ({ x: sum.x + x + width / 2, y: sum.y + y + height / 2 }), { x: 0, y: 0 });
  breakBlocks(round, due, { x: middle.x / due.length, y: middle.y / due.length });
}

/** Break blocks for good, tough or not, and the crumbs they leave. */
export function smashBlocks(round: State, blocks: readonly Block[], position: Vec2, by?: Seat): void {
  breakBlocks(round, [...blocks, ...strandedBy(round.blocks, blocks)], position, by);
}

/** As good as new. */
export function mendBlock(block: Block): void {
  block.broken = false;
  block.cracked = undefined;
  block.crumbleAt = block.loosenedBy = undefined;
  block.growAt = undefined;
  block.creaksUntil = undefined;
  block.falling = undefined;
}

/** Break blocks. Hooks stuck in them come loose, and so does what they held up. */
function breakBlocks(round: State, blocks: readonly Block[], position: Vec2, by?: Seat): void {
  if (!blocks.length) return;
  for (const block of blocks) {
    block.broken = true;
    if (block.falling) block.velocity = undefined;
  }
  refreshTerrain(round);
  loosenHooks(round, blocks.map(block => block.id));
  emit(round, { type: 'break', blocks: blocks.map(block => block.id), position: { ...position }, by });
  loosen(round, blocks, by);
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
    let terrain = refreshTerrain(round);
    for (const { player, velocity } of riders) {
      player.position = terrain.moveBox(player.position, velocity, BODY_HALF, DT).position;
    }
    const falling = moving.filter(block => block.falling);
    if (falling.length) {
      squeeze(round, falling);
      terrain = terrainOf(round);
    }
    for (const player of round.players) {
      if (!player.out && player.crushedBy === undefined) free(terrain, player);
      const block = player.hookedTo !== undefined && moving.find(({ id }) => id === player.hookedTo);
      if (block) {
        player.hook.position.x += block.velocity!.x * DT;
        player.hook.position.y += block.velocity!.y * DT;
      }
    }
  } else refreshTerrain(round);

  // Conveyor belts stay put, carrying whoever stands on their top surface horizontally.
  if (round.blocks.some(({ kind, broken }) => kind === 'belt' && !broken)) {
    const terrain = terrainOf(round);
    for (const player of round.players) {
      if (player.out || player.velocity.y < -1) continue;
      const support = supportOf(round, player.position);
      if (support?.kind !== 'belt') continue;
      const speed = support.beltSpeed ?? BELT.speed;
      if (speed) player.position = terrain.moveBox(player.position, { x: speed, y: 0 }, BODY_HALF, DT).position;
    }
  }
}

/** Push a body out of any block that moved into it, the shortest way that is really open. */
export function free(terrain: Terrain, player: Pick<Body, 'position' | 'velocity'>): void {
  const { position } = player;
  const half = BODY_HALF;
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
