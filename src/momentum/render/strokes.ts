import type { Graphics } from 'pixi.js';
import type { Vec2 } from '@hookblast/momentum';
import { WHITE, YELLOW } from '../palette';
import type { WeaponLook } from '../weapons';

const MAX_RINGS = 40;
/** Enough for a full shotgun blast on top of steady gatling fire. */
const MAX_LINES = 48;

interface Ring {
  x: number; y: number;
  from: number; to: number;
  color: number; width: number; alpha: number;
  age: number; life: number;
  fill: boolean;
}

interface Line {
  points: number[];
  color: number; width: number;
  age: number; life: number;
  /** Visible share of the path for bullets. 1 shows all of it, fading. */
  streak: number;
}

/** Short-lived rings, tracers and lightning. Fixed-size rings of slots: the oldest gives way. */
export class Strokes {
  private readonly rings: Ring[] = [];
  private nextRing = 0;
  private readonly lines: Line[] = [];
  private nextLine = 0;

  get active(): { rings: number; lines: number } {
    return {
      rings: this.rings.filter(({ age, life }) => age < life).length,
      lines: this.lines.filter(({ age, life }) => age < life).length,
    };
  }

  clear(): void {
    this.rings.length = this.lines.length = 0;
    this.nextRing = this.nextLine = 0;
  }

  ring(at: Readonly<Vec2>, color: number, from: number, to: number, life: number, width: number): void {
    this.addRing({ x: at.x, y: at.y, from, to, color, width, alpha: 1, age: 0, life, fill: false });
  }

  disc(at: Readonly<Vec2>, color: number, from: number, to: number, life: number, alpha = 0.8): void {
    this.addRing({ x: at.x, y: at.y, from, to, color, width: 0, alpha, age: 0, life, fill: true });
  }

  private addRing(ring: Ring): void {
    this.rings[this.nextRing] = ring;
    this.nextRing = (this.nextRing + 1) % MAX_RINGS;
  }

  tracer(from: Readonly<Vec2>, to: Readonly<Vec2>, { width, life, streak }: WeaponLook['tracer']): void {
    // Start at the muzzle, unless the target is closer than that.
    const skip = Math.min(0.9, 34 / (Math.hypot(to.x - from.x, to.y - from.y) || 1));
    this.addLine({
      points: [from.x + (to.x - from.x) * skip, from.y + (to.y - from.y) * skip, to.x, to.y], color: YELLOW, width, life, streak, age: 0,
    });
  }

  /** A jagged line that forks once. */
  lightning(from: Readonly<Vec2>, to: Readonly<Vec2>, color: number): void {
    const bolt = (endX: number, endY: number, width: number, life: number) => {
      const length = Math.hypot(endX - from.x, endY - from.y) || 1;
      const steps = Math.max(2, Math.round(length / 34));
      const points = [from.x, from.y];
      for (let i = 1; i < steps; i += 1) {
        const off = (Math.random() - 0.5) * 38;
        points.push(from.x + (endX - from.x) * (i / steps) - ((endY - from.y) / length) * off, from.y + (endY - from.y) * (i / steps) + ((endX - from.x) / length) * off);
      }
      points.push(endX, endY);
      this.addLine({ points, color, width, age: 0, life, streak: 1 });
    };
    bolt(to.x, to.y, 7, 0.26);
    bolt((from.x + to.x) / 2 + (Math.random() - 0.5) * 120, (from.y + to.y) / 2 + (Math.random() - 0.5) * 120, 3.5, 0.16);
  }

  beam(from: Readonly<Vec2>, to: Readonly<Vec2>, color: number, width: number, life: number): void {
    this.addLine({ points: [from.x, from.y, to.x, to.y], color, width, age: 0, life, streak: 1 });
  }

  private addLine(line: Line): void {
    this.lines[this.nextLine] = line;
    this.nextLine = (this.nextLine + 1) % MAX_LINES;
  }

  /** Fills go under the player and bodies, so a blast never hides them. Outlines go on top. */
  draw(under: Graphics, over: Graphics, dt: number): void {
    for (const ring of this.rings) {
      ring.age += dt;
      if (ring.age >= ring.life) continue;
      const t = ring.age / ring.life;
      const eased = 1 - (1 - t) ** 3;
      const g = ring.fill ? under : over;
      g.circle(ring.x, ring.y, ring.from + (ring.to - ring.from) * eased);
      if (ring.fill) g.fill({ color: ring.color, alpha: ring.alpha * (1 - t) });
      else g.stroke({ width: ring.width * (1 - t) + 1, color: ring.color, alpha: 1 - t });
    }
    for (const line of this.lines) {
      line.age += dt;
      if (line.age >= line.life) continue;
      const t = line.age / line.life;
      const { points } = line;
      if (line.streak < 1) {
        const head = Math.min(1, t + line.streak);
        const [x, y, toX, toY] = points;
        over.moveTo(x + (toX - x) * t, y + (toY - y) * t).lineTo(x + (toX - x) * head, y + (toY - y) * head)
          .stroke({ width: line.width, color: line.color, alpha: 1 - t * 0.5, cap: 'round' });
        continue;
      }
      for (const [scale, color] of [[1, line.color], [0.4, WHITE]]) {
        over.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2) over.lineTo(points[i], points[i + 1]);
        over.stroke({ width: line.width * scale * (1 - t * 0.7), color, alpha: 1 - t, cap: 'round', join: 'round' });
      }
    }
  }
}
