import { orbOf } from '../queries';
import { grenadeFrom } from '../shots';
import { YANK } from '../tuning';
import { yank as goOff } from '../yank';
import { arm, type Weapon } from '.';

/** One orb at a time. It goes off by itself, or right away with another press. */
export const yank: Weapon = {
  reload: ({ yank: { reload } }) => reload,
  shots: YANK.shots,
  // The last one can still be set off while it is out.
  returnsAmmo: true,
  hold(round, player, pressed) {
    const orb = orbOf(round, player.seat);
    if (orb) {
      if (!pressed) return false;
      player.trigger = 'spent';
      round.shots = round.shots.filter(shot => shot !== orb);
      goOff(round, orb);
      return false;
    }
    if (player.ammo <= 0) {
      arm(round, player);
      return false;
    }
    return player.trigger === 'down' && !player.cooldown;
  },
  fire: (round, { seat, position, aim }) => { round.shots.push({ ...grenadeFrom(round, seat, position, aim, undefined, 'yank'), id: round.nextId++ }); },
};
