import { grenadeFrom } from '../shots';
import { GRENADE } from '../tuning';
import type { Weapon } from '.';

export const grenade: Weapon = {
  reload: GRENADE.reload,
  shots: Infinity,
  fire: (round, { seat, position, aim }) => { round.shots.push({ ...grenadeFrom(seat, position, aim), id: round.nextId++ }); },
};
