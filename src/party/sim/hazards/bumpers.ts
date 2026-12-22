import type { Vec2 } from '@hookblast/physics';
import { stagger } from '../motion';
import { alive, emit, type State } from '../state';
import { BODY_RADIUS } from '../tuning';

/** How fast a bumper sends something back. Livelier than it came in, within reason. */
export const bounceSpeed = (into: number, least = 560): number => Math.min(1150, Math.max(least, into * 1.05));

/** `before` holds the speeds players had before they were stopped by the bumper. */
export function bouncePlayers(round: State, before: readonly Vec2[]): void {
  const bumpers = round.blocks.filter(({ kind, broken }) => kind === 'bumper' && !broken);
  if (!bumpers.length) return;
  for (const player of alive(round)) {
    for (const { id, x, y, width, height } of bumpers) {
      const { position, velocity } = player;
      // Gaps are positive outside the block; the body touches when all are near zero or less.
      const gaps = [x - position.x, position.x - x - width, y - position.y, position.y - y - height]
        .map(gap => gap - BODY_RADIUS);
      const gap = Math.max(...gaps);
      if (gap > 1.5) continue;
      const side = gaps.indexOf(gap);
      const normal = [{ x: -1, y: 0 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 0, y: 1 }][side];
      const speed = velocity.x * normal.x + velocity.y * normal.y;
      const was = before[player.seat];
      const into = Math.max(0, -(was.x * normal.x + was.y * normal.y));
      if (speed > 1 || (side < 2 && into < 30)) continue;
      const strength = bounceSpeed(into, side === 2 ? 760 : 560);
      if (side < 2) {
        velocity.x = normal.x * strength;
        velocity.y = Math.min(velocity.y, was.y, -180);
        stagger(player, strength);
      } else {
        velocity.y = normal.y * strength;
        velocity.x = was.x;
      }
      player.airJumpsUsed = 0;
      emit(round, { type: 'bounce', block: id, position: { x: position.x - normal.x * BODY_RADIUS, y: position.y - normal.y * BODY_RADIUS }, strength });
      break;
    }
  }
}
