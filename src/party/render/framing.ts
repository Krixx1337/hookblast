import type { Vec2 } from '@hookblast/physics';
import type { Size } from '../sim/types';
import type { Frame } from './frame';

/** Everyone the camera goes along with, by seat. Undefined for whoever it leaves out. */
export type Crowd = readonly (Vec2 | undefined)[];

/** Never closer than on a map of one screen, and never further out than this. */
export const FURTHEST = 0.5;
/** Room around people, in world pixels. */
const ROOM = 260;
/** How much closer somebody has to come before the view takes them in again. */
const WELCOME = 120;
/** People can move this far without the view moving, so that a mouse keeps pointing at the same spot. */
const SLACK = { x: 90, y: 60 };
/** The view zooms in once it can by this much. */
const CLOSER = 1.1;
/** How far off the sides of the map it goes along. */
const REACH = 420;

const FAST = 8;
const SLOW = 1.6;
const PAN = 7;

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

interface Group { seats: number[]; x: number; y: number; width: number; height: number }

/** For maps bigger than the window: keeps people in view together. When they are too far apart, it stays with as many as fit. */
export class Framing {
  zoom = 1;
  readonly focus = { x: 0, y: 0 };
  private readonly goal = { x: 0, y: 0, zoom: 1 };
  private kept: number[] = [];
  private settled = false;

  /** The next view starts where it should be, instead of travelling there. */
  reset(): void {
    this.settled = false;
  }

  advance(dt: number, crowd: Crowd, frame: Frame, size: Size): void {
    const { goal, focus } = this;
    const [wide, high] = [frame.right - frame.left, frame.bottom - frame.top];
    if (!this.settled) {
      Object.assign(focus, { x: size.width / 2, y: size.height / 2 });
      this.kept = [];
    }
    const group = this.choose(crowd, wide / FURTHEST, high / FURTHEST, size);
    if (group) {
      this.kept = group.seats;
      const needed = clamp(Math.min(wide / (group.width + ROOM * 2), high / (group.height + ROOM * 2)), FURTHEST, 1);
      if (!this.settled || needed < goal.zoom || needed === 1 || needed > goal.zoom * CLOSER) goal.zoom = needed;
      const slack = this.settled ? SLACK : { x: 0, y: 0 };
      goal.x = clamp(this.settled ? goal.x : group.x, group.x - slack.x, group.x + slack.x);
      goal.y = clamp(this.settled ? goal.y : group.y, group.y - slack.y, group.y + slack.y);
    } else if (!this.settled) Object.assign(goal, focus, { zoom: 1 });

    const [pan, zoom] = this.settled ? [ease(PAN, dt), ease(goal.zoom < this.zoom ? FAST : SLOW, dt)] : [1, 1];
    this.settled = true;
    this.zoom += (goal.zoom - this.zoom) * zoom;
    const [halfX, halfY] = [wide / 2 / this.zoom, high / 2 / this.zoom];
    // Nothing to see past the sides, unless somebody is out there.
    const past = (out: number) => (out > 0 ? out + Math.min(out, ROOM / 2) : 0);
    const left = group ? -past(group.width / 2 - group.x) : 0;
    const right = size.width + (group ? past(group.x + group.width / 2 - size.width) : 0);
    const x = focus.x + (goal.x - focus.x) * pan;
    focus.x = right - left < halfX * 2 ? (left + right) / 2 : clamp(x, left + halfX, right - halfX);
    // Below the map is only water, above it is sky to fly in.
    focus.y = Math.min(focus.y + (goal.y - focus.y) * pan, size.height - halfY);
  }

  /** The most people that fit in the furthest view, and of equal groups the nearest one. */
  private choose(crowd: Crowd, wide: number, high: number, { width }: Size): Group | undefined {
    const seats = crowd.flatMap((at, seat) => (at ? [seat] : []));
    let best: Group | undefined;
    for (let mask = 1; mask < 1 << seats.length; mask++) {
      const picked = seats.filter((_, i) => mask & 1 << i);
      const xs = picked.map(seat => clamp(crowd[seat]!.x, -REACH, width + REACH));
      const ys = picked.map(seat => crowd[seat]!.y);
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const group = { seats: picked, x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
      const room = ROOM * 2 + (picked.every(seat => this.kept.includes(seat)) ? 0 : WELCOME);
      if (picked.length > 1 && (group.width + room > wide || group.height + room > high)) continue;
      if (!best || picked.length > best.seats.length || (picked.length === best.seats.length && this.away(group) < this.away(best))) best = group;
    }
    return best;
  }

  private away({ x, y }: Group): number {
    return Math.hypot(x - this.focus.x, y - this.focus.y);
  }
}
