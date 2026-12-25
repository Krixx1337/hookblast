import type { Vec2 } from '@hookblast/physics';
import type { Round, Seat } from '../../sim/types';
import { clamp } from './shots';

/** Shares of the time somebody is gone: until when the view stays where it happened, gets to whoever did it, stays there, and gets to where they come back. */
const STAY = 0.2;
const THERE = 0.6;
const LEAVE = 0.65;
/** Whoever did it only has to be this near the middle, so that the view moves no more than it must. */
const NEAR = { x: 420, y: 220 };

const smooth = (from: number, to: number, at: number): number => {
  const share = clamp((at - from) / (to - from), 0, 1);
  return share * share * (3 - 2 * share);
};

/** Where to look while somebody is gone for a moment: at whoever got them, and then at where they come back. */
export class AwayView {
  private since?: number;
  /** Where whoever did it was last seen. Once they are hit too, there is nothing to follow. */
  private last?: Vec2;
  private lost = false;

  /** `at` is where a player is drawn. Undefined for whoever is not away. */
  aim({ players, tick }: Pick<Round, 'players' | 'tick'>, seat: Seat, at: (seat: Seat) => Readonly<Vec2>, alpha: number): Vec2 | undefined {
    const { out } = players[seat];
    if (out?.back === undefined || !out.spot) {
      this.since = undefined;
      return undefined;
    }
    if (this.since !== out.tick) Object.assign(this, { since: out.tick, last: undefined, lost: false });
    const from = at(seat);
    const { by, spot } = out;
    if (by !== undefined && !this.lost) {
      this.lost = !!players[by].out && !!this.last;
      if (!this.lost) this.last = { ...at(by) };
    }
    const now = (tick - out.tick + alpha) / (out.back - out.tick);
    const { last } = this;
    if (!last) return between(from, spot, smooth(STAY, 1, now));
    const seen = { x: clamp(from.x, last.x - NEAR.x, last.x + NEAR.x), y: clamp(from.y, last.y - NEAR.y, last.y + NEAR.y) };
    return between(between(from, seen, smooth(STAY, THERE, now)), spot, smooth(LEAVE, 1, now));
  }
}

const between = (a: Readonly<Vec2>, b: Readonly<Vec2>, share: number): Vec2 => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
