import { discOf, recall, throwDisc } from '../boomerangs';
import { BOOMERANG } from '../tuning';
import type { Weapon } from '.';

/** Hold to wind up, let go to throw. While it is out, a press calls it back. */
export const boomerang: Weapon = {
  reload: BOOMERANG.reload,
  shots: BOOMERANG.shots,
  hold(round, player, pressed) {
    const disc = discOf(round, player.seat);
    if (disc) {
      player.charge = undefined;
      // A press that called it is used up. One that came while it was on its way already winds up the next throw.
      if (pressed && recall(round, disc)) player.trigger = 'spent';
      return false;
    }
    if (player.trigger === 'up') return player.charge !== undefined;
    if (player.trigger === 'down' && !player.cooldown) {
      player.charge = player.charge === undefined ? 0 : Math.min(1, player.charge + 1 / BOOMERANG.windUp);
    }
    return false;
  },
  fire(round, player) {
    throwDisc(round, player);
    player.charge = undefined;
  },
};
