import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Mood } from './feelings';
import { INK, WHITE } from './style';

const line = { color: INK, width: 3, cap: 'round', join: 'round' } as const;
const TONGUE = 0xff7b93;

function both(draw: (g: GraphicsContext, side: number) => void): GraphicsContext {
  const g = new GraphicsContext();
  draw(g, -1);
  draw(g, 1);
  return g;
}

function pupil(g: GraphicsContext, x: number, y: number) {
  g.ellipse(x, y, 3, 4.4).fill(INK);
  g.circle(x - 0.9, y - 1.7, 1.25).fill(WHITE);
}

const eyes = {
  open: both((g, s) => pupil(g, s * 7.5, -8)),
  blink: both((g, s) => g.moveTo(s * 7.5 - 3.5, -8).quadraticCurveTo(s * 7.5, -5.5, s * 7.5 + 3.5, -8).stroke(line)),
  angry: both((g, s) => {
    pupil(g, s * 7.5, -7);
    g.moveTo(s * 3.2, -12.2).lineTo(s * 11.5, -15).stroke(line);
  }),
  squint: both((g, s) => g.moveTo(s * 11.5, -12.5).lineTo(s * 5, -8.5).lineTo(s * 11.5, -5).stroke(line)),
  wide: both((g, s) => {
    g.circle(s * 7.6, -10, 7).fill(WHITE).stroke({ color: INK, width: 2.2 });
    g.circle(s * 6.8, -9.5, 2).fill(INK);
  }),
  dizzy: both((g, s) => {
    g.circle(s * 7.8, -9, 6.6).fill(WHITE).stroke({ color: INK, width: 2.2 });
    g.moveTo(s * 7.8, -9);
    for (let i = 1; i <= 16; i++) {
      const a = i * 0.72;
      g.lineTo(s * 7.8 + Math.cos(a) * i * 0.29, -9 + Math.sin(a) * i * 0.29);
    }
    g.stroke({ color: INK, width: 1.5, cap: 'round' });
  }),
  half: both((g, s) => {
    g.moveTo(s * 7.5 - 4, -8.5).lineTo(s * 7.5 + 4, -8.5).bezierCurveTo(s * 7.5 + 4, -2, s * 7.5 - 4, -2, s * 7.5 - 4, -8.5).fill(INK);
    g.moveTo(s * 7.5 - 5, -8.8).lineTo(s * 7.5 + 5, -8.8).stroke(line);
  }),
  smug: both((g, s) => {
    g.moveTo(s * 7.5 - 4, -8).lineTo(s * 7.5 + 4, -8).bezierCurveTo(s * 7.5 + 4, -2, s * 7.5 - 4, -2, s * 7.5 - 4, -8).fill(INK);
    g.moveTo(s * 7.5 - 5, -8.4).lineTo(s * 7.5 + 5, -8.4).stroke(line);
    if (s > 0) g.moveTo(3.5, -14).quadraticCurveTo(8, -18.5, 12.5, -15).stroke(line);
    else g.moveTo(-3, -12).lineTo(-11.5, -13).stroke(line);
  }),
  happy: both((g, s) => g.moveTo(s * 7.5 - 4, -6).quadraticCurveTo(s * 7.5, -13, s * 7.5 + 4, -6).stroke(line)),
  sad: both((g, s) => {
    pupil(g, s * 7.5, -7);
    g.moveTo(s * 3.5, -14.5).lineTo(s * 11.5, -11.5).stroke(line);
  }),
};

/** An open mouth with a tongue: `w` and `h` are half sizes, flat-topped when `grin` is set. */
function open(w: number, h: number, grin: boolean): GraphicsContext {
  const g = new GraphicsContext();
  if (grin) {
    g.moveTo(-w, -2).lineTo(w, -2).bezierCurveTo(w, h * 1.5 - 2, -w, h * 1.5 - 2, -w, -2).fill(INK).stroke({ ...line, width: 2 });
    g.ellipse(0, h * 0.7 - 1, w * 0.55, h * 0.3).fill(TONGUE);
  } else {
    g.ellipse(0, h * 0.55, w, h).fill(INK);
    g.ellipse(0, h, w * 0.6, h * 0.42).fill(TONGUE);
  }
  return g;
}

