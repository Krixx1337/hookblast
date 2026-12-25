import { add, clamp, clampLength, dot, length, scale, sub, type Rect, type Vec2 } from '@hookblast/physics';
import { blastFalloff } from './combat';
import { springDirOf } from './hazards/springs';
import { floorOf, middleOf, roofOf } from './sides';
import { BALL_BLAST, BELT, DT, FOOTBALL, SPRING } from './tuning';
import type { Block, Round } from './types';

/** How the football flies. Bots use the same code to see where it is going. */
export interface Flying {
  position: Vec2;
  velocity: Vec2;
}

/** Slower than this it stops bouncing and rolls. */
const REST = 45;

/** What the ball bounces off. Like bodies, it passes anchors. */
export const wallsOf = (round: Round): Block[] => round.blocks.filter(({ kind, broken }) => !broken && kind !== 'anchor');

type Wall = Rect & Partial<Pick<Block, 'kind' | 'beltSpeed' | 'springDir'>>;

/** Push the ball out of the walls, round corners included. Returns the hardest knock, whether it is on a floor, and any belt surface speed. */
function meetWalls(ball: Flying, walls: readonly Wall[]): { power: number; rolling: boolean; belt: number } {
  let power = 0;
  let rolling = false;
  let belt = 0;
  for (const wall of walls) {
    const { x, y, width, height } = wall;
    const near = { x: clamp(ball.position.x, x, x + width), y: clamp(ball.position.y, y, y + height) };
    const offset = sub(ball.position, near);
    const gap = length(offset);
    if (gap >= FOOTBALL.radius || gap === 0) continue;
    const normal = scale(offset, 1 / gap);
    ball.position = add(near, scale(normal, FOOTBALL.radius));
    if (wall.kind === 'spring') {
      const dir = springDirOf(wall);
      const along = dot(ball.velocity, dir);
      if (along < SPRING.ball * 0.85) {
        ball.velocity.x += dir.x * (SPRING.ball - along);
        ball.velocity.y += dir.y * (SPRING.ball - along);
        power = Math.max(power, SPRING.ball);
      }
      continue;
    }
    if (normal.y < -0.9) {
      rolling = true;
      if (wall.kind === 'belt') belt = wall.beltSpeed ?? BELT.speed;
    }
    const into = -dot(ball.velocity, normal);
    if (into <= 0) continue;
    power = Math.max(power, into);
    const bounce = wall.kind === 'bumper' ? 1.25 : FOOTBALL.bounce;
    const kick = wall.kind === 'bumper' ? Math.max(into, 420) : into;
    ball.velocity = add(ball.velocity, scale(normal, kick * (into < REST && wall.kind !== 'bumper' ? 1 : 1 + bounce)));
  }
  return { power, rolling, belt };
}

/**
 * One tick of flight, in steps far smaller than the ball so it cannot pass through anything. `meet` runs
 * in every step with the share of the tick gone by. Returns the hardest knock against a wall.
 */
export function rollBall(ball: Flying, walls: readonly Wall[], meet?: (share: number) => void): number {
  ball.velocity = clampLength({ x: ball.velocity.x * 0.998, y: ball.velocity.y * 0.998 + FOOTBALL.gravity * DT }, FOOTBALL.fastest);
  const steps = Math.max(1, Math.ceil(length(ball.velocity) * DT / 10));
  let power = 0;
  let rolling = false;
  for (let i = 1; i <= steps; i++) {
    ball.position = add(ball.position, scale(ball.velocity, DT / steps));
    meet?.(i / steps);
    const met = meetWalls(ball, walls);
    power = Math.max(power, met.power);
    rolling ||= met.rolling;
    if (met.belt) {
      ball.position.x += met.belt * (DT / steps);
      meetWalls(ball, walls);
    }
  }
  if (rolling) ball.velocity.x *= 0.992;
  return power;
}

/** Speed after a blast. It keeps some of its own, being heavy. */
export function blasted({ position, velocity }: Flying, center: Vec2): { velocity: Vec2; strength: number } {
  const offset = sub(position, center);
  const strength = blastFalloff(length(offset) - FOOTBALL.radius * 0.8, BALL_BLAST);
  const gap = length(offset) || 1;
  const push = { x: offset.x / gap, y: offset.y / gap - FOOTBALL.lift * Math.abs(offset.x / gap) };
  return {
    strength,
    velocity: add(scale(velocity, 1 - 0.6 * strength), scale(push, FOOTBALL.blast * strength / (length(push) || 1))),
  };
}

/** Speed after a hit that sends it one way. The harder, the less of its own is left. */
export function swatted({ velocity }: Pick<Flying, 'velocity'>, way: Vec2, strength: number): Vec2 {
  const push = { x: way.x, y: way.y - FOOTBALL.lift * Math.abs(way.x) };
  return add(scale(velocity, 1 - strength), scale(push, FOOTBALL.swat * strength / (length(push) || 1)));
}

/** The mouths, as distance from the sides and height on this map. They go by its floor, or on a tall one nobody would get there. */
export function goalOf(round: Pick<Round, 'blocks' | 'size'>): { depth: number; top: number; bottom: number } {
  const { depth, bar, sill } = FOOTBALL.goal;
  const floor = floorOf(round);
  return { depth, top: floor - bar, bottom: floor - sill };
}

/** Where a new ball hangs: over the middle, and clear of the roof. */
export const serveOf = (round: Pick<Round, 'blocks' | 'size'>): Vec2 =>
  ({ x: middleOf(round), y: Math.max(roofOf(round) + FOOTBALL.radius * 2, floorOf(round) - FOOTBALL.serve) });

/** Whose net the whole ball is in, as the team that scores. */
export function goalFor({ x }: Vec2, width: number): 0 | 1 | undefined {
  const inside = FOOTBALL.goal.depth - FOOTBALL.radius;
  return x < inside ? 1 : x > width - inside ? 0 : undefined;
}
