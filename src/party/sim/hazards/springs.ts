import { clamp, dot, length, normalizeOrZero, type Vec2 } from '@hookblast/physics';
import { alive, emit, type State } from '../state';
import { BODY_RADIUS, SPRING } from '../tuning';
import type { Block } from '../types';

/** Normalized launch direction of a spring block, defaulting to straight up. */
export function springDirOf(block: Pick<Block, 'springDir'>): Vec2 {
  const raw = block.springDir ?? { x: 0, y: -1 };
  return length(raw) > 1e-6 ? normalizeOrZero(raw) : { x: 0, y: -1 };
}

/** Launch any player or ball touching a spring block along its `springDir`. */
export function stepSprings(round: State): void {
  const springs = round.blocks.filter(({ kind, broken }) => kind === 'spring' && !broken);
  if (!springs.length) return;

  for (const player of alive(round)) {
    const { position, velocity } = player;
    for (const spring of springs) {
      const { id, x, y, width, height } = spring;
      const gaps = [x - position.x, position.x - x - width, y - position.y, position.y - y - height]
        .map(gap => gap - BODY_RADIUS);
      if (Math.max(...gaps) > 2) continue;
      const dir = springDirOf(spring);
      const along = dot(velocity, dir);
      if (along >= SPRING.speed * 0.85) continue;
      velocity.x += dir.x * (SPRING.speed - along);
      velocity.y += dir.y * (SPRING.speed - along);
      player.airJumpsUsed = 0;
      emit(round, {
        type: 'bounce',
        block: id,
        position: { x: clamp(position.x, x, x + width), y: clamp(position.y, y, y + height) },
        strength: SPRING.speed,
      });
      break;
    }
  }

  const { ball } = round;
  if (ball && round.tick >= ball.servedAt && !ball.fuse) {
    for (const spring of springs) {
      const { id, x, y, width, height } = spring;
      const nearX = clamp(ball.position.x, x, x + width);
      const nearY = clamp(ball.position.y, y, y + height);
      if (Math.hypot(ball.position.x - nearX, ball.position.y - nearY) > ball.radius + 2) continue;
      const dir = springDirOf(spring);
      const along = dot(ball.velocity, dir);
      if (along >= SPRING.ball * 0.85) continue;
      ball.velocity.x += dir.x * (SPRING.ball - along);
      ball.velocity.y += dir.y * (SPRING.ball - along);
      emit(round, {
        type: 'bounce',
        block: id,
        position: { x: nearX, y: nearY },
        strength: SPRING.ball,
      });
      break;
    }
  }
}
