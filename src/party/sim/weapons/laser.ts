import { normalizeOrZero, sub } from '@hookblast/physics';
import { traceBeam } from '../beam';
import { hit } from '../combat';
import { emit } from '../state';
import { LASER } from '../tuning';
import type { Weapon } from '.';

/** Where lasers catch, the event decides what a hit means, so shots in the same tick are fair. */
export const laser: Weapon = {
  reload: () => LASER.reload,
  shots: LASER.shots,
  fire(round, player) {
    player.safeUntil = undefined;
    const beam = traceBeam(round, player.seat, player.aim);
    emit(round, { type: 'beam', seat: player.seat, ...beam });
    if (beam.hit === undefined || round.rules.catching) return;
    const [from, to] = beam.points.slice(-2);
    hit(round, round.players[beam.hit], player.seat, 'laser', normalizeOrZero(sub(to, from)), 1);
  },
};
