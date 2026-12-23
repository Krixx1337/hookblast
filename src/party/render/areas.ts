import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { PhysicsArea } from '../sim/types';
import { LIGHT } from './floaty';
import { mix, WHITE } from './style';

const shine = mix(LIGHT, WHITE, 0.62);
const shell = new GraphicsContext()
  .circle(0, 0, 100).fill({ color: LIGHT, alpha: 0.18 }).stroke({ color: LIGHT, width: 3, alpha: 0.8 })
  .beginPath().arc(0, 0, 96, 3.65, 4.7).stroke({ color: WHITE, width: 3, alpha: 0.76, cap: 'round' })
  .beginPath().arc(0, 0, 96, 0.32, 1.48).stroke({ color: shine, width: 4, alpha: 0.82, cap: 'round' });
const bubble = new GraphicsContext().circle(0, 0, 4).fill({ color: LIGHT, alpha: 0.25 })
  .stroke({ color: shine, width: 1.3 }).circle(-1.3, -1.5, 0.8).fill(WHITE);

/** A still edge marks where physics changes. Small bubbles show which way is up. */
export class AreaView {
  readonly view = new Container();
  private readonly bubbles: Graphics[];

  constructor() {
    this.view.addChild(new Graphics(shell));
    this.bubbles = Array.from({ length: 10 }, () => this.view.addChild(new Graphics(bubble)));
  }

  update({ x, y, radius }: PhysicsArea, time: number): void {
    this.view.position.set(x, y);
    this.view.scale.set(radius / 100);
    this.bubbles.forEach((bubble, i) => {
      const lane = (i * 43 % 123) - 61;
      const span = Math.sqrt(88 ** 2 - (Math.abs(lane) + 7) ** 2);
      const climb = (time * (0.18 + i % 4 * 0.03) + i * 0.37) % 1;
      bubble.position.set(lane + 7 * Math.sin(climb * 6 + i), span * (1 - 2 * climb));
      bubble.alpha = 0.8 * Math.min(1, climb * 7, (1 - climb) * 7);
      bubble.scale.set(0.65 + i % 3 * 0.24);
    });
  }
}
