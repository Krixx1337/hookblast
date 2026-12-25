import type { Vec2 } from '@hookblast/physics';
import { Spring } from './spring';
import { clamp01 } from './style';

/** Nothing below `from`, all of it from `full` on. World pixels a second: running tops out at 500, and 2400 is about the most there is. */
interface Pace { from: number; full: number }

/** How speed shows on whoever has it. Plain data, and only for the eye: what anybody collides with never changes. */
export interface MotionPlan {
  /** Longer along the flight, by up to `most` of the body, or `launched` for whoever was hit. */
  stretch: Pace & { most: number; launched: number };
  /** Flat against a wall or ceiling, by how much speed it took. */
  splat: Pace & { most: number };
  /** The ribbon behind: how wide at most, for somebody quick, launched by a hit or flung off a hook, and for how many seconds. */
  trail: Pace & { width: number; launched: number; flung: number; life: number };
  /** The ball's own stretch. `thin` is how much of the length it loses in width. */
  ball: Pace & { most: number; thin: number };
}

export const MOTION: MotionPlan = {
  stretch: { from: 550, full: 1500, most: 0.35, launched: 0.45 },
  splat: { from: 620, full: 1500, most: 0.42 },
  trail: { from: 800, full: 1600, width: 20, launched: 44, flung: 24, life: 0.36 },
  ball: { from: 800, full: 2200, most: 0.2, thin: 0.7 },
};

export type MotionChanges = { [Part in keyof MotionPlan]?: Partial<MotionPlan[Part]> };

/** The usual numbers, with what somebody tries out in the console on top. */
export const motionFor = ({ stretch, splat, trail, ball }: MotionChanges = {}): MotionPlan => ({
  stretch: { ...MOTION.stretch, ...stretch }, splat: { ...MOTION.splat, ...splat }, trail: { ...MOTION.trail, ...trail }, ball: { ...MOTION.ball, ...ball },
});

/** How far along a pace somebody is, 0 to 1. */
export const paceOf = (speed: number, { from, full }: Pace): number => clamp01((speed - from) / Math.max(1, full - from));

/** The drawn body, measured from where a player is: how far up its middle is, and from there to its edge. */
export const HEART = -16;
export const GIRTH = 30;
/** No spring or experiment pulls anybody longer than this. */
const LONGEST = 0.6;
/** How fast the feet get a hold of the floor, and let go of it. */
const HOLD = 20;

/** `long` along `angle` and `thin` across it, moved by `shift` to keep the front where it was, and the bottom while there is a floor under it. */
export interface Pose { angle: number; long: number; thin: number; shift: Vec2 }

/**
 * A body that gets pulled long and pressed flat in any direction, and springs back. An axis is the same the other way
 * round, so it is kept as a vector at twice its angle: that turns the short way, passes through round when somebody
 * turns back, and flat one way is long the other way.
 */
export class Stretch {
  private readonly x = new Spring(520, 26);
  private readonly y = new Spring(520, 26);
  /** Which side stays in place. */
  private readonly lead: Vec2 = { x: 0, y: 0 };
  /** How much of the floor's say they feel, 0 to 1. */
  private hold = 0;
  private stood = false;
  private pressed = false;
  private readonly pose: Pose = { angle: 0, long: 1, thin: 1, shift: { x: 0, y: 0 } };

  /** Flat at once, so that a freeze right after shows it. Several in a row don't add up. */
  press({ x, y }: Readonly<Vec2>, much: number): void {
    const size = Math.hypot(x, y);
    if (!size || !(much > 0)) return;
    const [way, across] = [(x * x - y * y) / size ** 2, 2 * x * y / size ** 2];
    const more = Math.min(LONGEST, much) + this.x.value * way + this.y.value * across;
    if (more <= 0) return;
    this.x.value -= way * more;
    this.y.value -= across * more;
    this.x.velocity = this.y.velocity = 0;
    this.lead.x = x / size;
    this.lead.y = y / size;
    this.pressed = true;
  }

  /** Pulled by `much` towards `way`, of any length. On a floor it never sinks in or hovers. The pose is the same object every time. */
  advance({ x, y }: Readonly<Vec2>, much: number, dt: number, grounded = false): Readonly<Pose> {
    const { lead, pose } = this;
    const size = Math.hypot(x, y);
    const pull = size ? Math.min(LONGEST, much) / size ** 2 : 0;
    const [a, b] = [this.x.advance(dt, (x * x - y * y) * pull), this.y.advance(dt, 2 * x * y * pull)];
    if (pull > 0) {
      const ease = 1 - Math.exp(-24 * dt);
      lead.x += (x / size - lead.x) * ease;
      lead.y += (y / size - lead.y) * ease;
    }
    const long = 1 + Math.min(LONGEST, Math.hypot(a, b));
    const thin = 1 / long;
    const angle = Math.atan2(b, a) / 2;
    // How far the edge moved on the side that should stay.
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const firm = Math.hypot(lead.x, lead.y);
    const reach = firm ? Math.hypot((lead.x * cos + lead.y * sin) * long, (lead.y * cos - lead.x * sin) * thin) / firm : 1;
    // A blow counts at once, and most of them have already lifted whoever was standing.
    const firmly = this.pressed && (grounded || this.stood);
    this.hold = firmly ? 1 : this.hold + (Number(grounded) - this.hold) * (1 - Math.exp(-HOLD * dt));
    this.stood = grounded;
    this.pressed = false;
    const ahead = lead.y * (1 - reach);
    const below = 1 - Math.hypot(sin * long, cos * thin);
    pose.angle = angle;
    pose.long = long;
    pose.thin = thin;
    pose.shift.x = lead.x * GIRTH * (1 - reach);
    pose.shift.y = GIRTH * (ahead + (below - ahead) * this.hold);
    return pose;
  }

  /** Round again at once. */
  rest(): void {
    for (const spring of [this.x, this.y]) spring.value = spring.velocity = 0;
  }
}
