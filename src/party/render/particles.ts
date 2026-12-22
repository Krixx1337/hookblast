import { Container, Sprite, type Texture } from 'pixi.js';
import type { Speck } from './textures';

const LIMIT = 520;

export interface Spark {
  look: Speck;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  /** Seconds. */
  life: number;
  /** Pixels across, at the start and the end. */
  size: number;
  end?: number;
  /** Length relative to width, for streaks. */
  long?: number;
  color: number;
  alpha?: number;
  gravity?: number;
  /** Speed lost per second, as a rate. */
  drag?: number;
  angle?: number;
  spin?: number;
  /** Point along the direction of travel. */
  follow?: boolean;
}

interface Live extends Required<Spark> {
  sprite: Sprite;
  age: number;
}

/** Fades only near the end of life, so specks stay crisp. */
export function fade(age: number, life: number): number {
  return Math.min(1, Math.max(0, (life - age) / (life * 0.35)));
}

export class Particles {
  readonly view = new Container();
  private live: Live[] = [];
  private spare: Live[] = [];

  constructor(private readonly textures: Record<Speck, Texture>) {}

  get count(): number {
    return this.live.length;
  }

  add(spark: Spark): void {
    // When full, drop the new one: old pieces vanishing in mid-air is more noticeable.
    if (this.live.length >= LIMIT) return;
    let p = this.spare.pop();
    if (!p) {
      const sprite = new Sprite();
      sprite.anchor.set(0.5);
      p = { ...defaults, ...spark, sprite, age: 0 };
      this.view.addChild(sprite);
    } else Object.assign(p, defaults, spark, { age: 0 });
    if (spark.end === undefined) p.end = spark.size;
    if (p.follow) p.angle = Math.atan2(p.vy, p.vx);
    p.sprite.texture = this.textures[p.look];
    p.sprite.tint = p.color;
    p.sprite.visible = true;
    this.place(p);
    this.live.push(p);
  }

  advance(dt: number): void {
    let kept = 0;
    for (const p of this.live) {
      p.age += dt;
      if (p.age >= p.life) {
        p.sprite.visible = false;
        this.spare.push(p);
        continue;
      }
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle = p.follow ? Math.atan2(p.vy, p.vx) : p.angle + p.spin * dt;
      this.place(p);
      this.live[kept++] = p;
    }
    this.live.length = kept;
  }

  clear(): void {
    for (const p of this.live) p.sprite.visible = false;
    this.spare.push(...this.live);
    this.live = [];
  }

  private place(p: Live): void {
    const size = (p.size + (p.end - p.size) * (p.age / p.life)) / 64;
    p.sprite.position.set(p.x, p.y);
    p.sprite.rotation = p.angle;
    p.sprite.scale.set(size * p.long, size);
    p.sprite.alpha = p.alpha * fade(p.age, p.life);
  }
}

const defaults: Required<Omit<Spark, 'look' | 'x' | 'y' | 'life' | 'size' | 'color'>> = {
  vx: 0, vy: 0, end: 0, long: 1, alpha: 1, gravity: 0, drag: 0, angle: 0, spin: 0, follow: false,
};
