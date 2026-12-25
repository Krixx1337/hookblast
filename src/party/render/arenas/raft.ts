import { Container, Graphics } from 'pixi.js';
import { gradient, INK, mix, WHITE } from '../style';
import type { ArenaLook } from './look';
import { distant, drift, PAST, pool, sky } from './scenery';

const SKIN = { light: 0xb9ecff, main: 0x6cc8f5, dark: 0x3f9fe0, weld: 0x3a93d6, spot: 0x93dafb, sucker: 0xd9f5ff };

/** One arm rising out of the sea: fat at the bottom, curled at the tip, suckers on the inside. */
function tentacle(bend: number, tall: number, curl: number, thick: number): Graphics {
  const g = new Graphics();
  const steps = 40;
  let [x, y, angle] = [0, 40, -Math.PI / 2 + bend * 0.25];
  const spine = Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const point = { x, y, r: thick * (1 - t * 0.78), angle };
    const step = tall / steps * (1 - t * 0.35);
    x += Math.cos(angle) * step;
    y += Math.sin(angle) * step;
    angle -= bend * (0.02 + curl * t * t * 0.22);
    return point;
  });
  /** A point across the arm: -1 is the outside of the bend, 1 the inside. */
  const across = (p: typeof spine[number], share: number): [number, number] =>
    [p.x + Math.sin(p.angle) * bend * p.r * share, p.y - Math.cos(p.angle) * bend * p.r * share];
  for (const p of spine) g.circle(p.x, p.y, p.r + 5);
  g.fill(SKIN.weld);
  for (const p of spine) g.circle(p.x, p.y, p.r);
  g.fill(SKIN.main);
  for (const p of spine) g.circle(...across(p, -0.45), p.r * 0.3);
  g.fill(SKIN.light);
  spine.forEach((p, i) => { if (i % 3 === 0 && i < steps - 4) g.circle(...across(p, 0.55), p.r * 0.3); });
  return g.fill(SKIN.sucker);
}

const skull = (g: Graphics) => g.moveTo(-250, 330).bezierCurveTo(-190, 190, -330, 110, -290, -30).bezierCurveTo(-250, -190, 250, -190, 290, -30)
  .bezierCurveTo(330, 110, 190, 190, 250, 330).closePath();

