import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { VOLLEY } from '../sim/tuning';
import type { Player } from '../sim/types';
import { BODY } from './frame';
import { INK, mix, WHITE, type SeatLook } from './style';
import { teardown } from './teardown';

const REACH = 24;
const HOT = 0xff3b1f;
const edge = { color: INK, width: 2.6, join: 'round' } as const;

function openHand(color: number): GraphicsContext {
  const g = new GraphicsContext();
  const fingers = [[9, -8], [14, 0], [9, 8]] as const;
  for (const [x, y] of fingers) g.moveTo(0, 0).lineTo(x, y).stroke({ color: INK, width: 11, cap: 'round' });
  g.circle(0, 0, 9).fill(INK);
  for (const [x, y] of fingers) g.moveTo(0, 0).lineTo(x, y).stroke({ color, width: 6, cap: 'round' });
  return g.circle(0, 0, 6.5).fill(color).circle(-1, -2, 2).fill({ color: WHITE, alpha: 0.8 });
}

const fist = (color: number) => new GraphicsContext().roundRect(-9, -9, 18, 18, 7).fill(color).stroke(edge)
  .moveTo(1, -3).lineTo(8, -3).moveTo(1, 3).lineTo(8, 3).stroke({ color: INK, width: 2, cap: 'round' })
  .circle(-3, -4, 2).fill({ color: WHITE, alpha: 0.8 });

/** The hook is a stretchy sticky hand, in its owner's colour all the way along. */
export class Rope {
  readonly line = new Graphics();
  readonly hand = new Container();
  private readonly contexts;
  private readonly palm;
  private readonly grip;
  private readonly wrap;

  constructor(private readonly look: SeatLook) {
    this.contexts = [openHand(look.color), fist(look.color)];
    this.palm = new Graphics(this.contexts[0]);
    this.grip = new Graphics(this.contexts[1]);
    this.wrap = new Graphics().circle(0, 0, 34).stroke({ color: INK, width: 11 }).circle(0, 0, 34).stroke({ color: look.color, width: 6.5 });
    this.palm.scale.set(1.1);
    this.grip.scale.set(1.05);
    this.hand.addChild(this.wrap, this.palm, this.grip);
  }

  /** `burnt` is how much of a rope that burns through is gone. */
  update(player: Player, body: Vec2, to: Vec2, time: number, burnt?: number): void {
    const { phase } = player.hook;
    const shown = phase !== 'idle' && !player.out;
    this.line.visible = this.hand.visible = shown;
    if (!shown) return;
    const holding = player.holding !== undefined;
    const taut = phase === 'attached';
    const away = Math.hypot(to.x - body.x, to.y - body.y) || 1;
    // It leaves from the end of an outstretched arm.
    const arm = Math.min(REACH, away / 2) / away;
    const from = { x: body.x + (to.x - body.x) * arm, y: body.y + (to.y - body.y) * arm };
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [-dy / length, dx / length];
    const g = this.line.clear();
    // Faster and faster flashes, as with a bomb.
    const glow = burnt === undefined ? 0 : burnt * (0.75 + 0.25 * Math.sin(time * (12 + burnt * 40)));
    const color = mix(this.look.color, HOT, glow);
    const strands = [[INK, 10 - glow * 3], [color, 6 - glow * 2.5], [mix(color, WHITE, 0.6), 1.8]] as const;
    const parts = taut ? 1 : Math.max(2, Math.ceil(length / 26));
    for (const [color, width] of strands) {
      g.moveTo(from.x, from.y);
      for (let i = 1; i <= parts; i++) {
        const t = i / parts;
        const wave = taut ? 0 : Math.sin(t * Math.PI) * Math.sin(t * length / 24 - time * 34) * (phase === 'retracting' ? 13 : 7);
        g.lineTo(from.x + dx * t + nx * wave, from.y + dy * t + ny * wave);
      }
      g.stroke({ color, width, cap: 'round', join: 'round' });
    }
    if (burnt !== undefined) {
      // What is left of the rope, around the ball.
      const top = -Math.PI / 2;
      const end = top + Math.PI * 2 * (1 - burnt);
      const radius = VOLLEY.radius + 14;
      const start = [to.x, to.y - radius] as const;
      g.moveTo(...start).arc(to.x, to.y, radius, top, end).stroke({ color: INK, width: 11, cap: 'round' })
        .moveTo(...start).arc(to.x, to.y, radius, top, end).stroke({ color: mix(WHITE, HOT, burnt), width: 6, cap: 'round' });
    }
    this.hand.position.set(to.x, to.y);
    this.palm.visible = !taut;
    this.grip.visible = taut && !holding;
    this.wrap.visible = holding;
    this.palm.rotation = this.grip.rotation = Math.atan2(dy, dx);
    if (holding) this.wrap.scale.set(BODY * (1 + Math.sin(time * 40) * 0.05), BODY * (1 - Math.sin(time * 40) * 0.05));
  }

  destroy(): void {
    this.line.destroy();
    teardown(this.hand);
    for (const context of this.contexts) context.destroy();
  }
}
