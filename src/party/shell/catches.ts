import { catchesOf } from '../sim/queries';
import type { Round, Seat } from '../sim/types';
import type { SeatLook } from '../render/style';
import { portrait } from './portrait';

/** zCatch: a badge shows the faces its owner holds, and greys out while its owner is held. Runs every frame. */
export function showCatches(badge: HTMLElement, round: Round, seat: Seat, look: (seat: Seat) => SeatLook): void {
  const { caught } = round.players[seat];
  const held = catchesOf(round, seat);
  const state = `${caught?.by ?? ''}/${held}`;
  if (badge.dataset.catches === state) return;
  badge.dataset.catches = state;
  badge.classList.toggle('out', !!caught);
  badge.querySelector('.face')!.innerHTML = portrait(look(seat), caught && 'sulk');
  badge.querySelector('.taker')!.innerHTML = caught ? portrait(look(caught.by), 'smug') : '';
  badge.querySelector('.toy')!.innerHTML = held.length ? `${held.map(other => portrait(look(other), 'sulk')).join('')}<b>${held.length}/${round.players.length - 1}</b>` : '';
}
