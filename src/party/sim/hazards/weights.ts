import { clamp, length, normalizeOrZero, sub } from '@hookblast/physics';
import { influence } from '../combat';
import { stagger } from '../motion';
import { physicsAt } from '../physics';
import { alive, emit, type State } from '../state';
import { BODY_RADIUS, DT } from '../tuning';
import type { Block } from '../types';

const GRAVITY = 1300;
const MAX_ANGLE = 1.25;

/** Swing every weight, as a velocity for moveBlocks to apply. */
export function swingWeights(round: State): void {
  for (const pendulum of round.pendulums) {
    const block = round.blocks.find(({ id }) => id === pendulum.block)!;
    const rate = GRAVITY / pendulum.length;
    // Energy as an angle: how far it would swing out from here.
    const reach = Math.hypot(pendulum.angle, pendulum.spin / Math.sqrt(rate));
    pendulum.spin *= 1 + clamp(pendulum.swing - reach, -0.5, 0.5) * 0.02;
    pendulum.spin -= rate * Math.sin(pendulum.angle) * DT;
    pendulum.angle += pendulum.spin * DT;
    if (Math.abs(pendulum.angle) > MAX_ANGLE) {
      pendulum.angle = clamp(pendulum.angle, -MAX_ANGLE, MAX_ANGLE);
      pendulum.spin *= -0.6;
    }
    const pivot = block.pivot!;
    const x = pivot.x + Math.sin(pendulum.angle) * pendulum.length - block.width / 2;
    const y = pivot.y + Math.cos(pendulum.angle) * pendulum.length - block.height / 2;
    block.velocity = { x: (x - block.x) / DT, y: (y - block.y) / DT };
  }
}

/** Weights shove bodies aside instead of blocking them, so nobody gets crushed. */
export function bumpWeights(round: State): void {
  for (const { block: id, pushedBy } of round.pendulums) {
    const block = round.blocks.find(candidate => candidate.id === id)!;
    const center = { x: block.x + block.width / 2, y: block.y + block.height / 2 };
    for (const player of alive(round)) {
      const offset = sub(player.position, center);
      if (player.hookedTo === id || length(offset) >= block.width / 2 + BODY_RADIUS) continue;
      const normal = length(offset) ? normalizeOrZero(offset) : { x: 0, y: -1 };
      const speed = (velocity: { x: number; y: number }) => velocity.x * normal.x + velocity.y * normal.y;
      const wanted = 300 + 1.3 * Math.max(0, speed(block.velocity!));
      const push = wanted - speed(player.velocity);
      if (push <= 0) continue;
      player.velocity.x += normal.x * push;
      player.velocity.y += normal.y * push;
      stagger(player, wanted);
      if (pushedBy && round.tick - pushedBy.tick < 180) influence(round, player, pushedBy.by, 'blast', wanted);
      emit(round, { type: 'bounce', block: id, position: { ...player.position }, strength: Math.min(wanted, physicsAt(round, player.position).move.maxVelocity) });
    }
  }
}

export function weightRect(pivot: Block['pivot'] & object, length: number, angle: number, size: number) {
  return {
    x: pivot.x + Math.sin(angle) * length - size / 2, y: pivot.y + Math.cos(angle) * length - size / 2, width: size, height: size,
  };
}
