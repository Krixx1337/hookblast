import { influence } from '../combat';
import { alive, emit, type State, type Timber } from '../state';
import { SOLID, smashBlocks, supportOf, terrainOf } from '../terrain';
import { BODY_RADIUS, DT, TIMBER, TUNING } from '../tuning';
import { HEIGHT, type Block, type Round, type RoundEvent, type Seat } from '../types';

/**
 * Whatever hangs on a stem comes down once the stem is gone. Stems hold a number, loads hang on one, and a block
 * can be both, so cutting one bamboo brings down everything after it. What comes loose together falls as one piece.
 */

/** Unbroken, and not on its way down itself. */
const holds = ({ broken, creaksUntil }: Block): boolean => !broken && creaksUntil === undefined;

const middleOf = (blocks: readonly Block[]) => ({
  x: (Math.min(...blocks.map(({ x }) => x)) + Math.max(...blocks.map(({ x, width }) => x + width))) / 2,
  y: (Math.min(...blocks.map(({ y }) => y)) + Math.max(...blocks.map(({ y, height }) => y + height))) / 2,
});
const bottomOf = (blocks: readonly Block[]): number => Math.max(...blocks.map(({ y, height }) => y + height));

function tell(round: State, { load, by }: Timber, phase: Extract<RoundEvent, { type: 'timber' }>['phase'], blocks: readonly Block[], y?: number): void {
  const middle = middleOf(blocks);
  emit(round, { type: 'timber', load, phase, blocks: blocks.map(({ id }) => id), position: { x: middle.x, y: y ?? middle.y }, by });
}

/** The rest of a standing bamboo, straight down from one of its blocks. */
function stumpOf(blocks: readonly Block[], from: Block): Block[] {
  const under = blocks.find(block => !block.broken && block.stem !== undefined && block.stem === from.load && block.x === from.x && Math.abs(block.y - from.y - from.height) < 1);
  return under ? [under, ...stumpOf(blocks, under)] : [];
}

/** These blocks just broke: whatever hung on nothing else starts to creak. */
export function loosen(round: State, broken: readonly Block[], by?: Seat): void {
  for (const root of new Set(broken.flatMap(({ stem }) => stem ?? []))) {
    const piece: Block[] = [];
    const numbers = [root];
    for (const number of numbers) {
      if (round.blocks.some(block => block.stem === number && holds(block))) continue;
      for (const block of round.blocks) {
        if (block.load !== number || !holds(block)) continue;
        block.creaksUntil = round.tick + TIMBER.creak;
        piece.push(block);
        if (block.stem !== undefined) numbers.push(block.stem);
      }
    }
    if (!piece.length) continue;
    const timber: Timber = { load: piece[0].load!, blocks: piece.map(({ id, y }) => ({ id, home: y })), speed: 0, by,
      stumps: broken.filter(({ stem }) => stem === root).flatMap(block => stumpOf(round.blocks, block)).map(({ id }) => id),
    };
    (round.timbers ??= []).push(timber);
    tell(round, timber, 'creak', piece);
  }
}

/** Let go of what has creaked long enough, and work out how far each piece falls this tick. moveBlocks takes it there. */
export function stepTimber(round: State): void {
  if (!round.blocks.some(({ broken, creaksUntil = Infinity }) => !broken && round.tick >= creaksUntil)) return;
  const pieces = round.timbers!.map(timber => ({ timber, blocks: restOf(round, timber) }))
    .filter(({ blocks }) => blocks.length && round.tick >= blocks[0].creaksUntil!);
  // From the bottom up, so nothing runs into a piece that is about to make way.
  for (const { timber, blocks } of pieces.sort((a, b) => bottomOf(b.blocks) - bottomOf(a.blocks))) {
    if (!blocks[0].falling) {
      for (const block of blocks) block.falling = true;
      tell(round, timber, 'fall', blocks);
      blameFor(round, timber, blocks);
      const stumps = round.blocks.filter(({ id, broken }) => !broken && timber.stumps.includes(id));
      if (stumps.length) smashBlocks(round, stumps, middleOf(stumps), timber.by);
    }
    timber.speed = Math.min(TIMBER.fastest, timber.speed + TIMBER.gravity * DT);
    fall(round, timber);
  }
}

const restOf = (round: Round, { blocks }: Timber): Block[] => {
  const ids = new Set(blocks.map(({ id }) => id));
  return round.blocks.filter(({ id, broken }) => !broken && ids.has(id));
};

