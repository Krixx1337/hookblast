import { clamp, vec } from '@hookblast/physics';
import { creditFor } from './combat';
import { detach } from './hooks';
import { alive, emit, type Body, type State } from './state';
import { OFFSTAGE } from './tuning';
import type { RoundEvent } from './types';
import { equip } from './weapons';

type How = Extract<RoundEvent, { type: 'splash' }>['how'];

/** Without water, whoever is out waits this far below the map. */
const BELOW = 220;

/** Out of the round, all at once. `how` is for those nobody gets the credit for. With `blown` nobody gets any. */
export function goOut(round: State, victims: readonly Body[], how: (player: Body) => How = () => 'slip', blown = false): void {
  const place = alive(round).length - victims.length + 1;
  // Credit everyone first: two going down together may be holding each other.
  const credits = victims.map(player => (blown ? undefined : creditFor(round, player)));
  victims.forEach((player, i) => {
    const credit = credits[i];
    const x = clamp(player.position.x, -OFFSTAGE, round.size.width + OFFSTAGE);
    emit(round, {
      type: 'splash', seat: player.seat, by: credit?.by, how: credit?.how ?? how(player), ...(credit?.trick && { trick: credit.trick }),
      position: { x, y: Math.min(player.position.y, round.water ?? round.size.height) },
    });
    detach(round, player);
    Object.assign(player, { out: { tick: round.tick, place }, position: { x, y: round.water ?? round.size.height + BELOW }, velocity: vec(), grounded: false, tumble: 0, wobble: 0, influences: [] });
    equip(player, 'grenade');
    // A moment to surface before the first balloon.
    player.cooldown = player.reload = 45;
  });
}
