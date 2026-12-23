import type { Vec2 } from '@hookblast/physics';
import { HEIGHT, WIDTH } from '../sim/types';
import { ZOOM, type Frame } from './frame';

const MAX_SHIFT = 11 * ZOOM;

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

  advance(dt: number, drama: number, strength: number, { left, top, right, bottom }: Frame, follow?: Vec2): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - 2.6 * dt);
    const targetZoom = (follow ? 0.86 : 1) + 0.16 * drama;
    this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-9 * dt));
    const shift = MAX_SHIFT * this.trauma * this.trauma * strength;
    this.offset.x = shift * Math.sin(this.time * 71);
    this.offset.y = shift * Math.sin(this.time * 83 + 1);
    if (follow) {
      // Lock the player to the exact center of the screen.
      this.subject.x = this.focus.x = follow.x;
      this.subject.y = this.focus.y = follow.y;
      return;
    }
    // Zoomed in, never show more than the window did before.
    const room = Math.max(0, 1 - 1 / this.zoom) / 2;
    const [roomX, roomY] = [(right - left) * room, (bottom - top) * room];
    this.focus.x = Math.max(WIDTH / 2 - roomX, Math.min(WIDTH / 2 + roomX, this.subject.x));
    this.focus.y = Math.max(HEIGHT / 2 - roomY, Math.min(HEIGHT / 2 + roomY, this.subject.y));
  }
}