/** Whoever cut it loose gets the credit for those it takes along. */
function blameFor(round: State, { by }: Timber, blocks: readonly Block[]): void {
  if (by === undefined) return;
  for (const player of alive(round)) {
    const floor = supportOf(round, player.position, 6);
    if (!floor || !blocks.includes(floor)) continue;
    // Standing on something that falls is no footing.
    player.footing = 0;
    influence(round, player, by, 'floor', 620);
  }
}

function fall(round: State, timber: Timber): void {
  for (;;) {
    const blocks = restOf(round, timber);
    if (!blocks.length) return;
    let travel = timber.speed * DT;
    let gap = Infinity;
    let struck = new Set<Block>();
    for (const other of round.blocks) {
      if (other.broken || !SOLID.has(other.kind) || blocks.includes(other)) continue;
      for (const { x, y, width, height } of blocks) {
        if (other.x + other.width - x < 0.01 || x + width - other.x < 0.01 || other.y < y + height - 1) continue;
        const between = other.y + (other.falling ? (other.velocity?.y ?? 0) * DT : 0) - y - height;
        if (between > gap + 0.01) continue;
        if (between < gap - 0.01) [gap, struck] = [between, new Set()];
        struck.add(other);
      }
    }
    const catching = [...struck].find(({ falling }) => falling);
    if (gap < travel && catching) {
      // Down together with what is under it.
      timber.speed = Math.min(timber.speed, (catching.velocity?.y ?? 0));
      travel = Math.max(0, gap);
    } else if (gap <= 0.01) {
      tell(round, timber, 'land', blocks, bottomOf(blocks));
      const position = { x: middleOf(blocks).x, y: bottomOf(blocks) };
      if (timber.speed < TIMBER.smash || [...struck].some(({ kind }) => kind !== 'brittle')) return void smashBlocks(round, blocks, position, timber.by);
      smashBlocks(round, [...struck], position, timber.by);
      timber.speed *= TIMBER.keep;
      continue;
    } else travel = Math.min(travel, gap);

    const surface = round.water ?? HEIGHT;
    if (!timber.wet && bottomOf(blocks) + travel >= surface) {
      timber.wet = true;
      tell(round, timber, 'land', blocks, surface);
      blameFor(round, timber, blocks);
    }
    if (blocks.every(({ y }) => y > surface)) return void smashBlocks(round, blocks, { x: middleOf(blocks).x, y: surface }, timber.by);
    for (const block of blocks) block.velocity = { x: 0, y: travel / DT };
    return;
  }
}

/**
 * After the pieces moved: whoever only has a shoulder under one is pushed aside, whoever is in the air is pushed
 * down, and whoever stands under it with nowhere left to go is crushed.
 */
export function squeeze(round: State, pieces: readonly Block[]): void {
  for (const player of alive(round)) {
    const { position, velocity } = player;
    const top = position.y - BODY_RADIUS;
    const over = pieces.filter(({ broken, x, y, width, height, velocity: speed }) => !broken
      && position.x + BODY_RADIUS > x && position.x - BODY_RADIUS < x + width && y + height > top && y < position.y + BODY_RADIUS
      && y + height - speed!.y * DT < top + 2);
    if (!over.length) continue;
    const terrain = terrainOf(round);
    const open = (spot: { x: number; y: number }) => !terrain.overlapsBox(spot, TUNING.bodyHalfSize);
    if (!over.some(({ x, width }) => position.x >= x && position.x <= x + width)) {
      const aside = over.flatMap(({ x, width }) => [x - BODY_RADIUS - 0.01, x + width + BODY_RADIUS + 0.01])
        .filter(x => Math.abs(x - position.x) <= BODY_RADIUS + 0.02 && open({ x, y: position.y }));
      if (aside.length) {
        position.x = aside[0];
        continue;
      }
    }
    const under = { x: position.x, y: bottomOf(over) + BODY_RADIUS + 0.01 };
    const speed = Math.max(...over.map(block => block.velocity!.y));
    if (open(under)) {
      player.position = under;
      velocity.y = Math.max(velocity.y, speed);
      continue;
    }
    const timber = round.timbers!.find(({ blocks }) => blocks.some(({ id }) => id === over[0].id))!;
    // Too slow to hurt, or somebody it may not hurt: it falls apart on their head.
    if (timber.speed < TIMBER.smash || round.over || player.immuneUntil > round.tick) smashBlocks(round, restOf(round, timber), { x: position.x, y: top }, timber.by);
    else player.crushedBy ??= timber.by === undefined || timber.by === player.seat ? 'nobody' : timber.by;
  }
}

