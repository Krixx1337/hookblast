import { applyImpulse, dot, length, normalizeOrZero, scale, sub } from '@hookblast/physics';
import { deflect, hit } from '../combat';
import { pushBall } from '../events';
import { canHurt, mates } from '../rules';
import { alive, type Body, type State } from '../state';
import { terrainOf } from '../terrain';
import { BODY_RADIUS, HAMMER, SWAT } from '../tuning';
import type { Weapon } from '.';

function ballInReach(round: State, { position, aim }: Body): boolean {
  const { ball } = round;
  if (!ball) return false;
  const offset = sub(ball.position, position);
  const distance = length(offset);
  if (distance > HAMMER.range + ball.radius + 16) return false;
  const spread = HAMMER.halfAngle + Math.atan2(ball.radius, Math.max(1, distance));
  const facing = distance < ball.radius + BODY_RADIUS * 2 || dot(normalizeOrZero(offset), aim) >= Math.cos(spread);
  return facing && !terrainOf(round).bodies.castSegment(position, ball.position);
}

export const hammer: Weapon = {
  reload: () => HAMMER.reload,
  shots: HAMMER.shots,
  fire(round, player) {
    const { bodies } = terrainOf(round);
    for (const rival of alive(round)) {
      if (!canHurt(round, player.seat, rival.seat)) continue;
      const offset = sub(rival.position, player.position);
      const distance = length(offset);
      if (distance > HAMMER.range) continue;
      const spread = HAMMER.halfAngle + Math.atan2(BODY_RADIUS, Math.max(1, distance));
      const facing = distance < BODY_RADIUS * 2.4 || dot(normalizeOrZero(offset), player.aim) >= Math.cos(spread);
      if (!facing || bodies.castSegment(player.position, rival.position)) continue;
      const direction = normalizeOrZero({
        x: player.aim.x * 1.4 + offset.x / (distance || 1),
        y: player.aim.y * 1.4 + offset.y / (distance || 1),
      });
      hit(round, rival, player.seat, 'hammer', direction, 1);
    }
    if (ballInReach(round, player)) pushBall(round, { by: player.seat, weapon: 'hammer', way: player.aim, strength: SWAT.hammer });
    for (const shot of round.shots) {
      const offset = sub(shot.position, player.position);
      if (shot.owner === player.seat || mates(round, shot.owner, player.seat) || length(offset) > HAMMER.range + 20) continue;
      if (dot(normalizeOrZero(offset), player.aim) > Math.cos(HAMMER.halfAngle * 1.25)) deflect(shot, player.seat, player.aim);
    }
    // Snappy forward lunge so melee bonks can close the gap.
    if (player.aim.y < 0.25 && player.velocity.y > 0) player.velocity.y *= 0.45;
    const lunge = scale(player.aim, HAMMER.lunge);
    if (player.grounded) {
      lunge.x *= 1.45;
      lunge.y -= 140;
    }
    applyImpulse(player, lunge);
  },
};
