import { orbOf } from '../queries';
import { grenadeFrom } from '../shots';
import { swapWithOrb } from '../swap';
import { SWAP } from '../tuning';
import { arm, type Weapon } from '.';

/** One orb at a time: whoever it hits trades places with its owner. Another press takes the owner to it, with a bang. */
export const swap: Weapon = {
  reload: ({ swap: { reload } }) => reload,
  shots: SWAP.shots,
  // The last one can still be used while it is out.
  returnsAmmo: true,
  hold(round, player, pressed) {
    const orb = orbOf(round, player.seat);
    if (orb) {
      if (!pressed) return false;
      player.trigger = 'spent';
      swapWithOrb(round, player, orb);
      return false;
    }
    if (player.ammo <= 0) {
      arm(round, player);
      return false;
    }
    return player.trigger === 'down' && !player.cooldown;
  },
  fire: (round, { seat, position, aim }) => { round.shots.push({ ...grenadeFrom(round, seat, position, aim, undefined, 'swap'), id: round.nextId++ }); },
};
