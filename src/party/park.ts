import { FillGradient, Graphics } from 'pixi.js';
import { net } from './maps';
import type { Round } from './types';

const white = 0xffffff;
export const teams = [0x1b65e8, 0xef4355];

function gradient(...colors: number[]) {
  return new FillGradient({
    colorStops: colors.map((color, i) => ({ color, offset: i / (colors.length - 1) })),
  });
}

function cloud(g: Graphics, x: number, y: number, scale: number) {
  g.save().scaleTransform(scale).translateTransform(x, y);
  g.moveTo(-124, 0).quadraticCurveTo(-121, -35, -78, -31)
    .bezierCurveTo(-69, -100, 19, -94, 32, -40)
    .quadraticCurveTo(76, -59, 88, -21).quadraticCurveTo(124, -22, 126, 0)
    .quadraticCurveTo(11, 12, -124, 0).fill({ color: white, alpha: 0.77 });
  g.restore();
}

function palm(g: Graphics, x: number, scale: number) {
  g.save().scaleTransform(scale).translateTransform(x, 555);
  g.moveTo(-10, 0).quadraticCurveTo(22, -116, -10, -186)
    .lineTo(0, -186).quadraticCurveTo(36, -105, 12, 0).fill(0x59bdd1);
  g.restore();
  for (const angle of [-2.95, -2.25, -1.32, -0.5, 0.18, 0.92, 2.45]) {
    g.save().rotateTransform(angle).scaleTransform(scale).translateTransform(x - 4 * scale, 555 - 182 * scale);
    g.moveTo(0, 0).quadraticCurveTo(40, -41, 90, 14)
      .quadraticCurveTo(66, 4, 56, 6).lineTo(46, -4).lineTo(49, 5)
      .quadraticCurveTo(20, 1, 0, 0).fill(0x47c8c0);
    g.restore();
  }
}

export function waterPark() {
  const g = new Graphics();
  g.rect(0, 0, 1280, 560).fill(gradient(0x2dc1ff, 0x7fe4ff, 0xddfffc));
  for (const r of [118, 88, 65]) g.circle(1100, 126, r).fill({ color: 0xfffce0, alpha: 0.2 });
  g.circle(1100, 126, 50).fill(0xfff8b8).stroke({ color: 0xffffe7, width: 5 });
  cloud(g, 118, 162, 1.15);
  cloud(g, 304, 183, 0.47);
  cloud(g, 1210, 212, 1.18);
  cloud(g, 735, 310, 0.67);
  for (const [x, y, size] of [[508, 182, 16], [557, 161, 11], [586, 190, 9]]) {
    g.moveTo(x - size, y).quadraticCurveTo(x - size / 2, y - 2, x, y + size / 3)
      .quadraticCurveTo(x + size / 3, y - 4, x + size, y - 5)
      .stroke({ color: white, width: 3, cap: 'round' });
  }
  for (let x = 0; x < 1450; x += 213) cloud(g, x, 540, 1.2 + Math.cos(x) * 0.45);
  // Distant pools and slides use cooler tones than solid obstacles.
  for (const x of [180, 976]) {
    g.ellipse(x, 565, 268, 57).fill(0xadefdb);
    g.ellipse(x + 170, 567, 166, 38).fill(0x8fe6d4);
  }
  g.moveTo(1310, 353).bezierCurveTo(1080, 352, 1164, 545, 913, 551)
    .stroke({ color: 0x74c9ec, width: 35 });
  g.moveTo(1310, 344).bezierCurveTo(1080, 343, 1164, 536, 913, 542)
    .stroke({ color: 0xc3f9ff, width: 9 });
  palm(g, 46, 1.27);
  palm(g, 164, 0.72);
  palm(g, 1222, 1.05);
  for (const x of [320, 878]) {
    g.beginPath().arc(x, 563, 55, Math.PI, 2 * Math.PI).stroke({ color: 0xffb899, width: 24 });
    for (const a of [3.65, 4.55, 5.45]) {
      g.beginPath().arc(x, 563, 55, a, a + 0.31).stroke({ color: 0xfff8e9, width: 24 });
    }
  }
  g.rect(0, 550, 1280, 170).fill(gradient(0x56ede7, 0x15cde0, 0x00a9da));
  for (let i = 0; i < 65; i++) {
    const depth = (i / 65) ** 1.5;
    const x = (i * 809 + i * i * 19) % 1280;
    g.ellipse(x, 551 + depth * 170, 10 + depth * 34, 1 + depth * 2)
      .fill({ color: white, alpha: i % 4 === 0 ? 0.74 : 0.28 });
  }
  return g;
}

const vinyl = gradient(0xffce51, 0xff8a20, 0xff6a16, 0xf64e24);

export function drawTerrain(g: Graphics, round: Round) {
  g.clear();
  for (const { x, y, width: w, height: h } of round.platforms) {
    if (x + w <= 0 || x >= 1280 || y + h <= 0 || y >= 720) continue;
    if (round.mode === 'volley' && x === net.x && y === net.y) {
      g.roundRect(x, y, w, h, 7).fill(0x284887).stroke({ color: white, width: 3 });
      for (let i = y + 18; i < y + h; i += 17) g.rect(x, i, w, 4).fill(0x79c6f4);
      g.roundRect(x - 3, y - 1, w + 6, 14, 5).fill(white);
      continue;
    }
    const r = Math.min(h * 0.46, w / 2, 22);
    g.roundRect(x, y, w, h, r).fill(vinyl).stroke({ color: 0xc84828, width: 3 });
    const count = Math.max(1, Math.round(w / 75));
    for (let i = 1; i < count; i++) {
      const sx = x + w * i / count;
      g.moveTo(sx, y + 1).quadraticCurveTo(sx + 5, y + h / 2, sx, y + h - 1)
        .stroke({ color: 0xd3381b, alpha: 0.36, width: 3 });
    }
    if (w > 95) {
      for (const sx of [x + r + 4, x + w - r - 17]) {
        g.rect(sx, y + 1, 13, h - 2).fill({ color: 0xfff9df, alpha: 0.88 });
      }
    }
    g.roundRect(x + r * 0.8, y + 3, w - r * 1.6, 4, 2).fill({ color: white, alpha: 0.68 });
    if (round.mode === 'volley' && w >= 640) {
      for (let i = 0; i < 2; i++) g.rect(i * 640, y + 2, 640, 9).fill(teams[i]);
    }
  }
  if (round.mode === 'ring' || round.mode === 'race') {
    g.rect(0, 690, 1280, 30).fill(0x077dc5);
    for (let x = 0; x < 1280; x += 40) {
      g.moveTo(x, 690).quadraticCurveTo(x + 20, 703, x + 40, 690)
        .stroke({ color: white, width: 5, cap: 'round' });
    }
  }
}
