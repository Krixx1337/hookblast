import { GraphicsContext } from 'pixi.js';
import { gradient, INK, mix, WHITE, type SeatLook } from './style';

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
const HALO = 7;

/** Outlines are a very dark version of the body's own colour, which keeps the jelly looking lit. */
const rind = (look: SeatLook) => mix(look.shade, INK, 0.68);

function outline(path: Path): GraphicsContext {
  return path(new GraphicsContext()).stroke({ color: WHITE, width: HALO, join: 'round', cap: 'round' });
}

function filled(path: Path, colors: readonly number[], edge: number, detail?: (g: GraphicsContext) => void): GraphicsContext {
  const g = path(new GraphicsContext()).fill(gradient(...colors));
  detail?.(g);
  return path(g).stroke({ color: edge, width: EDGE, join: 'round' });
}

const shaded = (look: SeatLook) => [mix(look.color, WHITE, 0.28), look.color, mix(look.color, look.shade, 0.75)];

function dangle(
  path: Path, colors: readonly number[], edge: number, place: Omit<Dangle, 'context' | 'halo'>, detail?: (g: GraphicsContext) => void,
): Dangle {
  return { context: filled(path, colors, edge, detail), halo: outline(path), ...place };
}

/** Glossy jelly: lit from the top left, glowing low down where light comes out again, and very wet. */
function jelly(path: Path, look: SeatLook, w: number, h: number, y: number, pattern?: (g: GraphicsContext) => void) {
  const colors = [mix(look.color, WHITE, 0.34), look.color, look.color, look.shade];
  const glow = mix(look.color, WHITE, 0.6);
  return filled(path, colors, rind(look), g => {
    pattern?.(g);
    g.ellipse(w * 0.06, y + h * 0.66, w * 0.6, h * 0.2).fill({ color: glow, alpha: 0.42 });
    g.ellipse(w * 0.1, y + h * 0.74, w * 0.38, h * 0.1).fill({ color: glow, alpha: 0.6 });
    // Light catching the far edge.
    g.moveTo(w * 0.62, y + h * 0.58).quadraticCurveTo(w * 0.92, y + h * 0.16, w * 0.78, y - h * 0.32)
      .stroke({ color: glow, width: 2.4, alpha: 0.75, cap: 'round' });
    g.moveTo(-w * 0.76, y - h * 0.2).bezierCurveTo(-w * 0.74, y - h * 0.62, -w * 0.4, y - h * 0.86, -w * 0.04, y - h * 0.84)
      .bezierCurveTo(-w * 0.16, y - h * 0.62, -w * 0.5, y - h * 0.54, -w * 0.76, y - h * 0.2).fill({ color: WHITE, alpha: 0.9 });
    g.circle(w * 0.2, y - h * 0.76, w * 0.075).fill({ color: WHITE, alpha: 0.85 });
  });
}

const cat = (look: SeatLook) => {
  const inner = mix(look.color, WHITE, 0.5);
  const ear = (side: number): Dangle => dangle(
    g => g.roundShape([{ x: -9, y: 5 }, { x: side * 5, y: -16 }, { x: 9, y: 5 }], 4),
    shaded(look), rind(look),
    { x: side * 12, y: -18, sway: 0.25, behind: true },
    g => g.roundShape([{ x: -3.5, y: 3 }, { x: side * 3.4, y: -9 }, { x: 4, y: 3 }], 2).fill(inner),
  );
  const curl: Path = g => g.moveTo(3, 4).bezierCurveTo(-13, 8, -21, 0, -18, -13)
    .bezierCurveTo(-17, -20, -8, -19, -9, -12).bezierCurveTo(-10, -4, -4, -3, 3, -4).closePath();
  const tail = dangle(curl, shaded(look), rind(look), { x: -14, y: 5, sway: -0.5, behind: true });
  const path: Path = g => g.ellipse(0, -5, 20, 17.5);
  return { path, context: jelly(path, look, 20, 17.5, -5), dangles: [tail, ear(-1), ear(1)] };
};

const blob = (look: SeatLook) => {
  const leaf = dangle(
    g => g.moveTo(-1, 3).quadraticCurveTo(-3, -5, -2, -8).bezierCurveTo(4, -20, 16, -19, 21, -13)
      .bezierCurveTo(15, -4, 6, -3, 2, -7).quadraticCurveTo(2, -2, 3, 3).closePath(),
    [mix(look.color, look.shade, 0.4), mix(look.shade, INK, 0.22)], rind(look),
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
    shaded(look), rind(look),
    { x: side * 8, y: -19, sway: 0.75, behind: true },
    g => g.moveTo(-1.6, 1).bezierCurveTo(-4, -11, -3 + side * 3, -24, side * 3, -25)
      .bezierCurveTo(4 + side * 2, -23, 4, -11, 1.6, 1).closePath().fill(mix(look.color, WHITE, 0.6)),
  );
  const tail = dangle(g => g.circle(0, 0, 7), [WHITE, mix(look.color, WHITE, 0.55)], rind(look), { x: -19, y: 5, sway: -0.2, behind: true });
  const path: Path = g => g.ellipse(0, -4.5, 18.5, 17);
  return { path, context: jelly(path, look, 18.5, 17, -4.5), dangles: [tail, ear(-1), ear(1)] };
};

const candy = (look: SeatLook) => {
  const wrapper = (side: number): Dangle => dangle(
    g => g.moveTo(-side * 3, -4).lineTo(side * 13, -13).quadraticCurveTo(side * 11, -8, side * 16, -5)
      .quadraticCurveTo(side * 12, 0, side * 16, 5).quadraticCurveTo(side * 11, 7, side * 12, 12)
      .lineTo(-side * 3, 4).closePath(),
    [mix(look.color, WHITE, 0.75), mix(look.color, WHITE, 0.35), look.color], rind(look),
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
    limb: filled(g => g.roundRect(-4.5, -3.5, 9, 16, 4.5), shaded(look), rind(look), g => g.roundRect(-2.2, -1, 2.2, 7, 1.1).fill({ color: WHITE, alpha: 0.6 })),
    foot: filled(g => g.ellipse(1, 0, 8, 4.8), shaded(look), rind(look), g => g.ellipse(-1.5, -2, 2.6, 1.1).fill({ color: WHITE, alpha: 0.65 })),
  };
}

export function destroyBody(body: Body): void {
  for (const c of [body.context, body.halo, body.limb, body.foot]) c.destroy();
  for (const d of body.dangles) {
    d.context.destroy();
    d.halo.destroy();
  }
}
