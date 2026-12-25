import { detonate, flyingBombs, mine, recall, slash, throwDisc } from '../boomerangs';
import { BOOMERANG, SLASH } from '../tuning';
import type { Kit } from '../types';
import type { Weapon } from '.';

export const oneThrowMod = ({ weapon, mod }: Kit): boolean => weapon === 'boomerang' && (mod === 'big' || mod === 'bomb' || mod === 'triple');

/** Tap to slash, hold to wind up and let go to throw. With an empty hand, a press calls back all that are out. */
export const boomerang: Weapon = {
  reload: (_, mod) => mod === 'quick' ? Math.round(BOOMERANG.reload * 0.65) : BOOMERANG.reload,
  shots: BOOMERANG.shots,
  returnsAmmo: true,
  hold(round, player, pressed) {
    if (pressed) player.woundAt = round.tick;
    if (pressed && flyingBombs(round, player.seat).length) {
      flyingBombs(round, player.seat).forEach(detonate);
      player.trigger = 'spent';
      return false;
    }
    if (!player.hand) {
      player.charge = undefined;
      // A press that called one is used up: held on, it makes it circle instead of winding up the next throw.
      if (pressed && mine(round, player.seat).filter(disc => recall(round, disc)).length) player.trigger = 'spent';
      return false;
    }
    if (player.trigger === 'up') {
      if (player.charge === undefined) return false;
      // By the clock and not by the charge: a hit takes that away, but doesn't turn a throw into a slash.
      if (round.tick - player.woundAt! > SLASH.tap) return true;
      slash(round, player);
    } else if (player.trigger === 'down' && !player.cooldown) {
      if (player.charge === undefined) player.woundAt = round.tick;
      const windUp = player.mod === 'quick' ? Math.round(BOOMERANG.windUp * 0.65) : BOOMERANG.windUp;
      player.charge = player.charge === undefined ? 0 : Math.min(1, player.charge + 1 / windUp);
    }
    return false;
  },
  fire(round, player) {
    throwDisc(round, player);
    // The three special crate discs change one throw. A starting kit stays equipped.
    if (oneThrowMod(player)) {
      const own = player.own.weapon === 'boomerang';
      player.mod = own ? player.own.mod : undefined;
      if (own) player.kitUntil = undefined;
    }
    player.charge = undefined;
  },
};
