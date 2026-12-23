import { add, dot, movingCircleContact, scale, sub, type Vec2 } from '@hookblast/physics';
import { canHurt } from './rules';
import { alive, type State } from './state';
import { terrainOf } from './terrain';
import { LASER } from './tuning';
import type { Round, Seat } from './types';

export interface Beam {
  /** Start, the bounce if there is one, and the end. */
  points: Vec2[];
  /** Whoever it stops at. */
  hit?: Seat;
}

/** Whether two points can see each other. */
export const inSight = (round: Round, from: Vec2, to: Vec2): boolean => !terrainOf(round).bodies.castSegment(from, to);

export const isSafe = (round: Round, seat: Seat): boolean => (round.players[seat].safeUntil ?? 0) > round.tick;

/** Where a laser fired this way goes. `aim` has length 1. It passes through whoever is protected, and never hits its owner. */
export function traceBeam(round: Round, seat: Seat, aim: Vec2): Beam {
  const { bodies } = terrainOf(round);
  const rivals = alive(round as State).filter(rival => canHurt(round, seat, rival.seat) && !isSafe(round, rival.seat));
  const points = [{ ...round.players[seat].position }];
  let direction = aim;
  let left = LASER.reach;
  for (let leg = 0; leg <= LASER.bounces && left > 1; leg++) {
    const from = points[leg];
    const wall = bodies.castSegment(from, add(from, scale(direction, left)));
    const length = wall?.distance ?? left;
    const to = add(from, scale(direction, length));
    let first = Infinity;
    let hit: Seat | undefined;
    for (const { seat: rival, position } of rivals) {
      const contact = movingCircleContact({ start: from, end: to }, { start: position, end: position }, LASER.radius);
      if (contact !== undefined && contact < first) [first, hit] = [contact, rival];
    }
    if (hit !== undefined) return { points: [...points, add(from, scale(direction, length * first))], hit };
    // A hair off the wall, so the next leg does not start inside it.
    points.push(wall ? add(wall.point, scale(wall.normal, 0.5)) : to);
    if (!wall) break;
    left -= length;
    direction = sub(direction, scale(wall.normal, 2 * dot(direction, wall.normal)));
  }
  return { points };
}
