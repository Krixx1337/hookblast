import { clamp, distance, normalizeOrZero, scale, type Vec2 } from '@hookblast/physics';
import { hit, hitPower, undercut, untouchable } from './combat';
import { pushBall } from './events';
import { dropHook } from './hooks';
import { stagger } from './motion';
import { layersOf, physicsAt } from './physics';
import { canHurt } from './rules';
import { outOfHalf } from './sides';
import { alive, emit, type Body, type State } from './state';
import { blockAt, crumbleBlocks, damageBlocks, isWeak, terrainOf, tilesNear } from './terrain';
import { BODY_HALF, HURT_RADIUS, SWAT } from './tuning';
import type { Block, Seat, Shot } from './types';

/**
 * The Spear: heavy, and thrown harder the longer it is wound up. It takes along whoever it hits, and a hard throw pins them
 * to the wall it meets. Any other hit gets them off it. A miss stays in the wall for a while, and hurts nobody there.
 * A hard throw smashes through breakable tiles first, with whoever is on it. What it sticks in then shakes, and falls a moment later.
 */

/** Closer to a wall than this counts as against it. */
const TOUCH = 2;

const between = (tap: number, full: number, { charge = 0 }: Shot): number => tap + (full - tap) * charge;

/** In the water, or over the middle where everybody has a half. */
const lost = (round: State, { position, owner }: Shot): boolean => position.y >= (round.water ?? Infinity) || outOfHalf(round, position.x, owner);

/** What it hit in flight. */
function struckBy(round: State, { owner, position, mod }: Shot): Seat | 'ball' | undefined {
  const { radius } = physicsAt(round, position, mod).spear;
  const [rival] = alive(round).filter(({ seat, position: at }) => canHurt(round, owner, seat) && distance(at, position) < HURT_RADIUS + radius)
    .sort((a, b) => distance(a.position, position) - distance(b.position, position));
  if (rival) return rival.seat;
  return round.ball && distance(round.ball.position, position) < round.ball.radius + radius + 0.01 ? 'ball' : undefined;
}

/** Leave it in the wall or floor it hit. False if it is not at one, because its time ran out in the air. */
function stick(round: State, spear: Shot): boolean {
  if (!spear.wall) return false;
  const { position } = spear;
  const block = blockAt(round, position);
  round.shots.push(Object.assign(spear, {
    resting: true, age: 0, velocity: { x: 0, y: 0 }, ...(block && { stuckTo: { block: block.id, x: position.x - block.x, y: position.y - block.y } }),
  }));
  return true;
}

/** Keep a stuck one where it is, also on something that moves. False once its time is up, or what it is stuck to is gone. */
export function hang(round: State, spear: Shot, lasts = physicsAt(round, spear.position, spear.mod).spear.stick): boolean {
  const { stuckTo } = spear;
  spear.age += 1;
  if (stuckTo) {
    const block = round.blocks.find(({ id }) => id === stuckTo.block);
    if (!block || block.broken) return false;
    spear.position = { x: block.x + stuckTo.x, y: block.y + stuckTo.y };
  }
  return spear.age < lasts && !lost(round, spear);
}

/** A spear that hit something, or whose time is up. */
export function landSpear(round: State, spear: Shot): void {
  const { owner, position, velocity } = spear;
  if (lost(round, spear)) return;
  const way = normalizeOrZero(velocity);
  const struck = struckBy(round, spear);
  if (struck === 'ball') pushBall(round, { by: owner, weapon: 'spear', way, strength: between(...SWAT.spear, spear) });
  else if (struck !== undefined) skewer(round, spear, round.players[struck], way);
  else {
    const { graze, cut } = physicsAt(round, position, spear.mod).spear;
    const { wall } = spear;
    const tile = wall && -(way.x * wall.x + way.y * wall.y) >= graze && blockAt(round, position, 'brittle');
    if (tile && smash(round, spear, [tile], tilesNear(round, position, cut))) {
      spear.wall = undefined;
      round.shots.push(spear);
      return;
    }
    spear.pointing = way;
    if (!stick(round, spear)) return;
    emit(round, { type: 'lodge', seat: owner, position: { ...position }, charge: spear.charge ?? 0 });
    shake(round, spear);
  }
}

function skewer(round: State, spear: Shot, victim: Body, way: Vec2): void {
  const { least, most, weak } = physicsAt(round, victim.position, spear.mod).spear;
  const strength = between(weak, 1, spear);
  const speed = clamp(hitPower(round, victim, 'spear', spear.mod) * round.rules.knock * strength, least, most);
  const takes = round.rules.strike === 'throw' && !untouchable(round, victim);
  hit(round, victim, spear.owner, 'spear', way, strength, { mod: spear.mod });
  if (!takes) return;
  dropHook(round, victim);
  victim.charge = victim.swing = undefined;
  victim.jumpBuffer = 0;
  // Only one can have them, and that is the last.
  round.shots = round.shots.filter(({ carrying }) => carrying?.seat !== victim.seat);
  round.shots.push(Object.assign(spear, { carrying: { seat: victim.seat, since: round.tick }, pointing: way, age: 0, velocity: scale(way, speed), position: { ...victim.position } }));
}

/** Nothing got them off it since: no other hit, and no hook while they are pinned. Whoever has the bomb can't be held. */
function holds(round: State, { carrying, resting }: Shot): boolean {
  const { seat, since } = carrying!;
  const { out, caught, hitAt, heldBy } = round.players[seat];
  return !out && !caught && hitAt <= since && !(resting && heldBy !== undefined) && round.bomb?.holder !== seat;
}

