import { scale } from '@hookblast/physics';
import { addShot } from '../state';
import { GRENADE } from '../tuning';
import type { Weapon } from '.';

export const grenade: Weapon = {
  reload: GRENADE.reload,
  shots: Infinity,
  // From the centre of the body, so a shot at your feet always hits the floor.
  fire: (round, { seat, position, aim }) => addShot(round, 'grenade', seat, position, scale(aim, GRENADE.speed)),
};
