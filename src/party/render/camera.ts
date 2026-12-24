import type { Vec2 } from '@hookblast/physics';
import { HEIGHT, WIDTH, type Size } from '../sim/types';
import { ZOOM, type Frame } from './frame';
import { Framing, type Crowd } from './framing';

const MAX_SHIFT = 11 * ZOOM;

/** How far past each side of the window the view reaches for a player out there. */
const REACH = 420;
/** And how much room it keeps beyond them. */
const ROOM = 70;

/** The view is fixed, but opens up for players off the sides. On a big map it goes along with people. This adds a short kick, and a slight push-in on the last knockout. */
export class Camera {
  /** While following one player, who is always dead in the middle. 1 shows as much as the whole arena. */
  close = 1;
  readonly focus = { x: WIDTH / 2, y: HEIGHT / 2 };
  readonly offset = { x: 0, y: 0 };
  zoom = 1;
  private readonly subject = { x: WIDTH / 2, y: HEIGHT / 2 };
  private readonly framing = new Framing();
  private push = 1;
  private wideLeft = 0;
  private wideRight = 0;
  private trauma = 0;
  private time = 0;

  shake(amount: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, amount) + amount * 0.25);
  }

  look(at: Vec2): void {
    this.subject.x = at.x;
    this.subject.y = at.y;
  }

  advance(dt: number, drama: number, strength: number, { left, top, right, bottom }: Frame, follow?: Vec2, players: readonly Vec2[] = [], big?: { crowd: Crowd; size: Size }): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - 2.6 * dt);
    const targetZoom = (follow ? this.close : 1) + 0.16 * drama;
    this.push += (targetZoom - this.push) * (1 - Math.exp(-9 * dt));
    const wide = (past: (x: number) => number) => Math.max(0, ...players.map(({ x }) => Math.min(REACH, past(x) + ROOM)));
    const ease = 1 - Math.exp(-7 * dt);
    this.wideLeft += (wide(x => left - x) - this.wideLeft) * ease;
    this.wideRight += (wide(x => x - right) - this.wideRight) * ease;
    const shift = MAX_SHIFT * this.trauma * this.trauma * strength;
    this.offset.x = shift * Math.sin(this.time * 71);
    this.offset.y = shift * Math.sin(this.time * 83 + 1);
    if (follow) {
      this.zoom = this.push;
      this.subject.x = this.focus.x = follow.x;
      this.subject.y = this.focus.y = follow.y;
      this.framing.reset();
      return;
    }
    if (big) {
      this.framing.advance(dt, big.crowd, { left, top, right, bottom, scale: 1 }, big.size);
      this.zoom = this.framing.zoom * this.push;
      this.focus.x = this.framing.focus.x;
      this.focus.y = this.framing.focus.y;
      return;
    }
    // Zoomed in, never show more than the window did before.
    const room = Math.max(0, 1 - 1 / this.push) / 2;
    const width = right - left + this.wideLeft + this.wideRight;
    const open = (right - left) / width;
    this.zoom = this.push * open;
    const height = (bottom - top) / open;
    // The bottom stays where it is, so the extra height is all sky.
    const middle = { x: WIDTH / 2 + (this.wideRight - this.wideLeft) / 2, y: (top + bottom) / 2 + (bottom - top - height) / 2 };
    const [roomX, roomY] = [width * room, height * room];
    this.focus.x = Math.max(middle.x - roomX, Math.min(middle.x + roomX, this.subject.x));
    this.focus.y = Math.max(middle.y - roomY, Math.min(middle.y + roomY, this.subject.y));
  }
}
