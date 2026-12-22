import { Container, Graphics } from 'pixi.js';
import type { Body, BodyKind, Vec2 } from '@hookblast/momentum';
import { sampleTrack, type MotionTracker } from '../interpolation';
import { lookOf, type Look } from '../look';
import { ART_RADIUS, bodyArt } from './bodyArt';
import { approach } from './color';
import type { View } from './terrainView';
import { WardenView } from './warden';

type SmallKind = Exclude<BodyKind, 'warden'>;

export interface BodyFrame {
  readonly dt: number;
  readonly time: number;
  /** Where eyes look. */
  readonly player: Readonly<Vec2>;
  /** Off for reduced motion: nothing shakes or blinks fast. */
  readonly lively: boolean;
}

/** One small body. Parts are swapped with its state and moved by its kind. */
class SmallView extends Container {
  readonly body = new Graphics();
  private readonly parts: Graphics[] = [];
  private readonly flashView: Graphics;
  private look?: Look;
  private stride = 0;
  private flash = 0;

  constructor(readonly kind: SmallKind) {
    super();
    if (kind === 'drone') this.parts.push(new Graphics(), new Graphics(), new Graphics());
    else if (kind === 'bruiser') this.parts.push(new Graphics(), new Graphics());
    else if (kind === 'popper' || kind === 'turret') this.parts.push(new Graphics());
    // Legs go behind, faces in front.
    if (kind === 'bruiser') this.addChild(...this.parts, this.body);
    else this.addChild(this.body, ...this.parts);
    this.flashView = new Graphics(bodyArt(kind, 'flash', 'neutral'));
    this.addChild(this.flashView);
  }

  renew(): void {
    this.rotation = this.flash = this.stride = 0;
  }

  hit(amount: number): void { this.flash = Math.max(this.flash, amount); }

  animate(body: Readonly<Body>, { dt, time, player, lively }: BodyFrame, normal: Readonly<Vec2>): void {
    const look = body.kind === 'hunter' && lookOf(body) !== 'mine' ? 'danger' : lookOf(body);
    if (look !== this.look) this.dress(look);
    this.flash = Math.max(0, this.flash - dt * 7);
    const { parts } = this;
    const { kind } = this;
    if (kind === 'drone') {
      const [eye, left, right] = parts;
      const angle = Math.atan2(player.y - body.position.y, player.x - body.position.x) - this.rotation;
      if (look !== 'mine') {
        eye.position.set(Math.cos(angle) * 22, Math.sin(angle) * 18);
        // An occasional blink, each at its own time.
        const blink = (time * 0.31 + body.id * 0.37) % 1;
        eye.scale.set(1, blink > 0.965 ? 0.12 : 1);
        eye.rotation = 0;
      } else {
        eye.position.set(0, 0);
        eye.scale.set(1);
        eye.rotation = lively ? time * 9 : 0;
      }
      const spin = Math.cos(time * 42 + body.id);
      left.position.set(-150, -76);
      right.position.set(150, -76);
      left.scale.x = right.scale.x = lively ? 0.35 + Math.abs(spin) * 0.75 : 1;
    } else if (kind === 'popper') {
      const lit = body.phase === 'windup';
      const beat = lit && lively ? Math.sin(time * (14 + body.phaseProgress * 40)) : 0;
      parts[0].position.set(Math.sign(player.x - body.position.x) * 8, 4);
      const swell = lit ? 1 + body.phaseProgress * 0.28 + beat * 0.05 : 1;
      this.body.scale.set(swell);
      parts[0].scale.set(swell);
      if (beat > 0.2 || (lit && !lively && body.phaseProgress > 0.5)) this.flash = Math.max(this.flash, 0.6);
    } else if (kind === 'turret') {
      this.rotation = Math.atan2(normal.x, -normal.y);
      const aim = body.aim ?? normal;
      const barrel = parts[0];
      barrel.rotation = Math.atan2(aim.y, aim.x) - this.rotation;
      const back = body.phase === 'charge' ? 26 * (1 - body.phaseProgress) : 0;
      barrel.pivot.set(back, 0);
      barrel.y = 18;
    } else if (kind === 'bruiser') {
      this.stride += body.velocity.x * dt * 0.055;
      parts.forEach((leg, index) => {
        const step = this.stride * 2 * body.facing + index * Math.PI;
        leg.position.set((index ? 52 : -56) + Math.cos(step) * 16, 74 + Math.min(0, Math.sin(step)) * 16);
      });
    }
    // Tint can only darken, so a hit shows as a white shape over the art.
    this.flashView.visible = this.flash > 0.05;
    this.flashView.alpha = Math.min(1, this.flash * 1.4);
    this.flashView.scale.copyFrom(this.body.scale);
  }

  private dress(look: Look): void {
    this.look = look;
    const { kind, parts } = this;
    this.body.context = bodyArt(kind, 'body', look);
    if (kind === 'drone') {
      parts[0].context = bodyArt(kind, 'eye', look);
      parts[1].context = parts[2].context = bodyArt(kind, 'rotor', look);
    } else if (kind === 'bruiser') for (const leg of parts) leg.context = bodyArt(kind, 'leg', look);
    else if (kind === 'popper') parts[0].context = bodyArt(kind, 'face', look);
    else if (kind === 'turret') parts[0].context = bodyArt(kind, 'barrel', look);
  }
}

interface Entry { view: SmallView | WardenView; seen: number; pulse: number; age: number }

