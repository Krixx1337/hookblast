import type { Vec2 } from '@hookblast/physics';
import { Graphics } from 'pixi.js';
import { effectOf } from '../sim/mods';
import type { Round, Seat } from '../sim/types';
import { INK, mix, WHITE, type SeatLook } from './style';
import { MOD_COLORS } from './weapons';

const RADIUS = 38;
/** The drawn figure sits this much above the middle of the body. */
const LIFT = 7;
/** A quick tap is a slash. Below this nobody could tell yet. */
const TAP = 0.12;

const ONE = [0];
const FAN = [-0.42, 0, 0.42];

/** A ring that fills up around whoever winds up a throw, with an arrow where it will go. Everyone may read it. */
export class Windup {
  readonly view = new Graphics();

  constructor(private readonly looks: readonly SeatLook[]) {}

  draw(round: Round, at: (seat: Seat) => Vec2, time: number): void {
    const g = this.view.clear();
    for (const { seat, charge = 0, aim, out, mod } of round.players) {
      if (charge < TAP || out) continue;
      const { color } = this.looks[seat];
      const effect = effectOf(mod);
      const accent = mod ? MOD_COLORS[mod] : color;
      const full = charge >= 1;
      const flash = full && Math.sin(time * 34) > 0;
      const { x, y } = at(seat);
      const middle = y - LIFT;
      const r = RADIUS + (full ? 2 + Math.sin(time * 34) * 2 : 0);
      g.circle(x, middle, r).fill({ color, alpha: 0.1 + 0.22 * charge }).circle(x, middle, r).stroke({ color: INK, width: 11, alpha: 0.55 });
      const from = -Math.PI / 2;
      g.beginPath().arc(x, middle, r, from, from + Math.PI * 2 * Math.min(1, charge)).stroke({ color: flash ? WHITE : accent, width: 7 });
      const long = (12 + 16 * charge) * (effect === 'giant' ? 1.7 : 1);
      const wide = effect === 'giant' ? 20 : 11;
      // One arrow for every boomerang that will leave.
      for (const turn of effect === 'triple' ? FAN : ONE) {
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const way = { x: aim.x * cos - aim.y * sin, y: aim.x * sin + aim.y * cos };
        const tip = (along: number, aside: number) => [x + way.x * along - way.y * aside, middle + way.y * along + way.x * aside];
        g.poly([...tip(r + 6, -wide), ...tip(r + 6 + long, 0), ...tip(r + 6, wide)])
          .fill(flash ? WHITE : mix(accent, WHITE, 0.25)).stroke({ color: INK, width: 3.5, join: 'round' });
      }
      if (effect === 'bomb') g.circle(x + aim.x * (r + 12), middle + aim.y * (r + 12), 8).fill(0x23263a).stroke({ color: flash ? WHITE : accent, width: 3.5 });
    }
  }
}
