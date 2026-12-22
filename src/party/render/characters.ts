import { GraphicsContext } from 'pixi.js';
import { INK, mix, WHITE, type SeatLook } from './style';

/** A piece that swings on its own: an ear, a tail, a leaf. */
export interface Dangle {
  context: GraphicsContext;
  halo: GraphicsContext;
  x: number;
  y: number;
  /** How far movement swings it. Negative for pieces hanging behind. */
  sway: number;
  behind: boolean;
}

export interface Body {
  context: GraphicsContext;
  halo: GraphicsContext;
  dangles: Dangle[];
  limb: GraphicsContext;
  foot: GraphicsContext;
}

type Path = (g: GraphicsContext) => GraphicsContext;

const EDGE = 2.6;
const HALO = 8.5;

function outline(path: Path): GraphicsContext {
  return path(new GraphicsContext()).stroke({ color: WHITE, width: HALO, join: 'round', cap: 'round' });
}

function filled(path: Path, color: number, detail?: (g: GraphicsContext) => void): GraphicsContext {
  const g = path(new GraphicsContext()).fill(color);
  detail?.(g);
  return path(g).stroke({ color: INK, width: EDGE, join: 'round' });
}

function dangle(
  path: Path, color: number, place: Omit<Dangle, 'context' | 'halo'>, detail?: (g: GraphicsContext) => void,
): Dangle {
  return { context: filled(path, color, detail), halo: outline(path), ...place };
}

/** Glossy jelly: darker belly, bright glow low down where light passes through, wet highlights on top. */
function jelly(path: Path, look: SeatLook, w: number, h: number, y: number, pattern?: (g: GraphicsContext) => void) {
  return filled(path, look.shade, g => {
    g.ellipse(0, y - h * 0.13, w * 0.94, h * 0.84).fill(look.color);
    pattern?.(g);
    g.ellipse(w * 0.1, y + h * 0.62, w * 0.5, h * 0.17).fill({ color: mix(look.color, WHITE, 0.55), alpha: 0.55 });
    g.ellipse(-w * 0.42, y - h * 0.64, w * 0.27, h * 0.12).fill({ color: WHITE, alpha: 0.85 });
    g.circle(-w * 0.72, y - h * 0.38, w * 0.075).fill({ color: WHITE, alpha: 0.8 });
  });
}

const cat = (look: SeatLook) => {
  const inner = mix(look.color, WHITE, 0.5);
  const ear = (side: number): Dangle => dangle(
    g => g.roundShape([{ x: -9, y: 5 }, { x: side * 5, y: -16 }, { x: 9, y: 5 }], 4),
    look.color,
    { x: side * 12, y: -18, sway: 0.25, behind: true },
    g => g.roundShape([{ x: -3.5, y: 3 }, { x: side * 3.4, y: -9 }, { x: 4, y: 3 }], 2).fill(inner),
  );
  const curl: Path = g => g.moveTo(3, 4).bezierCurveTo(-13, 8, -21, 0, -18, -13)
    .bezierCurveTo(-17, -20, -8, -19, -9, -12).bezierCurveTo(-10, -4, -4, -3, 3, -4).closePath();
  const tail = dangle(curl, look.color, { x: -14, y: 5, sway: -0.5, behind: true });
  const path: Path = g => g.ellipse(0, -5, 20, 17.5);
  return { path, context: jelly(path, look, 20, 17.5, -5), dangles: [tail, ear(-1), ear(1)] };
};

const blob = (look: SeatLook) => {
  const leaf = dangle(
    g => g.moveTo(-1, 3).quadraticCurveTo(-3, -5, -2, -8).bezierCurveTo(4, -20, 16, -19, 21, -13)
      .bezierCurveTo(15, -4, 6, -3, 2, -7).quadraticCurveTo(2, -2, 3, 3).closePath(),
    mix(look.shade, INK, 0.18),
    { x: 0, y: -24, sway: 0.7, behind: true },
    g => g.moveTo(3, -9).quadraticCurveTo(10, -14, 17, -13).stroke({ color: look.color, width: 1.8, cap: 'round' }),
  );
  // Wide at the bottom, like something that was just turned out of a mould.
  const path: Path = g => g.moveTo(0, -25).bezierCurveTo(13, -25, 18, -15, 21, -3)
    .bezierCurveTo(24, 10, 14, 13, 0, 13).bezierCurveTo(-14, 13, -24, 10, -21, -3)
    .bezierCurveTo(-18, -15, -13, -25, 0, -25).closePath();
  return { path, context: jelly(path, look, 19.5, 18.5, -6), dangles: [leaf] };
};

const bunny = (look: SeatLook) => {
  const ear = (side: number): Dangle => dangle(
    g => g.moveTo(-5, 5).bezierCurveTo(-9, -12, -8 + side * 3, -30, side * 3, -31)
      .bezierCurveTo(8 + side * 3, -30, 9, -12, 5, 5).closePath(),
    look.color,
    { x: side * 8, y: -19, sway: 0.75, behind: true },
    g => g.moveTo(-1.6, 1).bezierCurveTo(-4, -11, -3 + side * 3, -24, side * 3, -25)
      .bezierCurveTo(4 + side * 2, -23, 4, -11, 1.6, 1).closePath().fill(mix(look.color, WHITE, 0.6)),
  );
  const tail = dangle(g => g.circle(0, 0, 6.5), mix(look.color, WHITE, 0.7), { x: -19, y: 5, sway: -0.2, behind: true });
  const path: Path = g => g.ellipse(0, -4.5, 18.5, 17);
  return { path, context: jelly(path, look, 18.5, 17, -4.5), dangles: [tail, ear(-1), ear(1)] };
};

const candy = (look: SeatLook) => {
  const wrapper = (side: number): Dangle => dangle(
    g => g.moveTo(-side * 3, -4).lineTo(side * 13, -13).quadraticCurveTo(side * 11, -8, side * 16, -5)
      .quadraticCurveTo(side * 12, 0, side * 16, 5).quadraticCurveTo(side * 11, 7, side * 12, 12)
      .lineTo(-side * 3, 4).closePath(),
    mix(look.color, WHITE, 0.55),
    { x: side * 19, y: -6, sway: side * 0.5, behind: true },
    g => g.moveTo(side * 1, -1).lineTo(side * 11, -6).moveTo(side * 1, 1).lineTo(side * 11, 5)
      .stroke({ color: look.shade, width: 1.8, cap: 'round' }),
  );
  const path: Path = g => g.roundRect(-19.5, -23, 39, 36, 15);
  const swirl = (g: GraphicsContext) => {
    for (const x of [-15, 11]) {
      g.moveTo(x, -21).quadraticCurveTo(x + 9, -5, x + 1, 11).stroke({ color: WHITE, width: 5.5, alpha: 0.75 });
    }
  };
  return { path, context: jelly(path, look, 19.5, 18, -5, swirl), dangles: [wrapper(-1), wrapper(1)] };
};

const makers = { cat, blob, bunny, candy };

export function createBody(look: SeatLook): Body {
  const { path, context, dangles } = makers[look.character](look);
  return {
    context,
    halo: outline(path),
    dangles,
    limb: filled(g => g.roundRect(-4, -3.5, 8, 16, 4), look.color),
    foot: filled(g => g.ellipse(1, 0, 7.5, 4.6), look.color),
  };
}

export function destroyBody(body: Body): void {
  for (const c of [body.context, body.halo, body.limb, body.foot]) c.destroy();
  for (const d of body.dangles) {
    d.context.destroy();
    d.halo.destroy();
  }
}
