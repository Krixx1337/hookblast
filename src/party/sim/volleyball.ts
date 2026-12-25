import { add, dot, normalizeOrZero, RectCollisionWorld, scale, sub, vec, type SegmentHit, type Vec2 } from '@hookblast/physics';
import { springDirOf } from './hazards/springs';
import { rallyHeat, rallyPace } from './queries';
import { roofOf } from './sides';
import { BELT, DT, SPRING, TILE, VOLLEY } from './tuning';
import type { Ball, Round } from './types';

/** How the volleyball flies. The round, the bots and the landing marker all use this, so they always agree. */

/** The ball's centre against walls grown by its radius. Like bodies, it passes anchors. */
export const courtOf = (round: Round, r = VOLLEY.radius): RectCollisionWorld =>
  new RectCollisionWorld(round.blocks.filter(({ kind, broken }) => !broken && kind !== 'anchor').map(({ x, y, width, height }) => ({
    x: x - r, y: y - r, width: width + r * 2, height: height + r * 2,
  })));

/** One tick through free air: where it gets to, and the speed it has a `share` of the way there. */
export function fly(round: Round, { velocity, dips }: Pick<Ball, 'velocity' | 'dips'>): { move: Vec2; speedAt(share: number): Vec2 } {
  const time = DT * rallyPace(round);
  const drop = VOLLEY.gravity * (dips ? VOLLEY.dip : 1) * time;
  // Only speed along the court fades. Touching the fall would look like gravity letting go.
  const over = Math.max(0, Math.abs(velocity.x) - VOLLEY.cruise);
  const x = velocity.x - Math.sign(velocity.x) * over * VOLLEY.fade * time;
  return { move: scale(vec(x, velocity.y + drop / 2), time), speedAt: share => vec(x, velocity.y + drop * share) };
}

/** A number between a cold ball's and the hottest one's. */
export const heated = (round: Round, [cold, hot]: readonly number[]): number => cold + (hot - cold) * rallyHeat(round);

/** How fast a full hit sends the ball right now. */
export const smashOf = (round: Round): number => VOLLEY.smash * heated(round, VOLLEY.heat.power);

/** How a touch sends the ball off: never up into the roof, and only a smash that goes down dips. */
export function launch(round: Round, { position }: Pick<Ball, 'position'>, { x, y }: Vec2, smash: boolean): Pick<Ball, 'velocity' | 'smashed' | 'dips'> {
  const room = Math.max(0, position.y - VOLLEY.radius - VOLLEY.gap - roofOf(round));
  const rise = Math.min(VOLLEY.rise, Math.sqrt(2 * VOLLEY.gravity * room));
  const dips = smash && y > 0;
  return { velocity: vec(x * (smash ? VOLLEY.sweep : 1), Math.max(y * (dips ? VOLLEY.sweep : 1), -rise)), smashed: smash, dips };
}

export const isFloor = (round: Round, { normal, point }: SegmentHit): boolean =>
  normal.y < -0.5 && point.y >= round.blocks[0].y - VOLLEY.radius - 0.01;

/** Speed after a wall: lively off the sides, dull off the ceiling, and the net swallows most of it. */
export function rebound(round: Round, velocity: Vec2, { normal, point }: SegmentHit): Vec2 {
  const { side, ceiling, net, top } = VOLLEY.bounce;
  const near = VOLLEY.radius + 1;
  const hit = round.blocks.find(({ broken, kind, x, y, width, height }) => !broken && kind !== 'anchor'
    && point.x > x - near && point.x < x + width + near && point.y > y - near && point.y < y + height + near);
  if (hit?.kind === 'spring') {
    const dir = springDirOf(hit);
    const along = dot(velocity, dir);
    if (along < SPRING.ball * 0.85) return add(velocity, scale(dir, SPRING.ball - along));
  }
  const inNet = hit?.kind === 'net' || round.blocks.some(({ kind, x, y, width, height }) => kind === 'net'
    && point.x > x - near && point.x < x + width + near && point.y > y - near && point.y < y + height + near);
  const keep = hit?.kind === 'bumper' ? 1.2 : normal.y < -0.5 ? top : normal.y > 0.5 ? ceiling : inNet ? net : side;
  const bounced = sub(velocity, scale(normal, (1 + keep) * dot(normal, velocity)));
  if (normal.y < -0.5 && hit?.kind === 'belt') bounced.x += (hit.beltSpeed ?? BELT.speed) * 0.5;
  return bounced;
}

/** How high the net is. Where there is none, as high as on the court. */
export const netTop = ({ blocks }: Pick<Round, 'blocks'>): number => blocks.find(({ kind }) => kind === 'net')?.y ?? 22 * TILE;

/** Speed after a hit that sends it one way. The harder, the less of its own is left. */
export function swatted(round: Round, { position, velocity }: Pick<Ball, 'position' | 'velocity'>, way: Vec2, strength: number): Vec2 {
  const lift = position.y < netTop(round) - 64 && way.y > 0.15 ? 0 : -0.28 * Math.abs(way.x);
  return add(scale(velocity, 1 - strength), scale(normalizeOrZero(vec(way.x, way.y + lift)), smashOf(round) * strength));
}

/** Follow the ball until it lands, one spot per tick. Players and their blasts are not in the picture. */
export function forecast(round: Round, ball: Pick<Ball, 'position' | 'velocity' | 'dips'>, court = courtOf(round), longest = 240): Vec2[] {
  const spots = [ball.position];
  let { position, velocity } = ball;
  while (spots.length < longest) {
    const { move, speedAt } = fly(round, { velocity, dips: ball.dips });
    const wall = court.castSegment(position, add(position, move));
    const share = wall?.fraction ?? 1;
    position = add(position, scale(move, share));
    velocity = speedAt(share);
    spots.push(position);
    if (!wall) continue;
    if (isFloor(round, wall)) break;
    position = add(position, scale(wall.normal, 0.01));
    velocity = rebound(round, velocity, wall);
  }
  return spots;
}
