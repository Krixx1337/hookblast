import { grenadeFrom } from '../shots';
import { SPEAR } from '../tuning';
import type { Weapon } from '.';

export const spear: Weapon = {
  reload: ({ spear: { reload } }) => reload,
  shots: SPEAR.shots,
  fire: (round, { seat, position, aim }) => { round.shots.push({ ...grenadeFrom(round, seat, position, aim, undefined, 'spear'), id: round.nextId++ }); },
};
