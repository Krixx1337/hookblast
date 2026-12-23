import type { Vec2 } from '@hookblast/physics';
import { Graphics } from 'pixi.js';
import type { Round, Seat } from '../sim/types';
import { INK, mix, WHITE, type SeatLook } from './style';

const RADIUS = 38;
/** The drawn figure sits this much above the middle of the body. */
const LIFT = 7;

/** A ring that fills up around whoever winds up a throw, with an arrow where it will go. Everyone may read it. */
export class Windup {
  readonly view = new Graphics();

  constructor(private readonly looks: readonly SeatLook[]) {}

  draw(round: Round, at: (seat: Seat) => Vec2, time: number): void {
    const g = this.view.clear();
    for (const { seat, charge = 0, aim, out } of round.players) {
      if (!charge || out) continue;
      const { color } = this.looks[seat];
      const full = charge >= 1;
      const flash = full && Math.sin(time * 34) > 0;
      const { x, y } = at(seat);
      const middle = y - LIFT;
      const r = RADIUS + (full ? 2 + Math.sin(time * 34) * 2 : 0);
      g.circle(x, middle, r).fill({ color, alpha: 0.1 + 0.22 * charge }).circle(x, middle, r).stroke({ color: INK, width: 11, alpha: 0.55 });
      const from = -Math.PI / 2;
      g.beginPath().arc(x, middle, r, from, from + Math.PI * 2 * Math.min(1, charge)).stroke({ color: flash ? WHITE : color, width: 7 });
      const tip = (along: number, aside: number) => [x + aim.x * along - aim.y * aside, middle + aim.y * along + aim.x * aside];
      const long = 12 + 16 * charge;
      g.poly([...tip(r + 6, -11), ...tip(r + 6 + long, 0), ...tip(r + 6, 11)])
        .fill(flash ? WHITE : mix(color, WHITE, 0.25)).stroke({ color: INK, width: 3.5, join: 'round' });
    }
  }
}
