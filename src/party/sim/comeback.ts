import { distance, type Vec2 } from '@hookblast/physics';
import { discOf } from './boomerangs';
import { detach } from './hooks';
import { goOut } from './out';
import { floorBelow } from './queries';
import { alive, createBody, type Body, type State } from './state';
import { BODY_RADIUS, SAFE_TICKS } from './tuning';
import { arm } from './weapons';

/** Water knocks out, and so do heavy things from above, and any solid hit where one is enough. Off the sides you can still hook, jump or blast your way back. */
export const isOut = (round: State, { position: { y }, taken, crushedBy }: Body): boolean => taken !== undefined || crushedBy !== undefined || y + BODY_RADIUS > (round.water ?? Infinity);

/** Where somebody starts again: the nearest place for it, or their own start, or another one that still has floor. */
function spotFor(round: State, { seat, position }: Body): Vec2 {
  const closest = [...round.returns].sort((a, b) => distance(a, position) - distance(b, position));
  const [own, ...others] = [...closest, round.spawns[seat], ...round.spawns.filter((_, i) => i !== seat && (!round.rules.teams || i >> 1 === seat >> 1))];
  return [own, ...others].find(spot => floorBelow(round, spot)) ?? own;
}

/** Where falling in costs nothing but time: a splash, maybe a moment away, and back to the start. */
export function bringBack(round: State): void {
  const { away = 0 } = round.rules;
  const fallen = alive(round).filter(player => isOut(round, player));
  const places = fallen.map(({ position }) => ({ ...position }));
  goOut(round, fallen);
  fallen.forEach((player, i) => {
    // They stay where it happened, for whoever looks on.
    player.position = places[i];
    const by = round.events.flatMap(event => (event.type === 'splash' && event.seat === player.seat && event.by !== undefined ? [event.by] : [])).at(-1);
    Object.assign(player.out!, { back: round.tick + away, spot: spotFor(round, player), ...(by !== undefined && by !== player.seat && { by }) });
  });
  for (const player of round.players) {
    const { back, spot } = player.out ?? {};
    if (back === undefined || !spot || round.tick < back) continue;
    // Its floor may have broken by now.
    putBack(round, player, floorBelow(round, spot) ? spot : spotFor(round, player));
  }
}

/** Fresh, with what they had. For a moment nothing hooks or freezes them, and where hits do more than throw, none do anything. */
export function putBack(round: State, player: Body, spot: Vec2): void {
  const { seat, driver, own } = player;
  detach(round, player);
  const back = createBody(round, seat, driver, spot);
  back.own = own;
  arm(round, back);
  // What they threw before is still out there.
  if (back.hand && discOf(round, seat)) back.hand = 0;
  round.players[seat] = Object.assign(back, { immuneUntil: round.tick + SAFE_TICKS, ...(round.rules.strike !== 'throw' && { safeUntil: round.tick + SAFE_TICKS }), trigger: 'spent' });
}
