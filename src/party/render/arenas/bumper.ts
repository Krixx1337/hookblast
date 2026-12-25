import { Container, Graphics } from 'pixi.js';
import type { ArenaLook } from './look';
import { bulbs, distant, drift, palm, PAST, pool, rays, sky, strings, sun } from './scenery';

/** The arcade pier at sunset. */
export const bumper: ArenaLook = {
  solidSkin: 'wood',
  brittleSkin: 'crate',
  solid: { light: 0x5cc8d8, main: 0x1f7f9c, dark: 0x145a7a, edge: 0x0b2f4c },
  brittle: [
    { light: 0xffeef0, main: 0xffc6c8, dark: 0xec98a2, edge: 0x935060 },
    { light: 0xfffaf0, main: 0xffe6b0, dark: 0xf2bf80, edge: 0x935060 },
  ],
  raft: { light: 0x9db4ff, main: 0x5c7cf5, dark: 0x3b55cf, edge: 0x263a94 },
  water: { top: 0x6a5be0, deep: 0x33278f, foam: 0xffe6f2, far: 0xffc6d8 },
  scenery() {
    const clouds = drift([[220, 250, 1.2, 4], [900, 190, 0.8, 7], [560, 330, 0.6, 6]], 0xffd9c4);
    const wheel = new Container();
    const rim = wheel.addChild(new Graphics());
    for (const r of [150, 134]) rim.circle(0, 0, r).stroke({ color: 0xd4608f, width: 6 });
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      rim.moveTo(0, 0).lineTo(Math.cos(a) * 150, Math.sin(a) * 150).stroke({ color: 0xd4608f, width: 4 });
    }
    rim.circle(0, 0, 20).fill(0xfff0d8);
    const cabins = Array.from({ length: 10 }, (_, i) => wheel.addChild(new Graphics())
      .moveTo(-16, 4).quadraticCurveTo(-16, 26, 0, 26).quadraticCurveTo(16, 26, 16, 4).closePath().fill([0xff9f7a, 0xff7fa6, 0xffd070][i % 3])
      .moveTo(-20, 2).quadraticCurveTo(0, -20, 20, 2).closePath().fill(0xfff0d8));
    wheel.position.set(1010, 380);
    const legs = new Graphics().moveTo(1010, 380).lineTo(920, 600).moveTo(1010, 380).lineTo(1100, 600).stroke({ color: 0xb54d82, width: 12 });
    const pier = new Graphics().rect(760, 566, 560 + PAST, 16).fill(0xb9608a);
    for (let x = 780; x < 1300 + PAST; x += 64) pier.rect(x, 580, 12, 70).fill(0xa04f80);
    const lights = bulbs([...strings(60), [-20, 60, 420, 40, 40], [420, 40, 860, 40, 46], [860, 40, 1300, 60, 40]], 0xa84a78, [0xfff3b0, 0xffd0d8, 0xc9fff2]);
    const view = distant([
      sky(0xe8568f, 0xff8a7a, 0xffc07a, 0xffe6a8), sun(330, 490, 104, 0xfff3b8, 0xffe9a0), rays(330, 490, 0xfff0b0), clouds.view, legs, wheel,
      pool(566, 0xfff3dc, 0xffb48a, 0xe07fae, 0x9a6fd0), pier,
      palm(90, 610, 1.15, 0xa9507f, 0xb5527f), palm(196, 600, 0.75, 0xc86d8c, 0xcf6d8a), lights.view,
    ]);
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
