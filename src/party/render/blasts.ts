import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { clamp01, INK, mix, WHITE } from './style';

/** Hand-drawn looking spikes: every other one is long, and no two match. */
function spikes(points: number, inner: number, wild: number): number[] {
  const shape: number[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = i / points * Math.PI + (i % 2 ? 0 : Math.sin(i * 7.3) * 0.07);
    const long = 100 * (1 - wild * (0.5 + 0.5 * Math.sin(i * 4.7)));
    const r = i % 2 ? 100 * inner : long;
    shape.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return shape;
}

const outer = new GraphicsContext().poly(spikes(14, 0.56, 0.3)).fill(WHITE).stroke({ color: INK, width: 5, join: 'round' });
const core = new GraphicsContext().poly(spikes(12, 0.5, 0.35)).fill(WHITE);
const flame = new GraphicsContext().poly(spikes(13, 0.54, 0.3)).fill(WHITE);
const slash = new GraphicsContext().poly(spikes(9, 0.3, 0.62)).fill(WHITE);
const slashEdge = new GraphicsContext().poly(spikes(9, 0.3, 0.62)).stroke({ color: WHITE, width: 15, join: 'round' });
const ring = new GraphicsContext().circle(0, 0, 100).stroke({ color: WHITE, width: 11 });
/** A sweep of white, fat in the middle and sharp at both ends. */
const swoosh = new GraphicsContext().moveTo(-86, 50).bezierCurveTo(-60, -72, 58, -86, 98, 18)
  .bezierCurveTo(52, -58, -44, -44, -86, 50).fill(WHITE);

export type BurstKind = 'blast' | 'impact';

class Burst {
  readonly view = new Container();
  private readonly shock = this.view.addChild(new Graphics(ring));
  private readonly sweeps = [0, 1].map(() => this.view.addChild(new Graphics(swoosh)));
  private readonly flare = this.view.addChild(new Graphics(outer));
  private readonly glow = this.view.addChild(new Graphics(flame));
  private readonly heart = this.view.addChild(new Graphics(core));
  private kind: BurstKind = 'blast';
  private age = 0;
  private life = 0;
  private size = 0;

  start(kind: BurstKind, at: Vec2, radius: number, color: number, life: number, glare: number): void {
    const { view, flare, glow, heart, shock, sweeps } = this;
    const impact = kind === 'impact';
    view.position.set(at.x, at.y);
    view.visible = true;
    flare.context = impact ? slashEdge : outer;
    heart.context = impact ? slash : core;
    flare.tint = shock.tint = color;
    flare.rotation = Math.random() * 6;
    heart.rotation = impact ? flare.rotation : flare.rotation + 0.2;
    glow.visible = !impact;
    glow.tint = mix(color, 0xfff27a, 0.72);
    glow.rotation = flare.rotation + 0.1;
    flare.alpha = glow.alpha = heart.alpha = glare;
    sweeps.forEach((s, i) => { s.rotation = flare.rotation + i * Math.PI + 0.4; });
    Object.assign(this, { kind, life, age: 0, size: radius / 100 });
    this.advance(0);
  }

  advance(dt: number): boolean {
    this.age += dt;
    const t = this.age / this.life;
    if (t >= 1) return this.view.visible = false;
    const { size, flare, glow, heart, shock, sweeps } = this;
    const grow = 1 - (1 - t) ** 4;
    const gone = clamp01((t - 0.3) / 0.6) ** 1.6;
    // The ring stops at the true radius, so what you see is what hits you.
    shock.scale.set(size * (0.3 + 0.7 * grow));
    shock.alpha = 1 - t * t;
    if (this.kind === 'impact') {
      shock.visible = false;
      const pop = size * (0.65 + 0.35 * grow) * (1 - gone);
      flare.scale.set(pop);
      heart.scale.set(pop);
    } else {
      shock.visible = true;
      flare.scale.set(size * (0.62 + 0.36 * grow) * (1 - gone));
      glow.scale.set(size * 0.8 * (1 - clamp01((t - 0.22) / 0.62) ** 1.5));
      heart.scale.set(size * 0.66 * (1 - clamp01((t - 0.12) / 0.6) ** 1.5));
    }
    sweeps.forEach((s, i) => {
      s.scale.set(size * (0.7 + 0.5 * grow));
      s.rotation += dt * 5 * (1 - t);
      s.alpha = (1 - t) * (i ? 0.7 : 0.9);
    });
    return true;
  }
}

export class Blasts {
  readonly view = new Container();
  private live: Burst[] = [];
  private spare: Burst[] = [];

  add(kind: BurstKind, at: Vec2, radius: number, color: number, life: number, glare: number): void {
    const burst = this.spare.pop() ?? new Burst();
    this.view.addChild(burst.view);
    burst.start(kind, at, radius, color, life, glare);
    this.live.push(burst);
  }

  advance(dt: number): void {
    this.live = this.live.filter(b => b.advance(dt) || (this.spare.push(b), false));
  }
}
