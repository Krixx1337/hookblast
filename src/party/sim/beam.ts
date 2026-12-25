import { add, distance, dot, nearestOn, normalizeOrZero, scale, sub, type Vec2 } from '@hookblast/physics';
import { physicsAt } from './physics';
import { canHurt } from './rules';
import { middleOf, outOfHalf } from './sides';
import { alive, type State } from './state';
import { terrainOf } from './terrain';
import { HURT_RADIUS } from './tuning';
import type { Round, Seat } from './types';

export interface Beam {
  /** Start, the bounce if there is one, and the end. */
  points: Vec2[];
  /** Whoever it stops at, where it passes nearest to them. */
  hit?: Seat;
}

/** Whether two points can see each other. */
export const inSight = (round: Round, from: Vec2, to: Vec2): boolean => !terrainOf(round).bodies.castSegment(from, to);

export const isSafe = (round: Round, seat: Seat): boolean => (round.players[seat].safeUntil ?? 0) > round.tick;

/** Which way a beam is going where it first meets something round, or undefined if it misses. It may be on its way through. */
export function crossing({ points }: Beam, spot: Vec2, radius: number): Vec2 | undefined {
  for (let i = 1; i < points.length; i++) {
    const [from, to] = [points[i - 1], points[i]];
    if (distance(nearestOn(from, to, spot), spot) < radius) return normalizeOrZero(sub(to, from));
  }
  return undefined;
}

/** Where a laser fired this way goes. `aim` has length 1. It passes through whoever is protected, and never hits its owner. With halves it ends at the middle. */
export function traceBeam(round: Round, seat: Seat, aim: Vec2): Beam {
  const { bodies } = terrainOf(round);
  const rivals = alive(round as State).filter(rival => canHurt(round, seat, rival.seat) && !isSafe(round, rival.seat));
  const { position, weapon, mod } = round.players[seat];
  const { reach, bounces } = physicsAt(round, position, weapon === 'laser' ? mod : undefined).laser;
  const points = [{ ...position }];
  let direction = aim;
  let left = reach;
  for (let leg = 0; leg <= bounces && left > 1; leg++) {
    const from = points[leg];
    let wall = bodies.castSegment(from, add(from, scale(direction, left)));
    let length = wall?.distance ?? left;
    if (outOfHalf(round, from.x + direction.x * length, seat)) {
      wall = undefined;
      length = Math.max(0, (middleOf(round) - from.x) / direction.x);
    }
    const to = add(from, scale(direction, length));
    let first = Infinity;
    let hit: Seat | undefined;
    let end = to;
    for (const { seat: rival, position } of rivals) {
      const nearest = nearestOn(from, to, position);
      const along = distance(from, nearest);
      // Not somebody behind, nor around a corner. A hair back from the wall, or that would be in the way too.
      if (!along || along >= first || distance(nearest, position) >= HURT_RADIUS) continue;
      if (inSight(round, add(from, scale(direction, Math.max(0, along - 0.5))), position)) [first, hit, end] = [along, rival, nearest];
    }
    if (hit !== undefined) return { points: [...points, end], hit };
    // A hair off the wall, so the next leg does not start inside it.
    points.push(wall ? add(wall.point, scale(wall.normal, 0.5)) : to);
    if (!wall) break;
    left -= length;
    direction = sub(direction, scale(wall.normal, 2 * dot(direction, wall.normal)));
  }
  return { points };
}
