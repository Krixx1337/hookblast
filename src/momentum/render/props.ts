import type { GraphicsContext } from 'pixi.js';
import type { Prop } from './themes';

/** `ink` is the silhouette, `gap` the colour of what's behind it, for holes and seams. */
export interface PropColors { ink: number; gap: number; light: number }

type DrawProp = (g: GraphicsContext, x: number, floor: number, size: number, colors: PropColors, random: () => number) => void;

export function drawGear(g: GraphicsContext, x: number, y: number, radius: number, ink: number, gap: number): void {
  const teeth = Math.max(8, Math.round(radius / 22));
  const points: number[] = [];
  for (let i = 0; i < teeth; i += 1) {
    for (const [at, reach] of [[-0.3, 0.86], [-0.2, 1], [0.2, 1], [0.3, 0.86]]) {
      const angle = ((i + at) / teeth) * Math.PI * 2;
      points.push(x + Math.cos(angle) * radius * reach, y + Math.sin(angle) * radius * reach);
    }
  }
  g.poly(points).fill(ink);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    g.circle(x + Math.cos(angle) * radius * 0.5, y + Math.sin(angle) * radius * 0.5, radius * 0.17);
  }
  g.circle(x, y, radius * 0.13).fill(gap);
}

/** Scenery stands on `floor` and reaches up `size`. Big shapes and few details: it's a poster. */
export const PROPS: Readonly<Record<Prop, DrawProp>> = {
  // The turning ones are added on their own; this is a half-sunk still one.
  gear(g, x, floor, size, { ink, gap }) { drawGear(g, x, floor - size * 0.15, size * 0.62, ink, gap); },
  door(g, x, floor, size, { ink, gap }) {
    const r = size * 0.52;
    const y = floor - r * 1.05;
    g.rect(x - r * 1.35, y - r * 0.25, r * 2.7, r * 1.6).circle(x, y, r).fill(ink);
    g.circle(x, y, r * 0.84).stroke({ width: r * 0.05, color: gap });
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      g.circle(x + Math.cos(angle) * r * 0.7, y + Math.sin(angle) * r * 0.7, r * 0.045);
    }
    g.fill(gap);
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 6) * Math.PI * 2 + 0.3;
      g.moveTo(x - Math.cos(angle) * r * 0.46, y - Math.sin(angle) * r * 0.46).lineTo(x + Math.cos(angle) * r * 0.46, y + Math.sin(angle) * r * 0.46);
    }
    g.circle(x, y, r * 0.3).stroke({ width: r * 0.07, color: gap, cap: 'round' });
  },
  pipes(g, x, floor, size, { ink, gap }, random) {
    const width = size * 0.12;
    for (let i = 0; i < 3; i += 1) {
      const at = x + (i - 1) * width * 1.9;
      const top = floor - size * (0.55 + random() * 0.45);
      const way = random() < 0.5 ? -1 : 1;
      g.moveTo(at, floor + 40).lineTo(at, top + width * 2).quadraticCurveTo(at, top, at + way * width * 2, top).lineTo(at + way * size * 0.6, top)
        .stroke({ width, color: ink });
      for (const y of [0.25, 0.7]) g.rect(at - width * 0.72, floor - size * y * 0.6, width * 1.44, width * 0.45);
      g.fill(ink);
    }
    g.rect(x - width * 0.12, floor - size * 0.4, width * 0.24, size * 0.2).fill(gap);
  },
  truss(g, x, floor, size, { ink }) {
    const width = size * 0.2;
    g.rect(x - width, floor - size, 14, size + 40).rect(x + width - 14, floor - size, 14, size + 40);
    g.rect(x - width * 2.2, floor - size, width * 4.4, 26).fill(ink);
    for (let y = floor - size; y < floor; y += width * 1.4) {
      g.moveTo(x - width + 7, y).lineTo(x + width - 7, y + width * 1.4).moveTo(x + width - 7, y).lineTo(x - width + 7, y + width * 1.4);
    }
    g.stroke({ width: 8, color: ink });
  },
  crane(g, x, floor, size, { ink, gap }) {
    const top = floor - size;
    g.rect(x - 22, top, 44, size + 40).rect(x - size * 0.25, top + size * 0.08, size * 0.95, 34).rect(x - size * 0.3, top + size * 0.05, size * 0.14, 90).fill(ink);
    g.poly([x - 30, top + size * 0.08, x + 6, top - size * 0.1, x + 30, top + size * 0.08]).fill(ink);
    g.moveTo(x, top - size * 0.08).lineTo(x + size * 0.68, top + size * 0.1).moveTo(x, top - size * 0.08).lineTo(x - size * 0.24, top + size * 0.09)
      .moveTo(x + size * 0.55, top + size * 0.1).lineTo(x + size * 0.55, top + size * 0.42).stroke({ width: 6, color: ink });
    const hook = x + size * 0.55;
    const y = top + size * 0.42;
    g.rect(hook - 60, y, 120, 90).fill(ink).rect(hook - 46, y + 14, 92, 10).rect(hook - 46, y + 64, 92, 10).fill(gap);
    g.rect(x - 14, top + size * 0.16, 28, 40).fill(gap);
  },
  stack(g, x, floor, size, { ink, gap }, random) {
    for (let i = 0; i < 3; i += 1) {
      const at = x + (i - 1) * size * 0.27;
      const height = size * (0.6 + random() * 0.4);
      const half = size * 0.09;
      g.poly([at - half * 1.3, floor + 40, at - half, floor - height, at + half, floor - height, at + half * 1.3, floor + 40]);
      g.rect(at - half * 1.2, floor - height - 10, half * 2.4, 26).fill(ink);
      g.rect(at - half * 0.95, floor - height * 0.82, half * 1.9, 14).rect(at - half * 0.98, floor - height * 0.74, half * 1.96, 14).fill(gap);
    }
  },
  crystal(g, x, floor, size, { ink, light }, random) {
    for (let i = 0; i < 5; i += 1) {
      const lean = (i - 2) * 0.24 + (random() - 0.5) * 0.1;
      const height = size * (1 - Math.abs(i - 2) * 0.2) * (0.75 + random() * 0.3);
      const half = size * 0.09;
      const at = x + (i - 2) * half * 1.5;
      const tipX = at + Math.sin(lean) * height;
      const tipY = floor - Math.cos(lean) * height;
      const shoulderX = at + Math.sin(lean) * height * 0.8;
      const shoulderY = floor - Math.cos(lean) * height * 0.8;
      g.poly([at - half, floor + 40, shoulderX - half, shoulderY, tipX, tipY, shoulderX + half, shoulderY, at + half, floor + 40]).fill(ink);
      g.poly([shoulderX + half * 0.1, shoulderY + 14, tipX, tipY, shoulderX + half, shoulderY, at + half, floor + 40, at + half * 0.3, floor + 40]).fill({ color: light, alpha: 0.16 });
    }
  },
  tank(g, x, floor, size, { ink, gap }) {
    const half = size * 0.3;
    const height = size * 0.8;
    g.roundRect(x - half, floor - height, half * 2, height + 80, half * 0.7).rect(x - half * 1.15, floor - height * 0.6, half * 2.3, 18)
      .rect(x - half * 1.15, floor - height * 0.2, half * 2.3, 18).rect(x - half * 0.12, floor - height - 60, half * 0.24, 80).fill(ink);
    g.roundRect(x - half * 0.55, floor - height * 0.5, half * 0.36, height * 0.26, 10).fill(gap);
  },
  tower(g, x, floor, size, { ink, gap }) {
    const w = size * 0.42;
    g.moveTo(x - w, floor + 40).quadraticCurveTo(x - w * 0.42, floor - size * 0.55, x - w * 0.62, floor - size).lineTo(x + w * 0.62, floor - size)
      .quadraticCurveTo(x + w * 0.42, floor - size * 0.55, x + w, floor + 40).closePath().fill(ink);
    g.rect(x - w * 0.52, floor - size * 0.9, w * 1.04, 12).rect(x - w * 0.5, floor - size * 0.84, w, 12).fill(gap);
  },
  column(g, x, floor, size, { ink, gap }) {
    const half = size * 0.13;
    g.rect(x - half, floor - size, half * 2, size + 40).rect(x - half * 1.7, floor - size, half * 3.4, half * 0.7).rect(x - half * 1.4, floor - size + half * 0.7, half * 2.8, half * 0.5)
      .rect(x - half * 1.6, floor - half, half * 3.2, half + 40).fill(ink);
    for (const at of [-0.5, 0, 0.5]) g.rect(x + at * half - 5, floor - size * 0.84, 10, size * 0.68);
    g.fill({ color: gap, alpha: 0.5 });
  },
  // These three hang: `floor` is where they start and `size` how far they drop.
  chain(g, x, floor, size, { ink }) {
    for (let y = floor; y < floor + size; y += 46) g.ellipse(x, y + 23, 11, 27);
    g.stroke({ width: 9, color: ink });
    g.moveTo(x, floor + size).lineTo(x, floor + size + 50).arc(x - 34, floor + size + 58, 34, 0, Math.PI * 0.95).stroke({ width: 17, color: ink, cap: 'round' });
  },
  cable(g, x, floor, size, { ink }) {
    for (let i = 0; i < 3; i += 1) {
      const span = size * (1.2 + i * 0.5);
      g.moveTo(x - span, floor - 20).quadraticCurveTo(x + i * 60, floor + size * (0.7 + i * 0.35), x + span, floor - 20);
    }
    g.stroke({ width: 12, color: ink });
  },
  shelves(g, x, floor, size, { ink, gap }, random) {
    const w = size * 0.62;
    g.rect(x - w, floor - size * 0.85, 18, size).rect(x + w - 18, floor - size * 0.85, 18, size).fill(ink);
    for (let row = 0; row < 3; row += 1) {
      const y = floor - size * 0.04 - row * size * 0.28;
      g.rect(x - w, y, w * 2, 16).fill(ink);
      for (let at = x - w + 34; at < x + w - 70;) {
        const width = 60 + random() * 70;
        const height = size * (0.1 + random() * 0.1);
        if (random() < 0.8) {
          g.rect(at, y - height, Math.min(width, x + w - 24 - at), height).fill(ink);
          g.rect(at + width * 0.35, y - height + 12, width * 0.25, 10).fill(gap);
        }
        at += width + 14;
      }
    }
  },
  speaker(g, x, floor, size, { ink, gap }) {
    const w = size * 0.32;
    g.roundRect(x - w, floor - size * 0.95, w * 2, size + 40, 26).fill(ink);
    for (const [y, r] of [[0.3, 0.74], [0.72, 0.5]]) {
      g.circle(x, floor - size * y, w * r).stroke({ width: 12, color: gap });
      g.circle(x, floor - size * y, w * r * 0.4).fill(gap);
    }
  },
  hill(g, x, floor, size, { ink }) { g.ellipse(x, floor + size * 0.15, size * 1.1, size * 0.55).fill(ink); },
  cloud(g, x, floor, size, { light }) {
    const y = floor - size * 1.1;
    for (const [dx, dy, r] of [[-0.42, 0.04, 0.17], [-0.16, -0.08, 0.25], [0.16, -0.02, 0.2], [0.42, 0.06, 0.14]]) g.circle(x + dx * size, y + dy * size, r * size);
    g.roundRect(x - size * 0.58, y + size * 0.02, size * 1.13, size * 0.18, size * 0.09).fill({ color: light, alpha: 0.5 });
  },
  coil(g, x, floor, size, { ink, light }) {
    g.rect(x - size * 0.05, floor - size * 0.8, size * 0.1, size).poly([x - size * 0.22, floor + 40, x - size * 0.1, floor - size * 0.22, x + size * 0.1, floor - size * 0.22, x + size * 0.22, floor + 40]).fill(ink);
    for (let i = 0; i < 5; i += 1) g.roundRect(x - size * 0.15, floor - size * (0.34 + i * 0.09), size * 0.3, size * 0.055, size * 0.027);
    g.circle(x, floor - size * 0.88, size * 0.13).fill(ink);
    g.circle(x - size * 0.03, floor - size * 0.91, size * 0.05).fill({ color: light, alpha: 0.35 });
  },
};
