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

/** Where falling in costs nothing but time: a splash, maybe a moment on a duck, and back to the start, or to another one that still has floor. */
export function bringBack(round: State): void {
  const { away = 0, teams } = round.rules;
  const fallen = alive(round).filter(player => isOut(round, player));
  const spots = new Map(fallen.map(({ seat, position }) => [seat, { ...position }]));
  goOut(round, fallen);
  for (const { out } of fallen) out!.back = round.tick + away;
  for (const player of round.players) {
    if (player.out?.back === undefined || round.tick < player.out.back) continue;
    const { seat } = player;
    const from = spots.get(seat) ?? player.position;
    const closest = [...round.returns].sort((a, b) => distance(a, from) - distance(b, from));
    const [own, ...others] = [...closest, round.spawns[seat], ...round.spawns.filter((_, i) => i !== seat && (!teams || i >> 1 === seat >> 1))];
    putBack(round, player, [own, ...others].find(spot => floorBelow(round, spot)) ?? own);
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
