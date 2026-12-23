import { distance, dot, length, normalizeOrZero, sub, type Vec2 } from '@hookblast/physics';
import { inSight, traceBeam } from '../sim/beam';
import { traceThrow } from '../sim/boomerangs';
import { BOOMERANG, CURVE, DT } from '../sim/tuning';
import type { Round } from '../sim/types';
import { roll, type Mind } from './mind';

/** A way to hit somebody who is not in plain sight, or who doesn't expect it. */
export interface Trick {
  aim: Vec2;
  /** Where to aim once it flies: always this way, or along with it until it has bounced. */
  steer: Vec2 | 'bank';
  until: number;
  /** Worth it even with whoever it is after in plain view. */
  showy?: boolean;
  /** A curveball, and how hard. The aim has to come round to `aim` while letting go. */
  curve?: number;
}

export const speedAt = (charge: number): number => BOOMERANG.slow + (BOOMERANG.fast - BOOMERANG.slow) * charge;
export const reachAt = (charge: number): number => speedAt(charge) * (BOOMERANG.near + (BOOMERANG.far - BOOMERANG.near) * charge) * DT;
export const turned = ({ x, y }: Vec2, angle: number): Vec2 =>
  ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });

/** Radians the aim has to turn while letting go, for this much curve. */
export const whipFor = (curve: number): number => Math.sign(curve) * (CURVE.still + Math.abs(curve) * (CURVE.full - CURVE.still));

const CURVES = [0.35, 0.6, 0.9];
/** Curveballs thrown to the right with nothing in the way. They all look like this, only turned. */
const shapes = new Map<number, Vec2[]>();
const NOWHERE = { players: [{ position: { x: 0, y: 0 } }], blocks: [] } as unknown as Round;

function shapeOf(curve: number): Vec2[] {
  let shape = shapes.get(curve);
  if (!shape) shapes.set(curve, shape = traceThrow(NOWHERE, 0, { x: 1, y: 0 }, 1, curve));
  return shape;
}

/** The aim for a curveball at full wind-up that comes by a spot, if nothing is in its way. */
export function curveTo(round: Round, mind: Mind, spot: Vec2, curve: number): Vec2 | undefined {
  const offset = sub(spot, round.players[mind.seat].position);
  const reach = length(offset);
  const shape = shapeOf(curve);
  const there = shape.findIndex(point => length(point) >= reach);
  if (there < 0) return undefined;
  const angle = Math.atan2(offset.y, offset.x) - Math.atan2(shape[there].y, shape[there].x);
  const aim = { x: Math.cos(angle), y: Math.sin(angle) };
  const point = traceThrow(round, mind.seat, aim, 1, curve)[there];
  return point && distance(point, spot) < 45 ? aim : undefined;
}

/** A curveball round whatever is in between, or just for show. */
export function findCurve(round: Round, mind: Mind, spot: Vec2): Trick | undefined {
  // A slow wrist can't whip it round.
  const curves = CURVES.filter(curve => whipFor(curve) <= CURVE.window * mind.skill.turn * DT);
  for (const side of roll(mind) < 0.5 ? [1, -1] : [-1, 1]) {
    for (const curve of curves) {
      const aim = curveTo(round, mind, spot, curve * side);
      if (aim) return { aim, steer: aim, curve: curve * side, showy: true, until: round.tick + 90 };
    }
  }
  return undefined;
}

/** A curve or an arc over or under what is in between, or off a wall. */
export function findTrick(round: Round, mind: Mind, spot: Vec2): Trick | undefined {
  const { position } = round.players[mind.seat];
  const curve = roll(mind) < mind.style.likes.curve * 0.7 ? findCurve(round, mind, spot) : undefined;
  if (curve) return curve;
  const until = round.tick + 40;
  const ahead = normalizeOrZero(sub(spot, position));
  const reach = distance(position, spot);
  // Starts this far to one side and bends back across: a piece of a circle with both ends on the line.
  const lean = BOOMERANG.bend * reach / speedAt(1) / 2;
  if (reach < reachAt(1)) {
    for (const side of roll(mind) < 0.5 ? [1, -1] : [-1, 1]) {
      const middle = reach / 2 * Math.tan(lean / 2) * side;
      const top = { x: (position.x + spot.x) / 2 - ahead.y * middle, y: (position.y + spot.y) / 2 + ahead.x * middle };
      if (inSight(round, position, top) && inSight(round, top, spot)) return { aim: turned(ahead, lean * side), steer: turned(ahead, -1.3 * side), until };
    }
  }
  const from = roll(mind) * Math.PI * 2;
  for (let i = 0; i < 40; i++) {
    const angle = from + i * Math.PI / 20;
    const aim = { x: Math.cos(angle), y: Math.sin(angle) };
    const { hit, points: [start, wall, end] } = traceBeam(round, mind.seat, aim);
    if (hit !== mind.target || !end) continue;
    // Not so squarely that it would drop.
    const turn = dot(normalizeOrZero(sub(wall, start)), normalizeOrZero(sub(end, wall)));
    if (turn > -0.55 && distance(start, wall) + distance(wall, end) < reachAt(1) * 0.85) return { aim, steer: 'bank', until };
  }
  return undefined;
}
