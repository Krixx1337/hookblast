import { Container, Particle, ParticleContainer, type Texture } from 'pixi.js';
import { TILE_SIZE, type Vec2 } from '@hookblast/momentum';
import { SPRITE_SIZE, type SpriteName } from './atlas';

export interface Burst {
  /** One is picked at random for each particle. */
  sprites: readonly SpriteName[];
  colors: readonly number[];
  count: number;
  /** World px across at birth and at death. */
  size: readonly [number, number];
  speed: readonly [number, number];
  life: readonly [number, number];
  alpha?: readonly [number, number];
  /** Radians. Without it, particles go everywhere. */
  angle?: number;
  spread?: number;
  /** Added to every particle's velocity. */
  carry?: Readonly<Vec2>;
  gravity?: number;
  /** Speed lost per second, as a rate. */
  drag?: number;
  /** Radians per second at most, either way. */
  spin?: number;
  /** Random offset from the start point. */
  scatter?: number;
  /** Points along its flight instead of tumbling. */
  stretch?: number;
  /** Bounces off solid tiles. */
  solid?: boolean;
  glow?: boolean;
}

/** What particles bounce off. */
export interface SolidMap {
  solidAt(x: number, y: number): boolean;
}

class Mote extends Particle {
  vx = 0;
  vy = 0;
  spin = 0;
  age = 0;
  life = 1;
  gravity = 0;
  drag = 0;
  from = 1;
  to = 1;
  alphaFrom = 1;
  alphaTo = 0;
  stretch = 0;
  solid = false;
}

const EVERYTHING = { vertex: true, position: true, rotation: true, uvs: true, color: true };
const REST_SPEED = 40;

/** One draw call. At the cap the oldest particles give way, so the newest hit always shows. */
export class ParticleLayer extends ParticleContainer<Mote> {
  private readonly spare: Mote[] = [];
  private next = 0;

  constructor(texture: Texture, private readonly cap: number) {
    super({ dynamicProperties: EVERYTHING, texture });
  }

  get active(): number { return this.particleChildren.length; }

  spawn(texture: Texture): Mote {
    const { particleChildren: live } = this;
    if (live.length >= this.cap) {
      this.next = (this.next + 1) % live.length;
      return reset(live[this.next], texture);
    }
    const mote = this.spare.pop() ?? new Mote({ texture, anchorX: 0.5, anchorY: 0.5 });
    live.push(mote);
    return reset(mote, texture);
  }

  step(dt: number, map?: SolidMap): void {
    const { particleChildren: live } = this;
    for (let i = live.length - 1; i >= 0; i -= 1) {
      const p = live[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.spare.push(p);
        live[i] = live[live.length - 1];
        live.pop();
        continue;
      }
      if (p.drag > 0) {
        const keep = Math.exp(-p.drag * dt);
        p.vx *= keep;
        p.vy *= keep;
      }
      p.vy += p.gravity * dt;
      if (p.solid && map) this.bounce(p, dt, map);
      else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      const t = p.age / p.life;
      const size = (p.from + (p.to - p.from) * t) / SPRITE_SIZE;
      p.alpha = p.alphaFrom + (p.alphaTo - p.alphaFrom) * t;
      if (p.stretch > 0) {
        p.rotation = Math.atan2(p.vy, p.vx);
        p.scaleX = size * (1 + Math.hypot(p.vx, p.vy) * p.stretch);
        p.scaleY = size;
      } else {
        p.rotation += p.spin * dt;
        p.scaleX = p.scaleY = size;
      }
    }
    this.update();
  }

  private bounce(p: Mote, dt: number, map: SolidMap): void {
    const x = p.x + p.vx * dt;
    const y = p.y + p.vy * dt;
    // Born inside a wall, or a wall it can't leave: fly free rather than jitter.
    if (map.solidAt(p.x, p.y)) {
      p.x = x;
      p.y = y;
      return;
    }
    if (map.solidAt(x, p.y)) {
      p.vx *= -0.45;
      p.spin *= -0.7;
    } else p.x = x;
    if (map.solidAt(p.x, y)) {
      p.vy = Math.abs(p.vy) < REST_SPEED ? 0 : p.vy * -0.42;
      p.vx *= 0.75;
      p.spin *= 0.6;
    } else p.y = y;
  }

  clear(): void {
    this.spare.push(...this.particleChildren);
    this.particleChildren.length = 0;
    this.next = 0;
    this.update();
  }
}

function reset(p: Mote, texture: Texture): Mote {
  p.texture = texture;
  p.age = 0;
  p.spin = p.gravity = p.drag = p.stretch = 0;
  p.solid = false;
  p.rotation = 0;
  return p;
}

const between = ([low, high]: readonly [number, number]): number => low + Math.random() * (high - low);

/** Debris and dust below, light on top. */
export class Particles {
  readonly solid: ParticleLayer;
  readonly glow: ParticleLayer;
  map?: SolidMap;

  constructor(private readonly textures: Record<SpriteName, Texture>, caps = { solid: 900, glow: 500 }) {
    this.solid = new ParticleLayer(textures.dot, caps.solid);
    this.glow = new ParticleLayer(textures.dot, caps.glow);
    this.glow.blendMode = 'add';
  }

  addTo(parent: Container): void { parent.addChild(this.solid, this.glow); }

  burst(at: Readonly<Vec2>, options: Burst): void {
    const { sprites, colors, carry, scatter = 0, spin = 0, alpha = [1, 1] } = options;
    const layer = options.glow ? this.glow : this.solid;
    for (let i = 0; i < options.count; i += 1) {
      const p = layer.spawn(this.textures[sprites[(Math.random() * sprites.length) | 0]]);
      const angle = options.angle === undefined
        ? Math.random() * Math.PI * 2
        : options.angle + (Math.random() - 0.5) * (options.spread ?? Math.PI * 2);
      const speed = between(options.speed);
      p.x = at.x + (Math.random() - 0.5) * scatter;
      p.y = at.y + (Math.random() - 0.5) * scatter;
      p.vx = Math.cos(angle) * speed + (carry?.x ?? 0);
      p.vy = Math.sin(angle) * speed + (carry?.y ?? 0);
      p.tint = colors[(Math.random() * colors.length) | 0];
      p.life = between(options.life);
      const grow = 0.7 + Math.random() * 0.6;
      p.from = options.size[0] * grow;
      p.to = options.size[1] * grow;
      p.alphaFrom = alpha[0];
      p.alphaTo = alpha[1];
      p.gravity = options.gravity ?? 0;
      p.drag = options.drag ?? 0;
      p.stretch = options.stretch ?? 0;
      p.solid = options.solid ?? false;
      if (spin > 0) {
        p.rotation = Math.random() * Math.PI * 2;
        p.spin = (Math.random() - 0.5) * 2 * spin;
      }
      // Drawn before the first step, so it needs a size right away.
      p.scaleX = p.scaleY = p.from / SPRITE_SIZE;
      p.alpha = p.alphaFrom;
      if (p.stretch > 0) p.rotation = angle;
    }
  }

  step(dt: number): void {
    this.solid.step(dt, this.map);
    this.glow.step(dt);
  }

  clear(): void {
    this.solid.clear();
    this.glow.clear();
  }
}

export const tileAt = (value: number): number => Math.floor(value / TILE_SIZE);