/** Views are pooled per kind, so spawning and dying stops allocating soon. */
export class Bodies extends Container {
  private readonly active = new Map<number, Entry>();
  private readonly pools = new Map<BodyKind, SmallView[]>();
  private frame = 0;

  constructor(private readonly onGone: (id: number, position: Vec2) => void) { super(); }

  pulse(id: number, amount: number): void {
    const entry = this.active.get(id);
    if (!entry) return;
    entry.pulse = Math.max(entry.pulse, amount);
    entry.view.hit(amount);
  }

  /** Forces the spawn animation to replay when an id is reused. */
  restart(id: number): void {
    const entry = this.active.get(id);
    if (entry) entry.age = 0;
  }

  update(
    bodies: readonly Readonly<Body>[], tracker: MotionTracker, alpha: number, view: Readonly<View>, frame: BodyFrame,
    wallNormal: (body: Readonly<Body>) => Readonly<Vec2>, bossPhase: number,
  ): void {
    this.frame += 1;
    const { dt, time, lively } = frame;
    for (const body of bodies) {
      const track = tracker.bodies.get(body.id);
      if (!track) continue;
      let entry = this.active.get(body.id);
      if (!entry) {
        entry = { view: this.take(body.kind), seen: 0, pulse: 0, age: 0 };
        this.active.set(body.id, entry);
      }
      const { view: shape } = entry;
      entry.seen = this.frame;
      entry.age += dt;
      entry.pulse = Math.max(0, entry.pulse - dt * 5);
      sampleTrack(track, alpha, shape.position as Vec2);
      const room = body.radius * 3;
      shape.visible = shape.x > view.left - room && shape.x < view.right + room && shape.y > view.top - room && shape.y < view.bottom + room;
      if (!shape.visible) continue;
      if (shape instanceof WardenView) {
        shape.animate(body, frame, bossPhase);
        const size = body.radius / ART_RADIUS;
        shape.scale.set(size * (1 + entry.pulse * 0.06), size * (1 - entry.pulse * 0.05));
        continue;
      }
      this.pose(shape, body, dt, time, lively);
      shape.animate(body, frame, wallNormal(body));
      const grow = Math.min(1, entry.age / 0.2);
      // Pops past its size and settles.
      const size = (body.radius / ART_RADIUS) * (0.3 + 0.7 * grow + Math.sin(grow * Math.PI) * 0.18);
      const flip = body.kind === 'bruiser' && body.facing < 0 ? -1 : 1;
      shape.scale.set(size * flip * (1 + entry.pulse * 0.4), size * (1 - entry.pulse * 0.28));
    }
    for (const [id, entry] of this.active) {
      if (entry.seen === this.frame) continue;
      this.onGone(id, { x: entry.view.x, y: entry.view.y });
      this.retire(id, entry);
    }
  }

  private pose(shape: SmallView, body: Readonly<Body>, dt: number, time: number, lively: boolean): void {
    const { velocity, kind } = body;
    if (kind === 'turret') return;
    if (kind === 'bruiser') {
      shape.rotation = 0;
      if (body.phase === 'windup') {
        // Rears back and shakes harder until it goes.
        shape.x += -body.facing * 12 * body.phaseProgress + (lively ? Math.sin(time * 70) * 3 * body.phaseProgress : 0);
        shape.rotation = -body.facing * 0.16 * body.phaseProgress;
      } else if (body.phase === 'charge') shape.rotation = body.facing * 0.14;
      else if (body.phase === 'stunned') shape.rotation = Math.sin(time * 9) * 0.12;
    } else if (body.held) shape.rotation = approach(shape.rotation, 0, 14, dt);
    else if (kind === 'hunter' && body.owned <= 0) {
      if (Math.hypot(velocity.x, velocity.y) > 30) {
        const turn = Math.atan2(velocity.y, velocity.x) - shape.rotation;
        shape.rotation += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-12 * dt));
      }
    } else {
      shape.rotation += velocity.x * dt * (kind === 'crate' || body.owned > 0 ? 0.02 : 0);
      if (kind === 'crate' && Math.hypot(velocity.x, velocity.y) < 60) {
        // Come to rest on a flat side.
        const flat = Math.round(shape.rotation / (Math.PI / 2)) * (Math.PI / 2);
        shape.rotation = approach(shape.rotation, flat, 16, dt);
      }
      if ((kind === 'drone' || kind === 'popper') && body.owned <= 0) {
        shape.rotation = approach(shape.rotation, velocity.x * 0.003, 6, dt);
        shape.y += Math.sin(time * 3 + body.id) * 3;
      }
    }
  }

  /** A new world counts its ids from the start again, so no view may carry over. */
  reset(): void {
    for (const [id, entry] of this.active) this.retire(id, entry);
  }

  private retire(id: number, { view }: Entry): void {
    this.active.delete(id);
    if (view instanceof WardenView) {
      view.destroy({ children: true });
      return;
    }
    view.visible = false;
    this.pools.get(view.kind)!.push(view);
  }

  private take(kind: BodyKind): SmallView | WardenView {
    let pool = this.pools.get(kind);
    if (!pool) this.pools.set(kind, pool = []);
    const view = kind === 'warden' ? new WardenView() : pool.pop() ?? new SmallView(kind);
    if (view instanceof SmallView) view.renew();
    view.visible = true;
    this.addChild(view);
    return view;
  }
}
