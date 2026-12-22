import { Container, Graphics } from 'pixi.js';
import { gradient } from '../blocks';
import { WHITE } from '../style';

/** Scenery is painted past the edges, so camera shake never shows a gap. */
const EDGE = 30;
const FULL = 1280 + EDGE * 2;

export function sky(...colors: number[]): Graphics {
  return new Graphics().rect(-EDGE, -EDGE, FULL, 780).fill(gradient(...colors));
}

export function cloud(g: Graphics, x: number, y: number, scale: number, color = WHITE, alpha = 0.8): void {
  const s = (n: number) => n * scale;
  g.moveTo(x - s(124), y).quadraticCurveTo(x - s(121), y - s(35), x - s(78), y - s(31))
    .bezierCurveTo(x - s(69), y - s(100), x + s(19), y - s(94), x + s(32), y - s(40))
    .quadraticCurveTo(x + s(76), y - s(59), x + s(88), y - s(21)).quadraticCurveTo(x + s(124), y - s(22), x + s(126), y)
    .quadraticCurveTo(x + s(11), y + s(12), x - s(124), y).fill({ color, alpha });
}

/** Clouds that drift across and come back round. */
export function drift(clouds: readonly (readonly [x: number, y: number, scale: number, speed: number])[], color = WHITE, alpha = 0.8) {
  const view = new Container();
  const parts = clouds.map(([x, y, scale, speed]) => {
    const g = view.addChild(new Graphics());
    cloud(g, 0, 0, scale, color, alpha);
    g.y = y;
    return { g, x, half: 130 * scale + EDGE, speed };
  });
  const update = (time: number) => {
    for (const { g, x, half, speed } of parts) {
      const span = 1280 + half * 2;
      g.x = ((x + half + time * speed) % span + span) % span - half;
    }
  };
  update(0);
  return { view, update };
}

export function sun(x: number, y: number, r: number, color: number, glow: number): Graphics {
  const g = new Graphics();
  for (const k of [2.6, 1.95, 1.45]) g.circle(x, y, r * k).fill({ color: glow, alpha: 0.17 });
  return g.circle(x, y, r).fill(color);
}

export function palm(x: number, y: number, scale: number, trunk: number, leaf: number): Graphics {
  const g = new Graphics();
  g.moveTo(-10, 0).quadraticCurveTo(22, -116, -8, -186).lineTo(2, -186).quadraticCurveTo(38, -105, 12, 0).fill(trunk);
  for (const angle of [-2.95, -2.25, -1.32, -0.5, 0.18, 0.92, 2.45]) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at = (px: number, py: number): [number, number] => [-3 + px * c - py * s, -184 + px * s + py * c];
    g.moveTo(...at(0, 0)).quadraticCurveTo(...at(40, -41), ...at(94, 14)).quadraticCurveTo(...at(66, 4), ...at(56, 6))
      .lineTo(...at(46, -4)).lineTo(...at(49, 5)).quadraticCurveTo(...at(20, 1), ...at(0, 0)).fill(leaf);
  }
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}

/** A calm pool in the distance. */
export function pool(y: number, sparkle: number, ...colors: number[]): Graphics {
  const g = new Graphics().rect(-EDGE, y, FULL, 760 - y).fill(gradient(...colors));
  for (let i = 0; i < 60; i++) {
    const depth = (i / 60) ** 1.5;
    const x = (i * 809 + i * i * 19) % 1280;
    g.ellipse(x, y + 3 + depth * (715 - y), 10 + depth * 34, 1 + depth * 2);
  }
  return g.fill({ color: sparkle, alpha: 0.4 });
}

/** A water slide tube, from the outside. */
export function slide(points: readonly [number, number, number, number, number, number, number, number], width: number, dark: number, main: number, light: number): Graphics {
  const [x, y, a, b, c, d, ex, ey] = points;
  const g = new Graphics();
  for (const [w, color, lift] of [[width, dark, 0], [width * 0.82, main, 0], [width * 0.2, light, -width * 0.2]] as const) {
    g.moveTo(x, y + lift).bezierCurveTo(a, b + lift, c, d + lift, ex, ey + lift).stroke({ width: w, color, cap: 'round' });
  }
  return g;
}

export function ringFloat(x: number, y: number, r: number, color: number, stripe: number): Graphics {
  const g = new Graphics().arc(x, y, r, Math.PI, Math.PI * 2).stroke({ color, width: r * 0.44 });
  for (const a of [3.55, 4.45, 5.35]) g.beginPath().arc(x, y, r, a, a + 0.36).stroke({ color: stripe, width: r * 0.44 });
  return g;
}

export function hills(y: number, height: number, step: number, seed: number, color: number): Graphics {
  const g = new Graphics().moveTo(-EDGE, 760).lineTo(-EDGE, y);
  for (let x = -EDGE, i = 0; x < 1280 + EDGE; x += step, i++) {
    const peak = height * (0.55 + 0.45 * Math.sin(seed + i * 2.3));
    g.quadraticCurveTo(x + step / 2, y - peak * 2, x + step, y);
  }
  return g.lineTo(1280 + EDGE * 3, 760).closePath().fill(color);
}

/** Festoon lights. Half of them twinkle against the other half. */
export function bulbs(wires: readonly (readonly [x1: number, y1: number, x2: number, y2: number, sag: number])[], wire: number, colors: readonly number[]) {
  const view = new Container();
  const lines = view.addChild(new Graphics());
  const sets = [0, 1].map(() => view.addChild(new Graphics()));
  let n = 0;
  for (const [x1, y1, x2, y2, sag] of wires) {
    const mid = [(x1 + x2) / 2, (y1 + y2) / 2 + sag * 2] as const;
    lines.moveTo(x1, y1).quadraticCurveTo(...mid, x2, y2).stroke({ color: wire, width: 3 });
    const count = Math.round(Math.hypot(x2 - x1, y2 - y1) / 46);
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const x = (1 - t) ** 2 * x1 + 2 * t * (1 - t) * mid[0] + t * t * x2;
      const y = (1 - t) ** 2 * y1 + 2 * t * (1 - t) * mid[1] + t * t * y2;
      const color = colors[n++ % colors.length];
      sets[i % 2].circle(x, y + 9, 15).fill({ color, alpha: 0.22 }).circle(x, y + 9, 6.5).fill(color);
    }
  }
  return {
    view,
    update(time: number) {
      sets[0].alpha = 0.65 + 0.35 * Math.sin(time * 2.4);
      sets[1].alpha = 0.65 - 0.35 * Math.sin(time * 2.4);
    },
  };
}
