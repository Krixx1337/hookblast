import type { Vec2 } from '@hookblast/physics';
import type { Size } from '../../sim/types';
import type { CameraPlan } from './plans';
import type { Pane } from './view';

/** Everyone `group` goes along with, by seat. Undefined for whoever it leaves out. */
export type Crowd = readonly (Vec2 | undefined)[];

/** Where to look and how close. */
export interface Pose extends Vec2 { zoom: number }

/** What there is to film. */
export interface Scene {
  size: Readonly<Size>;
  pane: Readonly<Pane>;
  plan: CameraPlan;
  /** Whom `follow` is about, and how close they like it. */
  you?: Vec2;
  close: number;
  /** Whom `group` is about. */
  crowd: Crowd;
  /** What `group` never lets out of view. */
  ball?: Vec2;
  /** Whom `map` opens up to the sides for. */
  loose: readonly Vec2[];
}

/** One way to film a round. `reset` makes the next pose the right one at once, instead of on its way there. */
export interface Shot {
  reset(): void;
  aim(dt: number, scene: Scene): Pose;
}

/** How far off the sides of the map the view goes along. */
export const ASTRAY = 420;
/** `map` leaves this much room beyond whoever is out there. */
const BESIDE = 70;
/** A small map is blown up by this much at most, or its gummies get too big for their drawings. */
export const LARGEST = 1.5;

/** How much closer somebody has to come before the view takes them in again. */
const WELCOME = 120;
/** The view zooms in once it can by this much. */
const CLOSER = 1.1;
const FAST = 8;
const SLOW = 1.6;
const PAN = 7;

export const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
export const ease = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** The zoom that shows a whole map. */
export const fitOf = ({ width, height }: Readonly<Size>, pane: Readonly<Size>): number => Math.min(pane.width / width, pane.height / height);

/** One player, always dead in the middle, unless the plan says not to look below the map. */
export class Follow implements Shot {
  private zoom?: number;

  reset(): void {
    this.zoom = undefined;
  }

  aim(dt: number, { you, close, size, pane, plan }: Scene): Pose {
    this.zoom = this.zoom === undefined ? close : this.zoom + (close - this.zoom) * ease(9, dt);
    const { x, y } = you ?? { x: size.width / 2, y: size.height / 2 };
    return { x, y: plan.floor ? Math.min(y, size.height - pane.height / 2 / this.zoom) : y, zoom: this.zoom };
  }
}

/** The whole map. It stays put, and only opens up for people off the sides. */
export class Whole implements Shot {
  private left = 0;
  private right = 0;
  private settled = false;

  reset(): void {
    this.settled = false;
  }

  aim(dt: number, { size, pane, loose }: Scene): Pose {
    const zoom = Math.min(LARGEST, fitOf(size, pane));
    const [wide, high] = [pane.width / zoom, pane.height / zoom];
    const [middle, half] = [size.width / 2, wide / 2];
    const past = (out: (x: number) => number) => Math.max(0, ...loose.map(({ x }) => Math.min(ASTRAY, out(x) + BESIDE)));
    const by = this.settled ? ease(7, dt) : 1;
    this.settled = true;
    this.left += (past(x => middle - half - x) - this.left) * by;
    this.right += (past(x => x - middle - half) - this.right) * by;
    const grown = (wide + this.left + this.right) / wide;
    // The bottom stays where it is, so the extra height is all sky.
    return { x: middle + (this.right - this.left) / 2, y: size.height / 2 - high * (grown - 1) / 2, zoom: zoom / grown };
  }
}

interface Party { seats: number[]; x: number; y: number; width: number; height: number }

/** Keeps people in view together. When they are too far apart, it stays with as many as fit. */
export class Group implements Shot {
  private zoom = 1;
  private readonly focus = { x: 0, y: 0 };
  private readonly goal = { x: 0, y: 0, zoom: 1 };
  private kept: number[] = [];
  private settled = false;

  reset(): void {
    this.settled = false;
  }

  aim(dt: number, { ball, crowd, pane: { width: wide, height: high }, size, plan: { room, slack, zoom: [furthest, closest] } }: Scene): Pose {
    const { goal, focus } = this;
    if (!this.settled) {
      Object.assign(focus, { x: size.width / 2, y: size.height / 2 });
      this.kept = [];
    }
    const party = this.choose(ball ? [...crowd, ball] : crowd, ball && crowd.length, wide / furthest, high / furthest, size, room);
    if (party) {
      this.kept = party.seats;
      const needed = clamp(Math.min(wide / (party.width + room * 2), high / (party.height + room * 2)), furthest, closest);
      if (!this.settled || needed < goal.zoom || needed === closest || needed > goal.zoom * CLOSER) goal.zoom = needed;
      const free = this.settled ? slack : { x: 0, y: 0 };
      goal.x = clamp(this.settled ? goal.x : party.x, party.x - free.x, party.x + free.x);
      goal.y = clamp(this.settled ? goal.y : party.y, party.y - free.y, party.y + free.y);
    } else if (!this.settled) Object.assign(goal, focus, { zoom: closest });

    const [pan, zoom] = this.settled ? [ease(PAN, dt), ease(goal.zoom < this.zoom ? FAST : SLOW, dt)] : [1, 1];
    this.settled = true;
    this.zoom += (goal.zoom - this.zoom) * zoom;
    const [halfX, halfY] = [wide / 2 / this.zoom, high / 2 / this.zoom];
    // Nothing to see past the sides, unless somebody is out there.
    const past = (out: number) => (out > 0 ? out + Math.min(out, room / 2) : 0);
    const left = party ? -past(party.width / 2 - party.x) : 0;
    const right = size.width + (party ? past(party.x + party.width / 2 - size.width) : 0);
    const x = focus.x + (goal.x - focus.x) * pan;
    focus.x = right - left < halfX * 2 ? (left + right) / 2 : clamp(x, left + halfX, right - halfX);
    // Below the map is only water, above it is sky to fly in.
    focus.y = Math.min(focus.y + (goal.y - focus.y) * pan, size.height - halfY);
    return { x: focus.x, y: focus.y, zoom: this.zoom };
  }

  /** The most people that fit in the furthest view, and of equal groups the nearest one. `must` is always in it. */
  private choose(crowd: Crowd, must: number | undefined, wide: number, high: number, { width }: Readonly<Size>, around: number): Party | undefined {
    const seats = crowd.flatMap((at, seat) => (at ? [seat] : []));
    let best: Party | undefined;
    for (let mask = 1; mask < 1 << seats.length; mask++) {
      const picked = seats.filter((_, i) => mask & 1 << i);
      if (must !== undefined && !picked.includes(must)) continue;
      const xs = picked.map(seat => clamp(crowd[seat]!.x, -ASTRAY, width + ASTRAY));
      const ys = picked.map(seat => crowd[seat]!.y);
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const party = { seats: picked, x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top };
      const room = around * 2 + (picked.every(seat => this.kept.includes(seat)) ? 0 : WELCOME);
      if (picked.length > 1 && (party.width + room > wide || party.height + room > high)) continue;
      if (!best || picked.length > best.seats.length || (picked.length === best.seats.length && this.away(party) < this.away(best))) best = party;
    }
    return best;
  }

  private away({ x, y }: Party): number {
    return Math.hypot(x - this.focus.x, y - this.focus.y);
  }
}
