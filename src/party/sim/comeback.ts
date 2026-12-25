import { distance, type Vec2 } from '@hookblast/physics';
import { discOf } from './boomerangs';
import { creditFor } from './combat';
import { detach } from './hooks';
import { floorBelow } from './queries';
import { alive, createBody, emit, type Body, type State } from './state';
import { BODY_RADIUS } from './tuning';
import { arm } from './weapons';

/** Water knocks out, and so do heavy things from above, and any solid hit where one is enough. Off the sides you can still hook, jump or blast your way back. */
export const isOut = (round: State, { position: { y }, taken, crushedBy }: Body): boolean => taken !== undefined || crushedBy !== undefined || y + BODY_RADIUS > (round.water ?? Infinity);

/** Where falling in costs nothing but time: a splash, and back to the start, or to another one that still has floor. */
export function bringBack(round: State): void {
  for (const { seat, position } of alive(round).filter(player => isOut(round, player))) {
    const player = round.players[seat];
    const credit = creditFor(round, player);
    emit(round, { type: 'splash', seat, by: credit?.by, how: credit?.how ?? 'slip', ...(credit?.trick && { trick: credit.trick }), position: { ...position } });
    const closest = [...round.returns].sort((a, b) => distance(a, position) - distance(b, position));
    const [own, ...others] = [...closest, round.spawns[seat], ...round.spawns.filter((_, i) => i !== seat && (!round.rules.teams || i >> 1 === seat >> 1))];
    putBack(round, player, [own, ...others].find(spot => floorBelow(round, spot)) ?? own);
  }
}

/** Fresh, with what they had, and nothing hits them for a second. */
export function putBack(round: State, player: Body, spot: Vec2): void {
  const { seat, driver, own } = player;
  detach(round, player);
  const back = createBody(round, seat, driver, spot);
  back.own = own;
  arm(round, back);
  // What they threw before is still out there.
  if (back.hand && discOf(round, seat)) back.hand = 0;
  round.players[seat] = Object.assign(back, { immuneUntil: round.tick + 60, ...(round.rules.strike === 'catch' && { safeUntil: round.tick + 60 }), trigger: 'spent' });
}
