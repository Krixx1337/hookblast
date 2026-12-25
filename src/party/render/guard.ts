import { Container, Graphics } from 'pixi.js';
import { isSafe } from '../sim/beam';
import { SAFE_TICKS } from '../sim/tuning';
import type { Round, Seat } from '../sim/types';
import { INK, WHITE } from './style';

const RADIUS = 56;
const MIDDLE = -14;
/** Blinks a second, and how faint in between. Quicker for the last bit. */
const BLINK = { rate: 4, last: 8, faint: 0.4 };

/** Nothing can hit them: they blink, and a white ring runs out. */
export class Guard {
  readonly view = new Graphics();
  /** Around whoever got a person who is away for a moment. */
  readonly culprit = new Container();
  /** How solid to draw whoever is inside. */
  alpha = 1;

  constructor() {
    this.culprit.position.set(0, MIDDLE);
    this.culprit.addChild(new Graphics().circle(0, 0, RADIUS + 12).stroke({ color: WHITE, width: 7 }));
    this.culprit.visible = false;
  }

  update(round: Round, seat: Seat, color: number, time: number): void {
    // Whoever they just got is looking for them.
    this.culprit.visible = !round.over && round.players.some(({ out, driver }) => out?.back !== undefined && out.by === seat && driver.kind === 'human');
    if (this.culprit.visible) {
      this.culprit.tint = color;
      this.culprit.scale.set(1 + 0.07 * Math.sin(time * 12));
    }
    const safe = isSafe(round, seat) && !round.over;
    this.alpha = 1;
    this.view.visible = safe;
    if (!safe) return;
    const ticks = round.players[seat].safeUntil! - round.tick;
    const left = Math.min(1, ticks / SAFE_TICKS);
    // By the ticks that are left, so that it always ends on solid.
    const wave = 0.5 + 0.5 * Math.cos(ticks / 60 * Math.PI * 2 * (left < 0.35 ? BLINK.last : BLINK.rate));
    this.alpha = BLINK.faint + (1 - BLINK.faint) * wave;
    const [from, to] = [-Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left];
    this.view.clear();
    for (const [color, width] of [[INK, 9], [WHITE, 5]]) {
      this.view.moveTo(RADIUS * Math.cos(from), MIDDLE + RADIUS * Math.sin(from)).arc(0, MIDDLE, RADIUS, from, to).stroke({ color, width, cap: 'round' });
    }
  }
}
