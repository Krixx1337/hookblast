import { traceBeam } from '../beam';
import { emit } from '../state';
import { LASER } from '../tuning';
import type { Weapon } from '.';

/** zCatch only. It just draws the line; the event decides what a hit means, so shots in the same tick are fair. */
export const laser: Weapon = {
  reload: LASER.reload,
  shots: Infinity,
  fire(round, player) {
    player.safeUntil = undefined;
    emit(round, { type: 'beam', seat: player.seat, ...traceBeam(round, player.seat, player.aim) });
  },
};
