import { clamp, normalizeOrZero, scale, type Vec2 } from '@hookblast/physics';
import { hit, hitPower, undercut, untouchable } from './combat';
import { pushBall } from './events';
import { dropHook } from './hooks';
import { stagger } from './motion';
import { physicsAt } from './physics';
import { emit, type Body, type State } from './state';
import { crumbleBlocks, damageBlocks, isWeak, terrainOf } from './terrain';
import { BODY_HALF, SWAT } from './tuning';
import type { Block, Seat, Shot } from './types';
import { hang, lost, stick, struckBy } from './yank';

/**
 * The Spear: heavy, and thrown harder the longer it is wound up. It takes along whoever it hits, and a hard throw pins them
 * to the wall it meets. Any other hit gets them off it. A miss stays in the wall for a while, and hurts nobody there.
 * What a hard throw sticks in shakes, and falls a moment later.
 */

/** Closer to a wall than this counts as against it. */
const TOUCH = 2;

const between = (tap: number, full: number, { charge = 0 }: Shot): number => tap + (full - tap) * charge;

/** A spear that hit something, or whose time is up. */
export function landSpear(round: State, spear: Shot): void {
  const { owner, position, velocity } = spear;
  if (lost(round, spear)) return;
  const way = normalizeOrZero(velocity);
  const struck = struckBy(round, spear);
  if (struck === 'ball') pushBall(round, { by: owner, weapon: 'spear', way, strength: between(...SWAT.spear, spear) });
  else if (struck !== undefined) skewer(round, spear, round.players[struck], way);
  else {
    spear.pointing = way;
    if (!stick(round, spear)) return;
    emit(round, { type: 'lodge', seat: owner, position: { ...position }, charge: spear.charge ?? 0 });
    shake(round, spear);
  }
}

function skewer(round: State, spear: Shot, victim: Body, way: Vec2): void {
  const { least, most, weak } = physicsAt(round, victim.position).spear;
  const strength = between(weak, 1, spear);
  const speed = clamp(hitPower(round, victim, 'spear') * round.rules.knock * strength, least, most);
  const takes = round.rules.strike === 'throw' && !untouchable(round, victim);
  hit(round, victim, spear.owner, 'spear', way, strength);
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
  const { carry, far, pin, pins, keep, headOn } = physicsAt(round, victim.position).spear;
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
    const wall = way[axis] && against(round, victim.position, axis, Math.sign(way[axis]));
    if (!wall) continue;
    // Bumpers have thrown them back already.
    if (wall.kind === 'bumper') return false;
    if (Math.abs(way[axis]) >= headOn) {
      // A light throw only bumps them into it.
      if ((spear.charge ?? 0) < pins) return false;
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

/** Only the one tile it is in, and only after a hard throw. A tough one cracks first. */
function shake(round: State, { owner, position, stuckTo, charge = 0 }: Shot): void {
  const tile = round.blocks.find(({ id, kind, broken }) => id === stuckTo?.block && kind === 'brittle' && !broken);
  if (!tile || charge < physicsAt(round, position).spear.pins || tile.crumbleAt !== undefined) return;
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
function against(round: State, position: Vec2, axis: 'x' | 'y', side: number): Block | undefined {
  const spot = { ...position, [axis]: position[axis] + side * TOUCH };
  if (!terrainOf(round).bodies.overlapsBox(spot, BODY_HALF)) return undefined;
  return round.blocks.find(({ kind, broken, x, y, width, height }) => !broken && kind !== 'weight'
    && spot.x + BODY_HALF.x > x && spot.x - BODY_HALF.x < x + width && spot.y + BODY_HALF.y > y && spot.y - BODY_HALF.y < y + height);
}

/** The seat a spear has, if any. */
export const carried = ({ shots }: Pick<State, 'shots'>, seat: Seat): boolean => shots.some(({ carrying }) => carrying?.seat === seat);