/** Before anybody moves: whoever is on a spear goes where it goes. */
export function carry(round: State): void {
  for (const spear of round.shots.filter(({ carrying }) => carrying)) {
    if (!holds(round, spear)) round.shots = round.shots.filter(shot => shot !== spear);
    else round.players[spear.carrying!.seat].velocity = spear.resting ? { x: 0, y: 0 } : { ...spear.velocity };
  }
}

/** After they moved. False once it lets go of them. */
export function haul(round: State, spear: Shot): boolean {
  if (!holds(round, spear)) return false;
  const victim = round.players[spear.carrying!.seat];
  const { carry, far, pin, pins, keep, headOn, cut } = physicsAt(round, victim.position, spear.mod).spear;
  if (spear.resting) {
    if (!hang(round, spear, pin) || terrainOf(round).bodies.overlapsBox(spear.position, BODY_HALF)) return false;
    victim.position = { ...spear.position };
    victim.velocity = { x: 0, y: 0 };
    return true;
  }
  spear.age += 1;
  spear.position = { ...victim.position };
  const way = normalizeOrZero(spear.velocity);
  for (const axis of ['x', 'y'] as const) {
    const side = Math.sign(way[axis]);
    const walls = side ? against(round, victim.position, axis, side) : [];
    const [wall] = walls;
    if (!wall) continue;
    // Bumpers have thrown them back already.
    if (walls.some(({ kind }) => kind === 'bumper')) return false;
    if (Math.abs(way[axis]) >= headOn) {
      // A light throw only bumps them into it.
      if ((spear.charge ?? 0) < pins) return false;
      const front = { ...victim.position, [axis]: victim.position[axis] + side * BODY_HALF[axis] };
      if (smash(round, spear, walls, tilesNear(round, front, cut))) continue;
      pinTo(round, spear, victim, wall);
      return true;
    }
    // Along a floor or wall it just goes on.
    spear.velocity[axis] = 0;
  }
  if (spear.age < between(carry, far, spear)) return true;
  victim.velocity = scale(spear.velocity, keep);
  stagger(victim, Math.hypot(victim.velocity.x, victim.velocity.y));
  return false;
}

function pinTo(round: State, spear: Shot, victim: Body, { id, x, y }: Block): void {
  const { position } = spear;
  Object.assign(spear, { resting: true, age: 0, velocity: { x: 0, y: 0 }, stuckTo: { block: id, x: position.x - x, y: position.y - y } });
  victim.velocity = { x: 0, y: 0 };
  emit(round, { type: 'lodge', seat: spear.owner, victim: victim.seat, position: { ...position }, charge: spear.charge ?? 0 });
  // It holds for longer than the pin does.
  shake(round, spear);
}

/** Through one more layer, if it has the force left and nothing `inTheWay` is too much for it. `near` goes too. */
function smash(round: State, spear: Shot, inTheWay: readonly Block[], near: readonly Block[]): boolean {
  const { owner, position, velocity, charge = 0, smashed = 0 } = spear;
  const numbers = physicsAt(round, position, spear.mod).spear;
  if (smashed >= layersOf(numbers, charge) || !inTheWay.every(block => block.kind === 'brittle' && isWeak(block))) return false;
  spear.smashed = smashed + 1;
  spear.velocity = scale(velocity, numbers.keen);
  undercut(round, [...new Set([...inTheWay, ...near.filter(isWeak)])], position, owner);
  return true;
}

/** Only the one tile it is in, and only after a hard throw. A tough one cracks first. */
function shake(round: State, { owner, position, stuckTo, charge = 0, mod }: Shot): void {
  const tile = round.blocks.find(({ id, kind, broken }) => id === stuckTo?.block && kind === 'brittle' && !broken);
  if (!tile || charge < physicsAt(round, position, mod).spear.pins || tile.crumbleAt !== undefined) return;
  if (!isWeak(tile)) return void damageBlocks(round, [tile], position, owner);
  crumbleBlocks(round, [tile]);
  tile.loosenedBy = owner;
}

/** Tiles that spears shook loose fall for whoever threw those. */
export function dropLoosened(round: State): void {
  for (const tile of round.blocks) {
    const { broken, crumbleAt = Infinity, loosenedBy, x, y, width, height } = tile;
    if (broken || loosenedBy === undefined || round.tick < crumbleAt) continue;
    undercut(round, [tile], { x: x + width / 2, y: y + height / 2 }, loosenedBy);
  }
}

/** What a body here is up against on this side. */
function against(round: State, position: Vec2, axis: 'x' | 'y', side: number): Block[] {
  const spot = { ...position, [axis]: position[axis] + side * TOUCH };
  if (!terrainOf(round).bodies.overlapsBox(spot, BODY_HALF)) return [];
  return round.blocks.filter(({ kind, broken, x, y, width, height }) => !broken && kind !== 'weight'
    && spot.x + BODY_HALF.x > x && spot.x - BODY_HALF.x < x + width && spot.y + BODY_HALF.y > y && spot.y - BODY_HALF.y < y + height);
}

/** The seat a spear has, if any. */
export const carried = ({ shots }: Pick<State, 'shots'>, seat: Seat): boolean => shots.some(({ carrying }) => carrying?.seat === seat);
