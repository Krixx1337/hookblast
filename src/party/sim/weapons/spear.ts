import { normalizeOrZero, scale } from '@hookblast/physics';
import { physicsAt } from '../physics';
import { grenadeFrom } from '../shots';
import { SPEAR } from '../tuning';
import type { Weapon } from '.';

/** Hold to wind up, let go to throw. A hit starts the wind-up over. */
export const spear: Weapon = {
  reload: ({ spear: { reload } }) => reload,
  shots: SPEAR.shots,
  hold(round, player) {
    if (player.trigger === 'up') return player.charge !== undefined;
    if (player.trigger === 'down' && !player.cooldown) {
      player.charge = player.charge === undefined ? 0 : Math.min(1, player.charge + 1 / physicsAt(round, player.position).spear.windUp);
    }
    return false;
  },
  fire(round, player) {
    const { seat, position, aim, charge = 0 } = player;
    const { speed, fast } = physicsAt(round, position).spear;
    // A click takes a few ticks too, so speed comes slowly at first, and a tap stays a tap.
    const pace = speed + (fast - speed) * charge ** 2;
    round.shots.push({
      ...grenadeFrom(round, seat, position, aim, undefined, 'spear'), id: round.nextId++, charge, velocity: scale(normalizeOrZero(aim), pace),
    });
    player.charge = undefined;
  },
};
