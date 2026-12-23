import {
  add, distance, movingCircleContact, normalizeOrZero, scale, type Vec2,
} from '@hookblast/physics';
import { physicsAt } from './physics';
import { flyShot, grenadeFrom, shotTargets, shotNumbers } from './shots';
import { mates } from './rules';
import type { State } from './state';
import { blockAt, shareTerrain, supportOf, terrainOf } from './terrain';
import { BODY_RADIUS, DT, HOOK_GRAB_RADIUS, HURT_RADIUS, MUZZLE, VOLLEY } from './tuning';
import type { Block, Round, Seat, Shot } from './types';

export { dropOf, holdersOf, loadOver, type Drop, type Overhead } from './hazards/timber';

/** Cheap questions about a round, mainly for bots. None of them change it. */

/** The first floor under a point, and how far down it is from a body there. */
export function floorUnder(round: Round, { x, y }: Vec2): { y: number; gap: number; block: Block } | undefined {
  let best: Block | undefined;
  for (const block of round.blocks) {
    if (block.broken || block.kind === 'anchor' || block.kind === 'weight') continue;
    if (x + BODY_RADIUS <= block.x || x - BODY_RADIUS >= block.x + block.width || block.y < y + BODY_RADIUS - 3) continue;
    if (!best || block.y < best.y) best = block;
  }
  if (!best || best.y >= (round.water ?? Infinity)) return undefined;
  return { y: best.y, gap: best.y - y - BODY_RADIUS, block: best };
}

export const floorBelow = (round: Round, position: Vec2): boolean => floorUnder(round, position) !== undefined;

/** What this player stands on right now. */
export const standingOn = (round: Round, seat: Seat): Block | undefined => supportOf(round, round.players[seat].position, 5);

/** zCatch: everyone this player has caught, first one first. */
export const catchesOf = (round: Round, seat: Seat): Seat[] => round.players
  .filter(({ caught }) => caught?.by === seat).sort((a, b) => a.caught!.tick - b.caught!.tick).map(player => player.seat);

export interface ShotTrace {
  /** Where it goes off, and after how many ticks. */
  position: Vec2;
  ticks: number;
  /** The player it runs into, if any. Players are taken to stand still. */
  hits?: Seat;
  path: Vec2[];
}

/** Where a shot fired now would go. Costs about as much as `maxTicks` ticks of one grenade. */
export function traceShot(round: Round, seat: Seat, aim: Vec2, kind: Shot['kind'] = 'grenade', maxTicks?: number): ShotTrace {
  // Its own event list keeps bounces out of the real one.
  const state = { ...round, events: [] } as unknown as State;
  shareTerrain(round, state);
  const { position } = round.players[seat];
  const { speed, radius, life } = shotNumbers(round, position, kind);
  const longest = maxTicks ?? (kind === 'boomerang' ? life
    : round.areas.reduce((most, { change }) => Math.max(most, change[kind]?.life ?? 0), life));
  const shot: Shot = kind === 'grenade' ? grenadeFrom(round, seat, position, aim)
    : { id: -1, kind, owner: seat, age: 0, position: { ...position }, velocity: scale(normalizeOrZero(aim), speed) };
  const targets = shotTargets(state).filter(({ id }) => id !== seat && !mates(round, id, seat));
  const path = [{ ...position }];
  for (let ticks = 1; ticks <= longest; ticks++) {
    // A bot decides after the tick advances, and a fresh shot moves on that same tick.
    state.tick = round.tick + ticks - 1;
    const from = shot.position;
    const done = flyShot(state, shot, targets);
    path.push({ ...shot.position });
    if (!done) continue;
    const reach = HURT_RADIUS + (round.areas.length ? shotNumbers(state, from, kind).radius : radius);
    const hits = targets.find(target => target.id >= 0 && distance(target.position, shot.position) < reach)?.id;
    return { position: { ...shot.position }, ticks, hits, path };
  }
  return { position: { ...shot.position }, ticks: longest, path };
}

