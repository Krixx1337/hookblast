import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Body, BodyKind, Vec2 } from '@hookblast/momentum';
import { sampleTrack, type MotionTracker } from './interpolation';
import { CREAM, CYAN, INK, RED, WHITE } from './palette';

type Look = 'neutral' | 'mine' | 'danger' | 'stunned';

function lookOf(body: Readonly<Body>): Look {
  if (body.held || body.owned > 0) return 'mine';
  if (body.phase === 'windup' || body.phase === 'charge') return 'danger';
  return body.phase === 'stunned' ? 'stunned' : 'neutral';
}

/** Drawn for a radius of 1 and facing right; views scale it. */
function drawLook(kind: BodyKind, look: Look): GraphicsContext {
  const g = new GraphicsContext();
  const mine = look === 'mine';
  const line = { width: 0.2, color: mine ? CYAN : CREAM, join: 'round' as const, cap: 'round' as const };
  if (kind === 'crate') {
    g.rect(-0.95, -0.95, 1.9, 1.9).fill(INK).stroke({ ...line, alignment: 1 });
    g.moveTo(-0.6, -0.6).lineTo(0.6, 0.6).moveTo(0.6, -0.6).lineTo(-0.6, 0.6).stroke(line);
  } else if (kind === 'drone') {
    g.moveTo(-1.5, -0.35).lineTo(-0.9, 0).moveTo(1.5, -0.35).lineTo(0.9, 0).stroke({ ...line, width: 0.24 });
    g.circle(0, 0, 1).fill(INK).stroke({ ...line, alignment: 1 });
    g.circle(0, 0, 0.32).fill(line.color);
  } else {
    if (look === 'danger') {
      g.star(0, 0, 10, 1.5, 0.95).fill(RED).stroke({ width: 0.1, color: INK, join: 'round' });
      g.circle(0, 0, 0.7).fill(INK);
      g.poly([0.05, -0.45, 0.65, -0.1, 0.05, 0.05]).fill(RED);
    } else {
      g.poly([0.35, -0.8, 1.35, -0.75, 0.85, -0.15]).fill(INK);
      g.poly([0.35, 0.8, 1.35, 0.75, 0.85, 0.15]).fill(INK);
      g.roundRect(-1, -1, 2, 2, 0.35).fill(INK).stroke({ ...line, width: 0.11, alignment: 1 });
      if (look === 'stunned') {
        for (const x of [0.1, 0.62]) {
          g.moveTo(x - 0.16, -0.46).lineTo(x + 0.16, -0.14).moveTo(x + 0.16, -0.46).lineTo(x - 0.16, -0.14)
            .stroke({ width: 0.1, color: WHITE });
        }
      } else {
        g.circle(0.38, -0.25, 0.2).fill(mine ? CYAN : WHITE);
      }
      g.circle(-0.35, 0.25, 0.3).stroke({ ...line, width: 0.13 });
    }
  }
  if (mine) g.circle(0, 0, 1.45).stroke({ width: 0.12, color: CYAN });
  return g;
}

class BodyView extends Graphics {
  seen = 0;
  pulse = 0;
  age = 0;
}

/** Views are pooled per kind, so spawning and dying never allocates for long. */
export class BodyViews extends Container {
  private readonly looks = new Map<string, GraphicsContext>();
  private readonly active = new Map<number, BodyView>();
  private readonly pools: Record<BodyKind, BodyView[]> = { drone: [], bruiser: [], crate: [] };
  private readonly kinds = new Map<number, BodyKind>();
  private frame = 0;

  /** Told about every view that goes away, with its last position. */
  constructor(private readonly onGone: (id: number, position: Vec2) => void) { super(); }

  pulse(bodyId: number, amount: number): void {
    const view = this.active.get(bodyId);
    if (view) view.pulse = Math.max(view.pulse, amount);
  }

  /** Forces the spawn animation to replay when an id is reused. */
  restart(bodyId: number): void {
    const view = this.active.get(bodyId);
    if (view) view.age = 0;
  }

  update(bodies: readonly Readonly<Body>[], tracker: MotionTracker, alpha: number, dt: number, time: number): void {
    this.frame += 1;
    for (const body of bodies) {
      const track = tracker.bodies.get(body.id);
      if (!track) continue;
      const view = this.active.get(body.id) ?? this.take(body);
      view.seen = this.frame;
      view.age += dt;
      view.pulse = Math.max(0, view.pulse - dt * 5);
      const look = lookOf(body);
      const context = this.look(body.kind, look);
      if (view.context !== context) view.context = context;
      sampleTrack(track, alpha, view.position as Vec2);

      if (body.kind === 'bruiser') {
        view.rotation = 0;
        if (body.phase === 'windup') {
          // Rears back and shakes harder until it goes.
          view.x += -body.facing * 10 * body.phaseProgress + Math.sin(time * 70) * 3 * body.phaseProgress;
        } else if (body.phase === 'stunned') {
          view.rotation = Math.sin(time * 9) * 0.12;
        }
      } else if (body.held) {
        view.rotation *= Math.exp(-14 * dt);
      } else {
        view.rotation += body.velocity.x * dt * (body.kind === 'crate' || body.owned > 0 ? 0.02 : 0);
        if (body.kind === 'crate' && Math.hypot(body.velocity.x, body.velocity.y) < 60) {
          // Come to rest on a flat side.
          const flat = Math.round(view.rotation / (Math.PI / 2)) * (Math.PI / 2);
          view.rotation += (flat - view.rotation) * (1 - Math.exp(-16 * dt));
        }
        if (body.kind === 'drone' && body.owned <= 0) {
          view.rotation *= Math.exp(-6 * dt);
          view.y += Math.sin(time * 3 + body.id) * 3;
        }
      }
      const grow = Math.min(1, view.age / 0.18);
      const size = body.radius * (0.3 + 0.7 * grow);
      const flip = body.kind === 'bruiser' && body.facing < 0 ? -1 : 1;
      view.scale.set(size * flip * (1 + view.pulse * 0.45), size * (1 - view.pulse * 0.3));
    }
    for (const [id, view] of this.active) {
      if (view.seen === this.frame) continue;
      this.onGone(id, { x: view.x, y: view.y });
      this.retire(id, view);
    }
  }

  /** A new world counts its ids from the start again, so no view may carry over. */
  reset(): void {
    for (const [id, view] of this.active) this.retire(id, view);
  }

  private retire(id: number, view: BodyView): void {
    view.visible = false;
    this.pools[this.kinds.get(id)!].push(view);
    this.active.delete(id);
    this.kinds.delete(id);
  }

  private take(body: Readonly<Body>): BodyView {
    let view = this.pools[body.kind].pop();
    if (!view) {
      view = new BodyView(this.look(body.kind, 'neutral'));
      this.addChild(view);
    }
    view.age = 0;
    view.pulse = 0;
    view.rotation = 0;
    view.visible = true;
    this.active.set(body.id, view);
    this.kinds.set(body.id, body.kind);
    return view;
  }

  private look(kind: BodyKind, look: Look): GraphicsContext {
    const key = `${kind}:${look}`;
    let context = this.looks.get(key);
    if (!context) {
      context = drawLook(kind, look);
      this.looks.set(key, context);
    }
    return context;
  }
}
