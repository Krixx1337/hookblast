import type { Vec2 } from '@hookblast/physics';
import { HEIGHT, WIDTH } from '../sim/types';
import { clamp01 } from './style';

const MAX_SHIFT = 11;

/** The view is fixed. This only adds a short kick, and a slight push-in on the last knockout. */
export class Camera {
  readonly focus = { x: WIDTH / 2, y: HEIGHT / 2 };
  readonly offset = { x: 0, y: 0 };
  zoom = 1;
  private readonly subject = { x: WIDTH / 2, y: HEIGHT / 2 };
  private trauma = 0;
  private time = 0;

  shake(amount: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, amount) + amount * 0.25);
  }

  look(at: Vec2): void {
    this.subject.x = at.x;
    this.subject.y = at.y;
  }

  reset(): void {
    this.trauma = 0;
    this.zoom = 1;
  }

  advance(dt: number, drama: number, strength: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - 2.6 * dt);
    this.zoom += (1 + 0.16 * drama - this.zoom) * (1 - Math.exp(-9 * dt));
    const shift = MAX_SHIFT * this.trauma * this.trauma * strength;
    this.offset.x = shift * Math.sin(this.time * 71);
    this.offset.y = shift * Math.sin(this.time * 83 + 1);
    // Zoomed in, keep the edge of the arena at the edge of the screen.
    const room = clamp01(1 - 1 / this.zoom) / 2;
    this.focus.x = Math.max(WIDTH * (0.5 - room), Math.min(WIDTH * (0.5 + room), this.subject.x));
    this.focus.y = Math.max(HEIGHT * (0.5 - room), Math.min(HEIGHT * (0.5 + room), this.subject.y));
  }
}