/** The biggest pool toy in the park. It holds up the raft, and it is watching. */
function octopus() {
  const view = new Container();
  const head = view.addChild(new Container());
  const skin = head.addChild(skull(new Graphics()).fill(gradient(SKIN.light, SKIN.main, SKIN.main, SKIN.dark)));
  for (const x of [-150, 0, 150]) skin.moveTo(x * 0.5, -140).quadraticCurveTo(x * 1.7, 20, x * 1.1, 320);
  skin.stroke({ color: SKIN.weld, width: 5, alpha: 0.45 });
  for (const [x, y, r] of [[-196, -48, 24], [-226, 14, 14], [208, -58, 20], [176, -98, 12], [236, 6, 15], [40, -112, 17]]) skin.circle(x, y, r);
  skin.fill(SKIN.spot);
  skin.moveTo(-226, -62).bezierCurveTo(-190, -128, -90, -146, -34, -138).bezierCurveTo(-96, -116, -166, -98, -198, -44).closePath().fill({ color: WHITE, alpha: 0.85 });
  skin.circle(2, -130, 9).fill({ color: WHITE, alpha: 0.85 });
  skull(skin).stroke({ color: SKIN.weld, width: 7 });
  skin.ellipse(-176, 130, 36, 20).ellipse(176, 130, 36, 20).fill({ color: 0xff9ec4, alpha: 0.6 });
  skin.moveTo(-44, 140).quadraticCurveTo(4, 176, 52, 132).stroke({ color: mix(SKIN.weld, INK, 0.45), width: 9, cap: 'round' });

  const eyes = [-98, 98].map(x => {
    const eye = head.addChild(new Container());
    eye.position.set(x, 44);
    const rim = mix(SKIN.weld, INK, 0.25);
    const ball = new Graphics().ellipse(0, 0, 62, 70).fill(0xecf8ff).stroke({ color: rim, width: 7 });
    const pupil = new Graphics().ellipse(0, 0, 25, 34).fill(mix(INK, SKIN.weld, 0.3)).circle(-8, -13, 9).fill(WHITE);
    // Half closed most of the time, as nothing here impresses it much.
    const lid = new Graphics().arc(0, 0, 66, Math.PI * 1.16, Math.PI * 1.84).closePath().fill(SKIN.main).stroke({ color: rim, width: 7, join: 'round' });
    lid.scale.y = 74 / 66;
    const shut = new Graphics().ellipse(0, 0, 65, 73).fill(SKIN.main).stroke({ color: rim, width: 7 }).moveTo(-54, 18).quadraticCurveTo(0, 50, 54, 18).stroke({ color: rim, width: 9, cap: 'round' });
    eye.addChild(ball, pupil, lid, shut);
    return { x, pupil, shut };
  });

  const arms = ([
    [-470, 1, 460, 1, 40], [-330, -1, 380, 0.9, 34], [350, 1, 400, 0.9, 34], [500, -1, 480, 1, 42], [-820, -1, 360, 1, 36], [850, 1, 360, 1, 36],
  ] as const).map(([x, bend, tall, curl, thick]) => {
    const arm = view.addChild(tentacle(bend, tall, curl, thick));
    arm.position.set(x, 300);
    return arm;
  });
  return {
    view,
    update(time: number, at: { x: number; y: number }) {
      head.y = Math.sin(time * 0.8) * 8;
      head.scale.set(1 + Math.sin(time * 1.6) * 0.006, 1 - Math.sin(time * 1.6) * 0.009);
      for (const { x, pupil, shut } of eyes) {
        const [dx, dy] = [at.x - view.x - x, at.y - view.y - 44];
        const far = Math.hypot(dx, dy) + 120;
        pupil.position.set(dx / far * 32, dy / far * 34);
        shut.visible = (time + 1.4) % 5.2 < 0.16;
      }
      arms.forEach((arm, i) => { arm.rotation = Math.sin(time * 0.9 + i * 1.9) * 0.07; });
    },
  };
}

/** A sunburst like on an old travel poster. */
function burst(x: number, y: number): Graphics {
  const g = new Graphics();
  const far = 1500 + PAST * 1.5;
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    g.poly([x, y, x + Math.cos(a) * far, y + Math.sin(a) * far, x + Math.cos(a + 0.17) * far, y + Math.sin(a + 0.17) * far]);
  }
  return g.fill({ color: WHITE, alpha: 0.16 });
}

/** The main pool, held up by an old friend. */
export const raft: ArenaLook = {
  solidSkin: 'vinyl',
  brittleSkin: 'foam',
  solid: { light: 0x6fe0ff, main: 0x24b4f0, dark: 0x1188cc, edge: 0x0d5c96 },
  brittle: [
    { light: 0xffffff, main: 0xfff3d8, dark: 0xf3c78e, edge: 0xb84a14 },
    { light: 0xffa23d, main: 0xff7a18, dark: 0xe14f0c, edge: 0x96300c },
  ],
  raft: { light: 0x6fe0ff, main: 0x24b4f0, dark: 0x1188cc, edge: 0x0d5c96 },
  water: { top: 0x12a5e8, deep: 0x0a55b0, foam: 0xffffff, far: 0xb9ecff },
  scenery() {
    const clouds = drift([[150, 210, 0.8, 5], [1130, 150, 0.95, 4], [860, 330, 0.5, 7]]);
    const friend = octopus();
    friend.view.position.set(640, 290);
    const view = distant([
      sky(0x3fb6f5, 0x6fd0fb, 0xb4ecff, 0xe2fbff), burst(640, 330), clouds.view, friend.view, pool(566, WHITE, 0x74dcef, 0x35bfe8, 0x1a9fdc),
    ], 1.5);
    return {
      view,
      update(time, _edges, action) {
        clouds.update(time);
        friend.update(time, action);
      },
    };
  },
};
