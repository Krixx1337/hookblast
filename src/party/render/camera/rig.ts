import type { Vec2 } from '@hookblast/physics';
import { ART } from '../frame';
import type { ShotId } from './plans';
import { clamp, ease, Follow, Group, Whole, type Pose, type Scene, type Shot } from './shots';
import type { View } from './view';

/** Seconds from one shot to another. */
const GLIDE = 0.4;
/** How much closer the last knockout gets, and how much room it has around it. */
const PUSH = 0.16;
const AROUND = 150;
/** The most a shake moves the picture, in pixels of the pane. */
export const MAX_SHIFT = 11 * ART;

/** The one camera. It takes a shot, glides over when that is another one than before, and leans in on the last knockout. */
export class Rig {
  private readonly shots: Readonly<Record<ShotId, Shot>> = { follow: new Follow(), group: new Group(), map: new Whole() };
  private taken?: { id: ShotId; pose: Pose };
  /** What was between the last shot and this one when it changed, and how much of that is left, 1 to 0. */
  private readonly gap = { x: 0, y: 0, span: 1 };
  private left = 0;
  private subject?: Vec2;
  private lean = 0;
  /** How far it went to the last knockout. It stays there until the next round, instead of swinging back behind the result. */
  private gone = 0;
  private trauma = 0;
  private time = 0;

  constructor(private readonly view: View) {}

  shake(amount: number): void {
    this.trauma = Math.min(1, Math.max(this.trauma, amount) + amount * 0.25);
  }

  /** The last knockout, or nothing for an end without one. */
  look(at: Readonly<Vec2> | undefined): void {
    this.subject = at && { x: at.x, y: at.y };
    this.gone = 0;
  }

  /** `drama` is 1 during the last knockout, then goes back to 0. `strength` is how much shake people want. */
  advance(dt: number, id: ShotId, scene: Scene, drama = 0, strength = 1): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - 2.6 * dt);
    const shift = MAX_SHIFT * this.trauma * this.trauma * strength;
    const offset = { x: shift * Math.sin(this.time * 71), y: shift * Math.sin(this.time * 83 + 1) };

    const pose = this.glide(dt, id, scene);
    this.taken = { id, pose };
    const { x, y, zoom } = pose;
    this.lean += (drama - this.lean) * ease(9, dt);
    this.gone = Math.max(this.gone, this.lean);
    const push = 1 + PUSH * this.lean;
    const { size, pane } = scene;
    const { subject = { x, y } } = this;
    this.view.show({
      x: this.leaning(x, subject.x, pane.width / 2 / zoom, push, size.width), y: this.leaning(y, subject.y, pane.height / 2 / zoom, push, size.height),
    }, zoom * push, offset);
  }

  /** What is left of the way goes on top of where the shot is now, so it ends right there, also when that moves. */
  private glide(dt: number, id: ShotId, scene: Scene): Pose {
    const { gap, taken } = this;
    if (taken?.id !== id) this.shots[id].reset();
    const pose = this.shots[id].aim(dt, scene);
    this.left = Math.max(0, this.left - dt / GLIDE);
    if (taken && taken.id !== id) {
      Object.assign(gap, { x: taken.pose.x - pose.x, y: taken.pose.y - pose.y, span: pose.zoom / taken.pose.zoom });
      // Paused, whoever changes a setting wants to see it now, and not slide while they play.
      this.left = dt ? 1 : 0;
    }
    const share = this.left * this.left * (3 - 2 * this.left);
    return { x: pose.x + gap.x * share, y: pose.y + gap.y * share, zoom: pose.zoom / (1 + (gap.span - 1) * share) };
  }

  /**
   * Along one axis: towards `spot`, as far as the push-in leaves room in what was on screen. That is enough for a
   * knockout that was in view. For any other the view goes there, but not past the end of the map for nothing.
   */
  private leaning(at: number, spot: number, half: number, push: number, end: number): number {
    const near = half / push;
    const close = clamp(spot, at - half + near, at + half - near);
    const low = Math.min(at - half, 0, spot < 0 ? spot - AROUND : 0);
    const high = Math.max(at + half, end, spot > end ? spot + AROUND : end);
    const seen = clamp(clamp(close, spot - near + AROUND, spot + near - AROUND), low + near, high - near);
    return close + (seen - close) * this.gone;
  }
}