const mouths = {
  smile: new GraphicsContext().moveTo(-4, -1).quadraticCurveTo(0, 4, 4, -1).stroke({ ...line, width: 2.4 }),
  grin: open(5.5, 6, true),
  shout: open(5, 5, false),
  scream: open(8.5, 9, false),
  laugh: open(9, 9.5, true),
  snarl: new GraphicsContext().moveTo(-7.5, -2).lineTo(8.5, -3).bezierCurveTo(8.5, 8, -5, 9, -7.5, -2).fill(INK).stroke({ ...line, width: 2 })
    .moveTo(-6, -1.4).lineTo(7, -2.2).lineTo(6.2, 0.6).lineTo(-5, 1.2).closePath().fill(WHITE).ellipse(1.5, 4.4, 3.6, 1.8).fill(TONGUE),
  smirk: new GraphicsContext().moveTo(-4, 1.5).quadraticCurveTo(3, 3.5, 7, -2.5).stroke({ ...line, width: 2.6 }),
  frown: new GraphicsContext().moveTo(-4.5, 2.5).quadraticCurveTo(0, -2.5, 4.5, 2.5).stroke({ ...line, width: 2.6 }),
  wavy: new GraphicsContext().moveTo(-7, 1).quadraticCurveTo(-4.5, -3, -2, 1).quadraticCurveTo(0.5, 5, 3, 1)
    .quadraticCurveTo(5, -2.5, 7, 1).stroke({ ...line, width: 2.6 }),
  teeth: new GraphicsContext().roundRect(-8, -2.5, 16, 7.5, 3).fill(WHITE).stroke({ color: INK, width: 2.2 })
    .moveTo(-8, 1.2).lineTo(8, 1.2).moveTo(-3, -2.5).lineTo(-3, 5).moveTo(3, -2.5).lineTo(3, 5).stroke({ color: INK, width: 1.4 }),
  tongue: new GraphicsContext().moveTo(-7, 0).quadraticCurveTo(-2, 4, 7, -1).stroke({ ...line, width: 2.6 })
    .moveTo(0, 1.5).bezierCurveTo(-1, 10, 8, 10, 6, 0.5).closePath().fill(TONGUE).stroke({ color: INK, width: 1.8 }),
};

const expressions: Record<Mood, readonly [keyof typeof eyes, keyof typeof mouths]> = {
  ready: ['open', 'smile'],
  fierce: ['angry', 'snarl'],
  whee: ['squint', 'laugh'],
  shout: ['angry', 'grin'],
  scheming: ['angry', 'laugh'],
  smug: ['smug', 'smirk'],
  phew: ['happy', 'wavy'],
  joy: ['happy', 'laugh'],
  sulk: ['sad', 'frown'],
  ouch: ['squint', 'teeth'],
  panic: ['squint', 'scream'],
  terrified: ['wide', 'scream'],
  woozy: ['half', 'wavy'],
  dizzy: ['dizzy', 'tongue'],
};

export function createFace() {
  const view = new Container();
  const cheeks = view.addChild(new Graphics());
  for (const s of [-1, 1]) cheeks.ellipse(s * 13, -1.5, 3.2, 2).fill({ color: 0xff3d6e, alpha: 0.5 });
  const eyeView = view.addChild(new Graphics(eyes.open));
  const mouthView = view.addChild(new Graphics(mouths.smile));
  mouthView.y = 1;
  view.scale.set(1.14);
  return {
    view,
    show(mood: Mood, blinking: boolean) {
      const [eye, mouth] = expressions[mood];
      const lids = blinking && eye === 'open' ? eyes.blink : eyes[eye];
      if (eyeView.context !== lids) eyeView.context = lids;
      if (mouthView.context !== mouths[mouth]) mouthView.context = mouths[mouth];
    },
  };
}
