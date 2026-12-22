import { Container, FillGradient, Graphics, GraphicsContext, Particle, ParticleContainer, Sprite, type Texture } from 'pixi.js';
import type { Vec2 } from '@hookblast/momentum';
import type { Size } from '../camera';
import { SPRITE_SIZE, type SpriteName } from './atlas';
import { hash, mix } from './color';
import { drawGear, PROPS, type PropColors } from './props';
import type { Mote, Prop, Theme } from './themes';

/** World px after which a layer repeats sideways. */
const REPEAT = 3000;
const COPIES = 3;
const VIEW_HEIGHT = 1012;
const MOTES = 70;

interface Gear { view: Graphics; speed: number }

class Layer extends Container {
  private readonly copies: Container[] = [];
  private readonly gears: Gear[] = [];
  private readonly contexts: GraphicsContext[] = [];

  constructor(readonly depth: number, draw: (g: GraphicsContext) => void, gears: readonly { x: number; y: number; radius: number; speed: number }[], colors: PropColors) {
    super();
    const art = new GraphicsContext();
    draw(art);
    const gearArt = gears.map(({ radius }) => {
      const context = new GraphicsContext();
      drawGear(context, 0, 0, radius, colors.ink, colors.gap);
      return context;
    });
    this.contexts.push(art, ...gearArt);
    for (let copy = 0; copy < COPIES; copy += 1) {
      const holder = new Container();
      gears.forEach(({ x, y, speed }, index) => {
        const view = new Graphics(gearArt[index]);
        view.position.set(x, y);
        holder.addChild(view);
        this.gears.push({ view, speed });
      });
      holder.addChild(new Graphics(art));
      this.addChild(holder);
      this.copies.push(holder);
    }
  }

  /** `x` and `y` are how far the view has moved in this layer. */
  place(x: number, y: number, viewWidth: number, time: number): void {
    this.y = y;
    const first = Math.floor((x - viewWidth / 2) / REPEAT);
    this.copies.forEach((copy, index) => {
      copy.x = (first + index) * REPEAT - x;
      copy.visible = copy.x < viewWidth / 2 && copy.x + REPEAT > -viewWidth / 2;
    });
    for (const { view, speed } of this.gears) view.rotation = time * speed;
  }

  override destroy(): void {
    super.destroy({ children: true });
    for (const context of this.contexts) context.destroy();
  }
}

/** Sky and scenery. Lives in its own space: world px, with 0,0 in the middle of the view. */
export class Backdrop extends Container {
  private readonly sky = new Graphics();
  private readonly gradient: FillGradient;
  private readonly sun: Container;
  private readonly rays: Sprite[] = [];
  private readonly layers: Layer[] = [];
  private readonly motes: Particle[] = [];
  private readonly moteLayer: ParticleContainer;
  private readonly moteKind: Mote;

