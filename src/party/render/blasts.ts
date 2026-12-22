import type { Vec2 } from '@hookblast/physics';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { clamp01, WHITE } from './style';

const spikes = (points: number, inner: number) => new GraphicsContext().star(0, 0, points, 100, 100 * inner, 0.2).fill(WHITE);
const outer = spikes(13, 0.52);
const core = spikes(11, 0.42);
const ring = new GraphicsContext().circle(0, 0, 100).stroke({ color: WHITE, width: 7 });

class Burst {
  readonly view = new Container();
  private readonly shock = this.view.addChild(new Graphics(ring));
  private readonly flare = this.view.addChild(new Graphics(outer));
  private readonly heart = this.view.addChild(new Graphics(core));
  private age = 0;
  private life = 0;
  private radius = 0;
  private glare = 1;

  start(at: Vec2, radius: number, color: number, life: number, glare: number): void {
    this.view.position.set(at.x, at.y);
    this.view.visible = true;
    this.flare.rotation = Math.random() * 6;
    this.heart.rotation = Math.random() * 6;
    this.flare.tint = this.shock.tint = color;
    this.radius = radius / 100;
    this.age = 0;
    this.life = life;
    this.glare = glare;
    this.advance(0);
  }

  advance(dt: number): boolean {
    this.age += dt;
    const t = this.age / this.life;
    if (t >= 1) return this.view.visible = false;
    const { radius, flare, heart, shock } = this;
    // The ring ends at the true blast radius. The star stays inside it.
    const grow = 1 - (1 - t) ** 3;
    shock.scale.set(radius * (0.35 + 0.65 * grow));
    shock.alpha = 1 - t * t;
    flare.scale.set(radius * (0.5 + 0.35 * grow) * (1 - clamp01((t - 0.45) / 0.55) ** 2));
    heart.scale.set(radius * 0.68 * (1 - clamp01((t - 0.3) / 0.6) ** 2));
    flare.alpha = 0.95 * this.glare;
    heart.alpha = this.glare;
    return true;
  }
}

export class Blasts {
  readonly view = new Container();
  private live: Burst[] = [];
  private spare: Burst[] = [];

  add(at: Vec2, radius: number, color: number, life: number, glare: number): void {
    const burst = this.spare.pop() ?? new Burst();
    this.view.addChild(burst.view);
    burst.start(at, radius, color, life, glare);
    this.live.push(burst);
  }

  advance(dt: number): void {
    this.live = this.live.filter(b => b.advance(dt) || (this.spare.push(b), false));
  }

  clear(): void {
    for (const b of this.live) b.view.visible = false;
    this.spare.push(...this.live);
    this.live = [];
  }
}
