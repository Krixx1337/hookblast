import { scale } from '@hookblast/physics';
import { addShot } from '../state';
import { BOOMERANG } from '../tuning';
import type { Weapon } from '.';

export const boomerang: Weapon = {
  reload: BOOMERANG.reload,
  shots: BOOMERANG.shots,
  fire: (round, { seat, position, aim }) => addShot(round, 'boomerang', seat, position, scale(aim, BOOMERANG.speed)),
};
