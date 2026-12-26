import { catchesOf } from '../sim/queries';
import type { Round, Seat } from '../sim/types';
import type { SeatLook } from '../render/style';
import { portrait } from './portrait';

/** zCatch: a badge shows the faces its owner holds. Runs every frame. */
export function showCatches(badge: HTMLElement, round: Round, seat: Seat, look: (seat: Seat) => SeatLook): void {
  const held = catchesOf(round, seat);
  const state = `${held}`;
  if (badge.dataset.catches === state) return;
  badge.dataset.catches = state;
  badge.querySelector('.toy')!.innerHTML = held.length ? `${held.map(other => portrait(look(other), 'sulk')).join('')}<b>${held.length}/${round.players.length - 1}</b>` : '';
}
