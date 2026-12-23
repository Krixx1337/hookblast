import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics } from 'pixi.js';
import { isSafe, traceBeam } from '../sim/beam';
import { catchesOf } from '../sim/queries';
import type { Round, RoundEvent, Seat } from '../sim/types';
import { BODY } from './frame';
import { INK, mix, WHITE, type SeatLook } from './style';

type Shown = Extract<RoundEvent, { type: 'beam' }> & { at: number };

const FADE = 12;
/** The drawn figure sits this much above the middle of the body. */
const LIFT = 6;

/** zCatch: beams, sights, the bubbles with who holds whom, and the glow of whoever was just freed. */
export class Lasers {
  /** Strings go behind the players, everything else in front. */
  readonly strings = new Graphics();
  readonly view = new Container();
  private readonly sights = this.view.addChild(new Graphics());
  private readonly bubbles = this.view.addChild(new Graphics());
  private readonly beams = this.view.addChild(new Graphics());
  private shown: Shown[] = [];

  constructor(private readonly looks: readonly SeatLook[]) {}

  observe(round: Round): void {
    this.shown = this.shown.filter(({ at }) => round.tick - at < FADE);
    for (const event of round.events) if (event.type === 'beam') this.shown.push({ ...event, at: round.tick });
  }

  /** `at` is where a player is drawn. */
  draw(round: Round, at: (seat: Seat) => Vec2, alpha: number, time: number): void {
    if (round.setup.event !== 'catch') return;
    const { strings, sights, bubbles, beams, looks } = this;
    for (const g of [strings, sights, bubbles, beams]) g.clear();
    for (const { seat, points, at: tick } of this.shown) {
      const left = Math.max(0, 1 - (round.tick - tick + alpha) / FADE);
      const line = (color: number, width: number, opacity: number) => trace(beams, points).stroke({ color, width: width * (0.35 + 0.65 * left), alpha: opacity * left, cap: 'round', join: 'round' });
      line(looks[seat].color, 26, 0.3);
      line(INK, 14, 0.8);
      line(looks[seat].color, 9, 1);
      line(WHITE, 3.5, 1);
      const bounce = points.length > 2 ? points[1] : undefined;
      if (bounce) beams.circle(bounce.x, bounce.y, 10 + 22 * (1 - left)).stroke({ color: WHITE, width: 5 * left, alpha: left });
    }
    for (const player of round.players) {
      const { seat, caught, cooldown, aim } = player;
      const { color } = looks[seat];
      const { x, y } = at(seat);
      if (caught) {
        const wave = Math.sin(time * 5 + seat) * 1.6;
        const size = 25 * BODY;
        bubbles.ellipse(x, y - LIFT, size + wave, size - wave).fill({ color, alpha: 0.3 }).stroke({ color: INK, width: 6 })
          .ellipse(x, y - LIFT, size + wave, size - wave).stroke({ color: mix(color, WHITE, 0.25), width: 3.5 })
          .ellipse(x - size * 0.4, y - LIFT - size * 0.5, 5, 3.4).fill({ color: WHITE, alpha: 0.9 });
        continue;
      }
      const chain = catchesOf(round, seat).map(at);
      if (chain.length) {
        for (const [tint, width] of [[INK, 8], [color, 4.5]]) trace(strings, [{ x, y }, ...chain]).stroke({ color: tint, width, cap: 'round', join: 'round' });
      }
      if (isSafe(round, seat)) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 16);
        bubbles.circle(x, y - LIFT, 36 * BODY).fill({ color: WHITE, alpha: 0.16 + 0.14 * pulse }).stroke({ color: mix(color, WHITE, 0.5), width: 5, alpha: 0.6 + 0.4 * pulse });
      }
      if (round.over || cooldown || round.tick < round.startsAt) continue;
      // Your sight is bright while it rests on somebody. That is their cue to move.
      const { points, hit } = traceBeam(round, seat, aim);
      points[0] = { x, y };
      if (hit !== undefined) trace(sights, points).stroke({ color: INK, width: 5, alpha: 0.35, cap: 'round' });
      trace(sights, points).stroke({ color, width: hit === undefined ? 2 : 3.5, alpha: hit === undefined ? 0.28 : 0.9, cap: 'round' });
    }
  }
}

function trace(g: Graphics, [first, ...rest]: readonly Vec2[]): Graphics {
  g.moveTo(first.x, first.y);
  for (const { x, y } of rest) g.lineTo(x, y);
  return g;
}