/** Put a broken block back where it hung, before it grows again. */
export function sendHome(round: State, block: Block): void {
  const timber = round.timbers?.find(({ blocks }) => blocks.some(({ id }) => id === block.id));
  if (!timber) return;
  block.y = timber.blocks.find(({ id }) => id === block.id)!.home;
  timber.blocks = timber.blocks.filter(({ id }) => id !== block.id);
  if (!timber.blocks.length) round.timbers = round.timbers!.filter(other => other !== timber);
}

export interface Drop {
  /** How deep its underside gets before it shatters or drowns. */
  y: number;
  /** How far it falls until then. */
  fall: number;
  /** What it breaks on the way. */
  through: Block[];
}

/** Where a load ends up when it falls from where it is now, with everything else staying as it is. */
export function dropOf(round: Round, load: number): Drop | undefined {
  const timber = (round as State).timbers?.find(({ blocks }) => blocks.some(({ id }) => round.blocks.some(block => block.id === id && block.load === load && !block.broken)));
  const piece = timber ? restOf(round, timber) : round.blocks.filter(block => block.load === load && !block.broken);
  if (!piece.length) return undefined;
  const own = new Set([...piece, ...round.blocks.filter(({ id }) => timber?.stumps.includes(id)), ...(timber ? [] : holdersOf(round, load).flat())]);
  const ahead = round.blocks.filter(block => !block.broken && !block.falling && SOLID.has(block.kind) && !own.has(block)).flatMap(block => {
    const gaps = piece.filter(({ x, y, width, height }) => block.x + block.width - x >= 0.01 && x + width - block.x >= 0.01 && block.y >= y + height - 1)
      .map(({ y, height }) => block.y - y - height);
    return gaps.length ? [{ block, gap: Math.min(...gaps) }] : [];
  }).sort((a, b) => a.gap - b.gap);
  const bottom = bottomOf(piece);
  const deepest = (round.water ?? HEIGHT) - bottom;
  const through: Block[] = [];
  let speed = timber?.speed ?? 0;
  let fallen = 0;
  while (fallen < deepest) {
    speed = Math.min(TIMBER.fastest, speed + TIMBER.gravity * DT);
    while (ahead.length && ahead[0].gap - fallen <= 0.01) {
      const struck = ahead.filter(({ gap }) => gap <= ahead[0].gap + 0.01).map(({ block }) => block);
      if (speed < TIMBER.smash || struck.some(({ kind }) => kind !== 'brittle')) return { y: bottom + fallen, fall: fallen, through };
      through.push(...struck);
      ahead.splice(0, struck.length);
      speed *= TIMBER.keep;
    }
    fallen = Math.min(fallen + speed * DT, ahead[0]?.gap ?? Infinity);
  }
  return { y: bottom + deepest, fall: Math.max(0, deepest), through };
}

export interface Overhead {
  load: number;
  /** The nearest block of it. */
  block: Block;
  /** Free space between a body's head there and the block. */
  gap: number;
  state: 'hanging' | 'creaking' | 'falling';
}

/** What could come down on a body here. Bamboo in between is no shelter, anything firmer is. */
export function loadOver(round: Round, { x, y }: { x: number; y: number }): Overhead | undefined {
  const above = round.blocks.filter(block => !block.broken && SOLID.has(block.kind) && block.x < x + BODY_RADIUS && block.x + block.width > x - BODY_RADIUS && block.y + block.height <= y - BODY_RADIUS + 1)
    .sort((a, b) => b.y + b.height - a.y - a.height || a.id - b.id);
  for (const block of above) {
    if (block.load !== undefined) {
      const state = block.falling ? 'falling' : block.creaksUntil !== undefined ? 'creaking' : 'hanging';
      return { load: block.load, block, gap: Math.max(0, y - BODY_RADIUS - block.y - block.height), state };
    }
    if (block.kind !== 'brittle') return undefined;
  }
  return undefined;
}

/** What still holds a load up: it falls once one block out of every group is broken. */
export function holdersOf(round: Round, load: number): Block[][] {
  return round.blocks.filter(block => block.stem === load && holds(block)).map(stem => {
    const group = [stem];
    // Along the bamboo, for as long as it hangs on just one other block.
    for (let next: Block | undefined = stem; next?.load !== undefined;) {
      const above = round.blocks.filter(block => block.stem === next!.load && holds(block));
      next = above.length === 1 && !group.includes(above[0]) ? above[0] : undefined;
      if (next) group.push(next);
    }
    return group;
  });
}
