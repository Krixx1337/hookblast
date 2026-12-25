import { BlurFilter, Container, Graphics, Rectangle, Texture } from 'pixi.js';
import { ART } from '../frame';
import { gradient, INK, mix, WHITE } from '../style';

/** Backdrops are drawn on a 1280 × 720 card and blown up to the size of the arena, and go on past its edges: enough for any window from upright to 32:9, with the little they sway. */
export const PAST = 934;
const FULL = 1280 + PAST * 2;

export function sky(...colors: number[]): Graphics {
  return new Graphics().rect(-PAST, -PAST, FULL, PAST + 1).fill(colors[0])
    .rect(-PAST, 0, FULL, 720).fill(gradient(...colors))
    .rect(-PAST, 719, FULL, PAST + 1).fill(colors[colors.length - 1]);
}

/** Everything behind the arena goes slightly out of focus, so the crisp things are the ones that matter. */
export function distant(views: readonly Container[], blur = 2.6): Container {
  const view = new Container();
  view.addChild(...views);
  view.scale.set(ART);
  view.filters = [new BlurFilter({ strength: blur * ART, quality: 2, resolution: 0.6 / ART })];
  view.filterArea = new Rectangle(-PAST, -PAST, FULL, 720 + PAST * 2);
  return view;
}

let corners: Texture | undefined;
/** Darker corners, stretched over whatever the window shows. */
export function vignette(): Texture {
  if (corners) return corners;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const fill = c.createRadialGradient(64, 56, 46, 64, 60, 94);
  fill.addColorStop(0, 'rgba(20,20,80,0)');
  fill.addColorStop(1, 'rgba(20,20,80,0.22)');
  c.fillStyle = fill;
  c.fillRect(0, 0, 128, 128);
  return corners = Texture.from(canvas);
}

/** A pile of round puffs with light on top and shade below. */
export function cloud(g: Graphics, x: number, y: number, scale: number, color = WHITE, alpha = 1): void {
  const puffs = [[-92, -16, 32], [-46, -40, 46], [14, -56, 58], [66, -34, 42], [104, -14, 28]] as const;
  for (const [px, py, r] of puffs) g.circle(x + px * scale, y + (py + 9) * scale, r * scale);
  g.roundRect(x - 122 * scale, y - 26 * scale, 252 * scale, 40 * scale, 20 * scale).fill({ color: mix(color, 0x7fb4f0, 0.26), alpha });
  for (const [px, py, r] of puffs) g.circle(x + px * scale, y + (py - 3) * scale, r * scale * 0.93);
  g.fill({ color, alpha });
}

/** An inflatable arch: welded cells, shiny on top. */
export function arch(x: number, y: number, r: number, thick: number, colors: readonly number[]): Graphics {
  const g = new Graphics();
  const cells = 12;
  g.arc(x, y, r, Math.PI, Math.PI * 2).stroke({ color: mix(colors[0], INK, 0.42), width: thick + 9 });
  for (let i = 0; i < cells; i++) {
    const from = Math.PI * (1 + i / cells);
    const color = colors[i % colors.length];
    const to = from + Math.PI / cells - 0.012;
    g.beginPath().arc(x, y, r, from, to).stroke({ color: mix(color, INK, 0.16), width: thick });
    g.beginPath().arc(x, y, r + thick * 0.06, from, to).stroke({ color, width: thick * 0.72 });
    g.beginPath().arc(x, y, r + thick * 0.27, from + 0.04, to - 0.05).stroke({ color: mix(color, WHITE, 0.7), width: thick * 0.13, cap: 'round' });
  }
  return g;
}

/** Soft shafts of light from one corner. */
export function rays(x: number, y: number, color: number): Graphics {
  const g = new Graphics();
  const far = 1500 + PAST * 1.5;
  for (const [from, to] of [[1.75, 1.87], [2.0, 2.2], [2.34, 2.42], [2.6, 2.84]]) {
    g.poly([x, y, x + Math.cos(from) * far, y + Math.sin(from) * far, x + Math.cos(to) * far, y + Math.sin(to) * far]);
  }
  return g.fill({ color, alpha: 0.13 });
}

