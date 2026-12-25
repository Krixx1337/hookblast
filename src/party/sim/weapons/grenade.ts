import { effectOf } from '../mods';
import { grenadeFrom } from '../shots';
import { POWERS } from '../tuning';
import { turned, type Weapon } from '.';

export const grenade: Weapon = {
  reload: ({ grenade: { reload } }) => reload,
  shots: Infinity,
  fire(round, { seat, position, aim, mod }) {
    for (const side of effectOf(mod) === 'triple' ? [0, -1, 1] : [0]) {
      round.shots.push({ ...grenadeFrom(round, seat, position, turned(aim, side * POWERS.fan), mod), id: round.nextId++ });
    }
  },
};