  constructor(theme: Theme, private readonly level: Readonly<Size>, textures: Record<SpriteName, Texture>, seed = 1) {
    super();
    this.gradient = new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
      colorStops: [{ offset: 0, color: theme.sky[0] }, { offset: 0.5, color: theme.sky[1] }, { offset: 1, color: theme.sky[2] }],
    });
    this.sky.rect(-0.5, -0.5, 1, 1).fill(this.gradient);
    this.sun = this.drawSun(theme, textures);
    this.addChild(this.sky, this.sun);
    const sets = [
      { props: theme.far, depth: 0.1, shade: 0.24, size: 780, count: 4, gears: 2 },
      { props: theme.middle, depth: 0.22, shade: 0.5, size: 620, count: 5, gears: 2 },
    ];
    let behind = mix(theme.sky[1], theme.sky[2], 0.45);
    sets.forEach(({ props, depth, shade, size, count, gears }, index) => {
      const ink = mix(mix(theme.sky[1], theme.sky[2], 0.3), theme.shade, shade);
      this.addLayer(props, { ink, gap: mix(ink, behind, 0.55), light: theme.sun }, depth, size, count, gears, seed + index * 31);
      behind = ink;
    });
    const near = mix(theme.sky[1], theme.shade, 0.72);
    this.addHanging(theme.near, { ink: near, gap: behind, light: theme.sun }, 0.38, seed + 97);

    this.moteKind = theme.mote;
    this.moteLayer = new ParticleContainer({ texture: textures.dot, dynamicProperties: { position: true, color: true } });
    const colors: Record<Mote, readonly number[]> = {
      dust: [theme.sun], ember: [0xffc48a, 0xff9d6b], snow: [0xffffff], bubble: [theme.sun], spark: [theme.sun, theme.accent],
    };
    for (let i = 0; i < MOTES; i += 1) {
      const size = 3 + hash(i, 4) * 6;
      const mote = new Particle({
        texture: theme.mote === 'bubble' ? textures.ring : theme.mote === 'spark' ? textures.star : textures.dot,
        anchorX: 0.5, anchorY: 0.5, scaleX: size / SPRITE_SIZE * (theme.mote === 'bubble' ? 2.2 : 1), scaleY: size / SPRITE_SIZE * (theme.mote === 'bubble' ? 2.2 : 1),
        tint: colors[theme.mote][i % colors[theme.mote].length], alpha: 0.5,
      });
      this.motes.push(mote);
      this.moteLayer.addParticle(mote);
    }
    this.addChild(this.moteLayer);
  }

  update(camera: Readonly<Vec2>, view: Readonly<Size>, time: number): void {
    this.sky.scale.set(view.width + 60, view.height + 60);
    const offX = camera.x - this.level.width / 2;
    const offY = camera.y - this.level.height / 2;
    this.sun.position.set(320 - offX * 0.04, 40 - offY * 0.05);
    this.rays.forEach((ray, index) => { ray.rotation = index * (Math.PI * 2 / this.rays.length) + time * 0.02; });
    for (const layer of this.layers) layer.place(camera.x * layer.depth, -offY * layer.depth, view.width, time);
    this.moveMotes(camera, view, time);
  }

  private moveMotes(camera: Readonly<Vec2>, view: Readonly<Size>, time: number): void {
    const drift = { dust: [8, -4], ember: [14, -60], snow: [-22, 55], bubble: [0, -45], spark: [0, -12] }[this.moteKind];
    const width = view.width + 80;
    const height = view.height + 80;
    const wrap = (value: number, size: number) => value - Math.floor(value / size) * size - size / 2;
    this.motes.forEach((mote, index) => {
      const depth = 0.35 + hash(index, 1) * 0.4;
      const pace = 0.5 + hash(index, 2);
      mote.x = wrap(hash(index, 3) * width + time * drift[0] * pace - camera.x * depth + Math.sin(time * 0.7 + index) * 20, width);
      mote.y = wrap(hash(index, 5) * height + time * drift[1] * pace - camera.y * depth, height);
      mote.alpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(time * 1.3 + index * 2));
    });
  }

  private drawSun(theme: Theme, textures: Record<SpriteName, Texture>): Container {
    const sun = new Container();
    const halo = new Sprite({ texture: textures.soft, anchor: 0.5, tint: theme.sun, alpha: 0.55, scale: 1500 / SPRITE_SIZE });
    const color = mix(theme.sky[2], theme.sun, 0.6);
    const rays = new Container();
    for (let i = 0; i < 10; i += 1) {
      const ray = new Sprite({ texture: textures.ray, anchor: { x: 0, y: 0.5 }, tint: theme.sun, alpha: 0.13 });
      ray.scale.set(1500 / SPRITE_SIZE, 420 / SPRITE_SIZE);
      this.rays.push(ray);
      rays.addChild(ray);
    }
    sun.addChild(rays, halo, new Graphics().circle(0, 0, 250).fill({ color, alpha: 0.9 }).circle(0, 0, 205).fill(theme.sun));
    return sun;
  }

  /** Layers are as tall as the level makes them travel, so scenery never runs out. */
  private addLayer(props: readonly Prop[], colors: PropColors, depth: number, size: number, count: number, gearCount: number, seed: number): void {
    const bottom = (VIEW_HEIGHT + this.level.height * depth) / 2;
    const random = seeded(seed);
    const gears = Array.from({ length: gearCount }, (_, index) => {
      const radius = size * (0.22 + random() * 0.2);
      return {
        x: REPEAT * ((index + 0.3 + random() * 0.4) / gearCount), y: -bottom + size * (0.1 + random() * 0.5) + index * 60, radius,
        speed: (index % 2 ? -1 : 1) * 30 / radius,
      };
    });
    const layer = new Layer(depth, (g) => {
      // A ragged floor of machinery, so nothing floats.
      for (let x = 0; x < REPEAT;) {
        const width = Math.min(REPEAT - x, 90 + random() * 220);
        g.rect(x, bottom - size * (0.08 + random() * 0.16), width + 1, 900);
        x += width;
      }
      g.fill(colors.ink);
      for (let i = 0; i < count; i += 1) {
        const prop = props[i % props.length];
        const x = REPEAT * ((i + 0.25 + random() * 0.5) / count);
        const high = size * (0.75 + random() * 0.4);
        // Drawn twice near a seam, so it carries on across it.
                PROPS[prop](g, x, bottom - size * 0.05, high, colors, seeded(seed + i * 7));
        PROPS[prop](g, x < REPEAT / 2 ? x + REPEAT : x - REPEAT, bottom - size * 0.05, high, colors, seeded(seed + i * 7));
      }
    }, gears, colors);
    this.layers.push(layer);
    this.addChild(layer);
  }

  private addHanging(props: readonly Prop[], colors: PropColors, depth: number, seed: number): void {
    const top = -(VIEW_HEIGHT + this.level.height * depth) / 2 - 20;
    const random = seeded(seed);
    const layer = new Layer(depth, (g) => {
      for (let i = 0; i < 6; i += 1) {
        const x = REPEAT * ((i + 0.3 + random() * 0.4) / 6);
        const prop = props[i % props.length];
        const drop = 220 + random() * 380;
        if (prop === 'pipes') g.rect(x - 160, top, 320, 60 + random() * 90).rect(x - 60, top, 42, drop).rect(x + 20, top, 42, drop * 0.7).fill(colors.ink);
        else PROPS[prop](g, x, top, drop, colors, random);
      }
    }, [], colors);
    this.layers.push(layer);
    this.addChild(layer);
  }

  override destroy(): void {
    for (const layer of this.layers) layer.destroy();
    super.destroy({ children: true });
    this.gradient.destroy();
  }
}

function seeded(seed: number): () => number {
  let step = 0;
  return () => hash(seed, step += 1, 13);
}