/** Clouds that drift across and come back round. */
export function drift(clouds: readonly (readonly [x: number, y: number, scale: number, speed: number])[], color = WHITE, alpha = 1) {
  const view = new Container();
  const parts = clouds.map(([x, y, scale, speed]) => {
    const g = new Graphics();
    cloud(g, 0, 0, scale, color, alpha);
    const group = view.addChild(new Container());
    group.y = y;
    // The same cloud again to either side fills wide windows and hides the jump back.
    const span = 1280 + 260 * scale + 60;
    for (const side of [-1, 0, 1]) group.addChild(side ? new Graphics(g.context) : g).x = side * span;
    return { group, x, span, speed };
  });
  const update = (time: number) => {
    for (const { group, x, span, speed } of parts) group.x = 640 + ((x - 640 + span / 2 + time * speed) % span + span) % span - span / 2;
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
  g.moveTo(-13, 0).quadraticCurveTo(22, -116, -9, -186).lineTo(5, -186).quadraticCurveTo(44, -105, 16, 0).fill(gradient(mix(trunk, WHITE, 0.2), trunk, mix(trunk, INK, 0.2)));
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const bend = 62 * t * (1 - t);
    g.moveTo(-12 + bend, -186 * t).quadraticCurveTo(2 + bend, -186 * t + 7, 15 + bend, -186 * t);
  }
  g.stroke({ color: mix(trunk, INK, 0.28), width: 3 });
  const fronds = [-2.95, -2.25, -1.32, -0.5, 0.18, 0.92, 2.45];
  for (const [color, drop, size] of [[mix(leaf, INK, 0.26), 9, 1.04], [leaf, 0, 1], [mix(leaf, WHITE, 0.32), -4, 0.62]] as const) {
    for (const angle of fronds) {
      const [c, s] = [Math.cos(angle) * size, Math.sin(angle) * size];
      const at = (px: number, py: number): [number, number] => [-3 + px * c - py * s, -184 + drop + px * s + py * c];
      g.moveTo(...at(0, 0)).quadraticCurveTo(...at(46, -46), ...at(108, 20)).quadraticCurveTo(...at(74, 8), ...at(62, 10))
        .lineTo(...at(50, -4)).lineTo(...at(50, 9)).quadraticCurveTo(...at(20, 3), ...at(0, 0)).fill(color);
    }
  }
  g.position.set(x, y);
  g.scale.set(scale);
  return g;
}

/** A calm pool in the distance. */
export function pool(y: number, sparkle: number, ...colors: number[]): Graphics {
  const g = new Graphics().rect(-PAST, y, FULL, 760 - y).fill(gradient(...colors))
    .rect(-PAST, 759, FULL, PAST).fill(colors[colors.length - 1]);
  for (let i = 0; i < 160; i++) {
    const depth = (i / 160) ** 1.5;
    const x = (i * 809 + i * i * 19) % FULL - PAST;
    g.ellipse(x, y + 3 + depth * (715 - y), 10 + depth * 34, 1 + depth * 2);
  }
  return g.fill({ color: sparkle, alpha: 0.4 });
}

/** A water slide tube, from the outside. */
export function slide(points: readonly [number, number, number, number, number, number, number, number], width: number, dark: number, main: number, light: number): Graphics {
  const [x, y, a, b, c, d, ex, ey] = points;
  const g = new Graphics();
  // It starts level, from somewhere far outside the picture.
  const start = x < 640 ? x - PAST : x + PAST;
  for (const [w, color, lift] of [[width + 8, mix(dark, INK, 0.3), 0], [width, dark, 0], [width * 0.76, main, -width * 0.06], [width * 0.14, light, -width * 0.26]] as const) {
    g.moveTo(start, y + lift).lineTo(x, y + lift).bezierCurveTo(a, b + lift, c, d + lift, ex, ey + lift).stroke({ width: w, color, cap: 'round' });
  }
  return g;
}

export function ringFloat(x: number, y: number, r: number, color: number, stripe: number): Graphics {
  return arch(x, y, r, r * 0.52, [color, color, stripe]);
}

export function hills(y: number, height: number, step: number, seed: number, color: number): Graphics {
  const first = -30 - Math.ceil(PAST / step) * step;
  const last = 1310 + PAST;
  const g = new Graphics().moveTo(first, 760).lineTo(first, y);
  for (let x = first, i = (first + 30) / step; x < last; x += step, i++) {
    const peak = height * (0.55 + 0.45 * Math.sin(seed + i * 2.3));
    g.quadraticCurveTo(x + step / 2, y - peak * 2, x + step, y);
  }
  return g.lineTo(last + step, 760).closePath().fill(gradient(mix(color, WHITE, 0.25), color, mix(color, INK, 0.12)));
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

/** More festoon outside the picture, from the poles at its edges at this height. */
export function strings(y: number): [number, number, number, number, number][] {
  return [0, 1, 2].flatMap(i => [[-20 - (i + 1) * 440, y, -20 - i * 440, y, 42], [1300 + i * 440, y, 1300 + (i + 1) * 440, y, 42]] as [number, number, number, number, number][]);
}
