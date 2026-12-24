import { grenadeFrom } from '../shots';
import type { Weapon } from '.';

export const grenade: Weapon = {
  reload: ({ grenade: { reload } }) => reload,
  shots: Infinity,
  fire: (round, { seat, position, aim, mod }) => { round.shots.push({ ...grenadeFrom(round, seat, position, aim, mod), id: round.nextId++ }); },
};
