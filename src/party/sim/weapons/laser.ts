import { normalizeOrZero, sub } from '@hookblast/physics';
import { crossing, traceBeam } from '../beam';
import { hit } from '../combat';
import { pushBall } from '../events';
import { emit } from '../state';
import { SWAT } from '../tuning';
import type { Weapon } from '.';

export const laser: Weapon = {
  reload: ({ laser: { reload } }) => reload,
  shots: 2,
  fire(round, player) {
    const beam = traceBeam(round, player.seat, player.aim);
    emit(round, { type: 'beam', seat: player.seat, ...beam });
    const way = round.ball && crossing(beam, round.ball.position, round.ball.radius);
    if (way) pushBall(round, { by: player.seat, weapon: 'laser', way, strength: SWAT.laser });
    if (beam.hit === undefined) return;
    const [from, to] = beam.points.slice(-2);
    hit(round, round.players[beam.hit], player.seat, 'laser', normalizeOrZero(sub(to, from)), 1, { mod: player.mod });
  },
};
