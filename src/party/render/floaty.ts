import { Sprite, Texture } from 'pixi.js';
import type { Round } from '../sim/types';
import { ART } from './frame';
import type { Frame } from './camera/view';
import type { Particles } from './particles';
import { mix, WHITE } from './style';

/** Everything that makes you light has this colour. */
export const LIGHT = 0x9a6bff;

/** Low gravity: the air turns violet and bubbles rise all over. It pulses before it starts, and again before it ends. */
export class Floaty {
  readonly view = new Sprite(Texture.WHITE);
  private level = 0;
  private due = 0;

  constructor() {
    this.view.tint = LIGHT;
    this.view.alpha = 0;
  }

  /** `fading` is on from the last call for it until it is over. */
  update({ spell, tick }: Round, fading: boolean, { left, top, right, bottom }: Frame, time: number, dt: number, sparks: Particles): void {
    const on = !!spell && tick >= spell.from;
    const pulse = 0.5 + 0.5 * Math.sin(time * 9);
    const want = !spell ? 0 : !on ? 0.1 + 0.35 * pulse : fading ? 0.15 + 0.5 * pulse : 1;
    this.level += (want - this.level) * (1 - Math.exp(-7 * dt));
    this.view.visible = this.level > 0.01;
    this.view.alpha = this.level * 0.34;
    this.view.position.set(left, top);
    this.view.setSize(right - left, bottom - top);
    if (!spell) return;
    this.due += dt * (on ? fading ? 10 : 26 : 14);
    for (; this.due > 1; this.due--) {
      // The last ones sink: that is where everybody is going.
      const way = fading ? 1 : -1;
      sparks.add({
        look: Math.random() < 0.6 ? 'ring' : 'dot', x: left + Math.random() * (right - left), y: top + (0.15 + Math.random() * 0.85) * (bottom - top),
        vx: Math.random() * 40 - 20, vy: way * (70 + Math.random() * 110), life: fading ? 1.1 : 2.4,
        size: (4 + Math.random() * 5) * ART, end: (7 + Math.random() * 7) * ART, color: mix(LIGHT, WHITE, 0.55 + Math.random() * 0.35), alpha: 0.75,
      });
    }
  }
}
