import { Container, Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { bulbs, drift, palm, pool, sky, sun } from './scenery';

/** The arcade pier at sunset. */
export const bumper: ArenaLook = {
  solid: { light: 0x5ce8df, main: 0x14b5bd, dark: 0x0c8398, edge: 0x0a566e },
  brittle: [
    { light: 0xffffff, main: 0xe3fbff, dark: 0xb4e6ef, edge: 0x3a8fa6 },
    { light: 0xb0f5e6, main: 0x7de5d3, dark: 0x4fcabd, edge: 0x1c7f86 },
  ],
  raft: { light: 0x9db4ff, main: 0x5c7cf5, dark: 0x3b55cf, edge: 0x263a94 },
  water: { top: 0x6a5be0, deep: 0x33278f, foam: 0xffe6f2, far: 0xffc6d8 },
  scenery() {
    const view = new Container();
    const clouds = drift([[220, 250, 1.2, 4], [900, 190, 0.8, 7], [560, 330, 0.6, 6]], 0xffe3d6, 0.75);
    const wheel = new Container();
    const rim = wheel.addChild(new Graphics());
    for (const r of [150, 134]) rim.circle(0, 0, r).stroke({ color: 0xe59aa6, width: 6 });
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      rim.moveTo(0, 0).lineTo(Math.cos(a) * 150, Math.sin(a) * 150).stroke({ color: 0xe59aa6, width: 4 });
    }
    rim.circle(0, 0, 20).fill(0xfff0d8);
    const cabins = Array.from({ length: 10 }, (_, i) => wheel.addChild(new Graphics())
      .moveTo(-16, 4).quadraticCurveTo(-16, 26, 0, 26).quadraticCurveTo(16, 26, 16, 4).closePath().fill([0xf7c1a8, 0xf5a9b8, 0xffe2b8][i % 3])
      .moveTo(-20, 2).quadraticCurveTo(0, -20, 20, 2).closePath().fill(0xfff0d8));
    wheel.position.set(1010, 380);
    const legs = new Graphics().moveTo(1010, 380).lineTo(920, 600).moveTo(1010, 380).lineTo(1100, 600).stroke({ color: 0xda8d9c, width: 12 });
    const pier = new Graphics().rect(760, 566, 560, 16).fill(0xd98a94);
    for (let x = 780; x < 1300; x += 64) pier.rect(x, 580, 12, 70).fill(0xcc7d8c);
    const lights = bulbs([[-20, 60, 420, 40, 40], [420, 40, 860, 40, 46], [860, 40, 1300, 70, 40]], 0xd67f8e, [0xfff3b0, 0xffd0d8, 0xc9fff2]);
    view.addChild(
      sky(0xff9fa0, 0xffbd9b, 0xffdcae, 0xfff2d2), sun(330, 500, 92, 0xfff6cf, 0xfff3c4), clouds.view, legs, wheel,
      pool(566, 0xfff3dc, 0xffcfae, 0xeba6b8, 0xb592d6), pier,
      palm(90, 610, 1.15, 0xdf8f97, 0xd98697), palm(196, 600, 0.75, 0xe9a39f, 0xe29aa2), lights.view,
    );
    return {
      view,
      update(time) {
        clouds.update(time);
        lights.update(time);
        rim.rotation = time * 0.12;
        cabins.forEach((c, i) => {
          const a = time * 0.12 + i * Math.PI / 5;
          c.position.set(Math.cos(a) * 150, Math.sin(a) * 150);
        });
      },
    };
  },
};