/** Aim that lands a shot on a spot, allowing for its drop. Undefined when out of reach. */
export function aimAt(round: Round, from: Vec2, to: Vec2, kind: Shot['kind'] = 'grenade'): Vec2 | undefined {
  const { speed, gravity, life } = shotNumbers(round, from, kind);
  const inFields = round.areas.length > 0 && kind !== 'boomerang';
  const arc = (start: Vec2, gravity: number) => kind !== 'boomerang' && Math.abs(gravity) < 1e-6
    ? normalizeOrZero({ x: to.x - start.x, y: to.y - start.y }) : arcTo(start, to, speed, gravity);
  let aim = arc(from, gravity);
  const muzzle = kind === 'grenade' ? MUZZLE : 0;
  // It starts dropping at the muzzle, and where that is depends on the aim. Two rounds are plenty.
  if (muzzle && distance(from, to) >= MUZZLE * 2) {
    for (let i = 0; i < 2 && aim; i++) aim = arc(add(from, scale(aim, muzzle)), gravity);
  }
  if (!inFields) return aim;
  const gravityAt = (spot: Vec2) => shotNumbers(round, spot, kind).gravity;
  aim ??= arc(from, gravityAt(to));
  // Try the arc through the area, then aim again with the amount of drop it actually had.
  for (let i = 0; i < 3 && aim; i++) {
    const start = add(from, scale(aim, muzzle));
    const velocity = scale(aim, speed);
    const time = (to.x - start.x) / velocity.x;
    if (!(time > 0 && time <= life * DT)) break;
    const { y } = freeFall(start, velocity, time, gravityAt);
    if (Math.abs(to.y - y) < 1) break;
    const average = 2 * (y - start.y - velocity.y * time) / (time * time);
    const next = arc(start, average);
    if (!next) break;
    aim = next;
  }
  return aim;
}

function arcTo(from: Vec2, to: Vec2, speed: number, gravity: number): Vec2 | undefined {
  const x = to.x - from.x;
  const y = to.y - from.y;
  // Solve for the flight time of the flatter arc.
  const b = speed * speed + gravity * y;
  const root = b * b - gravity * gravity * (x * x + y * y);
  if (root < 0) return undefined;
  const time = Math.sqrt(Math.max(0, 2 * (b - Math.sqrt(root)))) / gravity;
  return time > 0 ? normalizeOrZero({ x: x / time, y: y / time - gravity * time / 2 }) : { x: 0, y: 1 };
}

export type HookTarget =
  | { kind: 'block'; block: Block; position: Vec2; distance: number }
  | { kind: 'player'; seat: Seat; position: Vec2; distance: number };

/** How much faster than at the serve the volleyball flies in this rally. */
export const rallyPace = (round: Round): number =>
  Math.min(VOLLEY.hottest, 1 + Math.max(0, (round as State).rally.touches - VOLLEY.calm) * VOLLEY.heat);

/** What a hook thrown now would catch, with everyone standing still. */
export function hookTarget(round: Round, seat: Seat, aim: Vec2): HookTarget | undefined {
  const { position } = round.players[seat];
  const { hookLaunchOffset, hookLength } = physicsAt(round, position).move;
  const direction = normalizeOrZero(aim);
  const from = add(position, scale(direction, hookLaunchOffset));
  const to = add(position, scale(direction, hookLength));
  const wall = terrainOf(round).hooks.castSegment(from, to);
  let first = wall ? hookLaunchOffset + wall.distance : Infinity;
  let caught: Seat | undefined;
  if (round.rules.hook) {
    for (const rival of round.players as State['players']) {
      if (rival.seat === seat || mates(round, seat, rival.seat) || rival.out || rival.caught || rival.immuneUntil > round.tick) continue;
      const still = { start: rival.position, end: rival.position };
      const contact = movingCircleContact({ start: position, end: to }, still, HOOK_GRAB_RADIUS);
      if (contact !== undefined && contact * hookLength < first) [caught, first] = [rival.seat, contact * hookLength];
    }
  }
  if (caught !== undefined) {
    const target = round.players[caught].position;
    return { kind: 'player', seat: caught, position: { ...target }, distance: distance(position, target) };
  }
  const block = wall && blockAt(round, wall.point);
  return block && { kind: 'block', block, position: wall.point, distance: distance(position, wall.point) };
}

/** Where a body ends up if it stops steering, ignoring walls. */
export function coast(round: Round, { position, velocity }: { position: Vec2; velocity: Vec2 }, ticks: number, lead = 1): Vec2 {
  const time = ticks * DT * lead;
  if (round.areas.length) return freeFall(position, velocity, time, spot => physicsAt(round, spot).move.gravity);
  return { x: position.x + velocity.x * time, y: position.y + velocity.y * time + physicsAt(round, position).move.gravity * time * time / 2 };
}

/** A forecast without walls. Sample again each tick so it can cross a physics area's edge. */
function freeFall(position: Vec2, velocity: Vec2, time: number, gravityAt: (spot: Vec2) => number): Vec2 {
  const spot = { ...position };
  let speedY = velocity.y;
  for (let elapsed = 0; elapsed < time; elapsed += DT) {
    const dt = Math.min(DT, time - elapsed);
    const gravity = gravityAt(spot);
    spot.x += velocity.x * dt;
    spot.y += (speedY + gravity * dt / 2) * dt;
    speedY += gravity * dt;
  }
  return spot;
}
