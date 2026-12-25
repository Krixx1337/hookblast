import { normalizeOrZero, scale } from '@hookblast/physics';
import { effectOf } from '../mods';
import { paceOf, physicsAt } from '../physics';
import { grenadeFrom } from '../shots';
import { POWERS, SPEAR } from '../tuning';
import { turned, type Weapon } from '.';

/** Hold to wind up, let go to throw. A hit starts the wind-up over. */
export const spear: Weapon = {
  reload: ({ spear: { reload } }) => reload,
  shots: SPEAR.shots,
  hold(round, player) {
    if (player.trigger === 'up') return player.charge !== undefined;
    if (player.trigger === 'down' && !player.cooldown) {
      player.charge = player.charge === undefined ? 0 : Math.min(1, player.charge + 1 / physicsAt(round, player.position, player.mod).spear.windUp);
    }
    return false;
  },
  fire(round, player) {
    const { seat, position, aim, mod, charge = 0 } = player;
    const pace = paceOf(physicsAt(round, position, mod).spear, charge);
    const base = normalizeOrZero(aim);
    for (const side of effectOf(mod) === 'triple' ? [0, -1, 1] : [0]) {
      const dir = turned(base, side * POWERS.fan);
      round.shots.push({
        ...grenadeFrom(round, seat, position, dir, mod, 'spear'), id: round.nextId++, charge, velocity: scale(dir, pace),
      });
    }
    player.charge = undefined;
  },
};
