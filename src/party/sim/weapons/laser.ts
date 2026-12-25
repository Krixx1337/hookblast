import { normalizeOrZero, scale, sub } from '@hookblast/physics';
import { crossing, traceBeam } from '../beam';
import { hit } from '../combat';
import { pushBall } from '../events';
import { effectOf } from '../mods';
import { emit } from '../state';
import { POWERS, SWAT } from '../tuning';
import { turned, type Weapon } from '.';

export const laser: Weapon = {
  reload: ({ laser: { reload } }) => reload,
  shots: 2,
  fire(round, player) {
    const sides = effectOf(player.mod) === 'triple' ? [0, -1, 1] : [0];
    const hitSeats = new Set<number>();
    let ballHit = false;
    for (const side of sides) {
      const beam = traceBeam(round, player.seat, turned(player.aim, side * POWERS.fan));
      emit(round, { type: 'beam', seat: player.seat, ...beam });
      if (!ballHit) {
        const way = round.ball && crossing(beam, round.ball.position, round.ball.radius);
        if (way) {
          ballHit = true;
          pushBall(round, { by: player.seat, weapon: 'laser', way: effectOf(player.mod) === 'pull' ? scale(way, -1) : way, strength: SWAT.laser });
        }
      }
      if (beam.hit !== undefined && !hitSeats.has(beam.hit)) {
        hitSeats.add(beam.hit);
        const [from, to] = beam.points.slice(-2);
        hit(round, round.players[beam.hit], player.seat, 'laser', normalizeOrZero(sub(to, from)), 1, { mod: player.mod });
      }
    }
  },
};
