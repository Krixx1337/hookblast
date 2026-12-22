import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Outcome, Vec2 } from '@hookblast/momentum';
import { CYAN, INK, MINT, PINK, RED, WHITE, YELLOW } from '../palette';
import { SPRITE_SIZE, type SpriteName } from './atlas';
import { clamp01 } from './color';

const CONFETTI_COUNT = 72;
const CONFETTI_COLORS = [CYAN, YELLOW, MINT, PINK, WHITE] as const;

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  width: number;
  height: number;
  color: number;
}

/** Finishing flourish over the last frame: escaped = rays + confetti, died = dark iris, time-up = shutter bars. */
export class Outro extends Container {
  private readonly rayLayer = new Container();
  private readonly rays: Sprite[] = [];
  private readonly draw = new Graphics();
  private readonly confetti: ConfettiPiece[] = [];
  private kind?: Outcome;
  private age = 0;
  private seeded = false;

  constructor(textures: Record<SpriteName, Texture>) {
    super();
    for (let i = 0; i < 12; i += 1) {
      const ray = new Sprite({
        texture: textures.ray,
        anchor: { x: 0, y: 0.5 },
        tint: i % 2 === 0 ? CYAN : WHITE,
        blendMode: 'add',
        alpha: 0,
      });
      this.rays.push(ray);
      this.rayLayer.addChild(ray);
    }
    this.rayLayer.visible = false;
    this.addChild(this.rayLayer, this.draw);
  }

  get active(): Outcome | undefined {
    return this.kind;
  }

  start(kind: Outcome): void {
    this.kind = kind;
    this.age = 0;
    this.seeded = false;
    this.confetti.length = 0;
    this.rayLayer.visible = kind === 'escaped';
    this.draw.clear();
  }

  reset(): void {
    this.kind = undefined;
    this.age = 0;
    this.seeded = false;
    this.confetti.length = 0;
    this.rayLayer.visible = false;
    this.draw.clear();
  }

  update(dt: number, width: number, height: number, playerScreen: Readonly<Vec2>, lively: boolean): void {
    if (!this.kind) return;
    this.age += dt;
    this.draw.clear();

    if (this.kind === 'escaped') {
      this.updateEscaped(dt, width, height, playerScreen, lively);
    } else if (this.kind === 'died') {
      this.updateDied(width, height, playerScreen);
    } else if (this.kind === 'time-up') {
      this.updateTimeUp(width, height);
    }
  }

  private updateEscaped(dt: number, width: number, height: number, origin: Readonly<Vec2>, lively: boolean): void {
    const fadeIn = clamp01(this.age / 0.35);
    const reach = Math.hypot(width, height) * 1.1;
    this.rayLayer.visible = true;
    this.rayLayer.position.set(origin.x, origin.y);
    this.rays.forEach((ray, index) => {
      const baseAngle = (index / this.rays.length) * Math.PI * 2;
      ray.rotation = baseAngle + (lively ? this.age * 0.35 : 0);
      ray.scale.set(reach / SPRITE_SIZE, (160 + (index % 2) * 70) / SPRITE_SIZE);
      ray.alpha = fadeIn * (index % 2 === 0 ? 0.34 : 0.22);
    });

    if (!this.seeded) {
      this.seeded = true;
      for (let i = 0; i < CONFETTI_COUNT; i += 1) {
        const angle = (i / CONFETTI_COUNT) * Math.PI * 2 + (i % 7) * 0.13;
        const speed = 240 + ((i * 97) % 520);
        this.confetti.push({
          x: origin.x,
          y: origin.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 260,
          angle: i * 0.7,
          spin: (i % 2 === 0 ? 1 : -1) * (4 + (i % 5) * 1.8),
          width: 10 + (i % 4) * 3,
          height: 6 + (i % 3) * 2,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        });
      }
    }

    const drag = Math.exp(-1.2 * dt);
    for (const piece of this.confetti) {
      piece.vx *= drag;
      piece.vy = piece.vy * drag + 520 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      if (lively) piece.angle += piece.spin * dt;

      const cos = Math.cos(piece.angle);
      const sin = Math.sin(piece.angle);
      const hw = piece.width * 0.5;
      const hh = piece.height * 0.5 * (0.35 + 0.65 * Math.abs(Math.cos(piece.angle * 0.7)));
      this.draw.poly([
        piece.x - cos * hw + sin * hh, piece.y - sin * hw - cos * hh,
        piece.x + cos * hw + sin * hh, piece.y + sin * hw - cos * hh,
        piece.x + cos * hw - sin * hh, piece.y + sin * hw + cos * hh,
        piece.x - cos * hw - sin * hh, piece.y - sin * hw + cos * hh,
      ]).fill(piece.color).stroke({ width: 1.5, color: INK });
    }
  }

  private updateDied(width: number, height: number, center: Readonly<Vec2>): void {
    const maxRadius = Math.hypot(
      Math.max(center.x, width - center.x),
      Math.max(center.y, height - center.y),
    ) + 20;
    const holdRadius = 64;
    let radius: number;
    if (this.age < 0.45) {
      const t = clamp01(this.age / 0.45);
      const eased = 1 - (1 - t) ** 3;
      radius = maxRadius + (holdRadius - maxRadius) * eased;
    } else if (this.age < 0.72) {
      radius = holdRadius;
    } else {
      const t = clamp01((this.age - 0.72) / 0.28);
      radius = holdRadius * (1 - t * t);
    }

    this.draw.rect(0, 0, width, height).fill({ color: INK, alpha: 0.96 });
    if (radius > 1) {
      this.draw.circle(center.x, center.y, radius).cut();
      this.draw.circle(center.x, center.y, radius).stroke({ width: 5, color: RED, alpha: 0.85 });
    }
  }

  private updateTimeUp(width: number, height: number): void {
    const t = clamp01(this.age / 0.55);
    const eased = 1 - (1 - t) ** 3;
    const barCount = 7;
    const slotWidth = width / barCount;

    for (let i = 0; i < barCount; i += 1) {
      const stagger = clamp01((this.age - i * 0.035) / 0.4);
      const drop = (1 - (1 - stagger) ** 3) * height;
      const x = i * slotWidth;
      const barWidth = slotWidth * 0.74;
      const offset = (slotWidth - barWidth) * 0.5;
      if (drop <= 1) continue;
      this.draw.rect(x + offset, 0, barWidth, drop).fill({ color: INK, alpha: 0.94 });
      this.draw.rect(x + offset, drop - 14, barWidth, 14).fill(i % 2 === 0 ? RED : YELLOW);
      this.draw.rect(x + offset, 0, 3, drop).fill({ color: WHITE, alpha: 0.14 });
    }

    // Horizontal top/bottom shutters framing the bars.
    const shutter = height * 0.11 * eased;
    this.draw.rect(0, 0, width, shutter).fill(INK);
    this.draw.rect(0, height - shutter, width, shutter).fill(INK);
    this.draw.rect(0, shutter - 4, width, 4).fill(RED);
    this.draw.rect(0, height - shutter, width, 4).fill(RED);
  }
}
