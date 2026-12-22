import { scale } from '@hookblast/physics';
import { addShot } from '../state';
import { BLADE } from '../tuning';
import type { Weapon } from '.';

export const blade: Weapon = {
  reload: BLADE.reload,
  shots: BLADE.shots,
  fire: (round, { seat, position, aim }) => addShot(round, 'blade', seat, position, scale(aim, BLADE.speed)),
};
