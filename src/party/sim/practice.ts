import { forsake } from './boomerangs';
import { EVENTS } from './events';
import { detach } from './hooks';
import { sameKit } from './rules';
import { createBody, type State } from './state';
import type { Kit, Round, Seat } from './types';
import { arm } from './weapons';

/** Where `rules.practice` is on, people choose what they hold and start over whenever they like. Call these between two steps. */

/** Trade somebody's kit for another one, ready to use. */
export function pickKit(publicRound: Round, seat: Seat, kit: Kit): void {
  const round = publicRound as State;
  const player = round.players[seat];
  if (sameKit(player.own, kit) && sameKit(player, kit)) return;
  forsake(round, seat);
  player.own = { ...kit };
  arm(round, player);
  Object.assign(player, {
    cooldown: 0, reload: 0, charge: undefined, swing: undefined, slashAt: undefined, hand: kit.weapon === 'boomerang' ? 1 : undefined,
    ...(player.trigger === 'down' && { trigger: 'spent' }),
  });
}

/** Everybody back to their places in the next step, fresh and with the kit they picked. */
export function startAgain(round: Round): void {
  (round as State).again = true;
}

export function stepPractice(round: State): void {
  if (!round.again) return;
  round.again = undefined;
  round.shots = [];
  for (const player of round.players) detach(round, player);
  round.players = round.players.map(({ seat, driver, own }) => {
    const player = createBody(round, seat, driver, round.spawns[seat]);
    player.own = own;
    arm(round, player);
    return Object.assign(player, { trigger: 'spent' as const });
  });
  // At once, without an outline first.
  for (const entry of round.regrow) entry.at = round.tick;
  EVENTS[round.setup.event].again?.(round);
}
