import { applyImpulse, clamp, dot, length, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { deflect, hit } from '../combat';
import { canHurt } from '../rules';
import { alive } from '../state';
import { terrainOf } from '../terrain';
import { BODY_RADIUS, SCATTER } from '../tuning';
import type { Weapon } from '.';

/** Share of the full shove for a rival at this distance. */
export const scatterFalloff = (distance: number): number => clamp((SCATTER.range - distance) / (SCATTER.range - 90), 0, 1);

export const scatter: Weapon = {
  reload: SCATTER.reload,
  shots: SCATTER.shots,
  fire(round, player) {
    const { bodies } = terrainOf(round);
    for (const rival of alive(round)) {
      if (!canHurt(round, player.seat, rival.seat)) continue;
      const offset = sub(rival.position, player.position);
      const distance = length(offset);
      const strength = scatterFalloff(distance);
      // The cone covers a body whose edge is inside it.
      const spread = SCATTER.halfAngle + Math.atan2(BODY_RADIUS, distance);
      const facing = distance < BODY_RADIUS || dot(normalizeOrZero(offset), player.aim) >= Math.cos(spread);
      if (!strength || !facing || bodies.castSegment(player.position, rival.position)) continue;
      hit(round, rival, player.seat, 'scatter', normalizeOrZero({
        x: offset.x / (distance || 1) + player.aim.x, y: offset.y / (distance || 1) + player.aim.y,
      }), strength);
    }
    for (const shot of round.shots) {
      const offset = sub(shot.position, player.position);
      if (shot.owner === player.seat || length(offset) > SCATTER.range) continue;
      if (dot(normalizeOrZero(offset), player.aim) > Math.cos(SCATTER.halfAngle * 1.3)) deflect(shot, player.seat, player.aim);
    }
    // Recoil cancels a fall first, so aiming down always lifts.
    if (player.aim.y > 0.3) player.velocity.y = Math.min(player.velocity.y, 0);
    const recoil = scale(player.aim, -SCATTER.recoil);
    if (player.grounded) {
      // Hop, and make up for the one tick of floor friction still to come.
      recoil.x *= 1.7;
      recoil.y -= 200;
    }
    applyImpulse(player, recoil);
  },
};
