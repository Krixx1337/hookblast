import { CanvasSource, Rectangle, Texture } from 'pixi.js';

const SIZE = 1024;
const CELL = 128;

export type SpriteName = 'soft' | 'dot' | 'ring' | 'square' | 'streak' | 'star' | 'puff' | 'coin' | 'gem'
  | 'shard0' | 'shard1' | 'shard2' | 'shard3' | 'brick' | 'block' | 'edge' | 'heart' | 'ray' | 'skull';

export const SHARDS: readonly SpriteName[] = ['shard0', 'shard1', 'shard2', 'shard3'];

type Draw = (c: CanvasRenderingContext2D) => void;

function polygon(c: CanvasRenderingContext2D, points: readonly number[]): void {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
}

/** White with a dark rim, so a tint gives an outlined chunk in one draw. */
const shard = (points: readonly number[]): Draw => (c) => {
  polygon(c, points);
  c.fillStyle = '#fff';
  c.fill();
  c.lineWidth = 9;
  c.lineJoin = 'round';
  c.strokeStyle = '#2a2433';
  c.stroke();
};

/** Drawn around 0,0 within +-60. */
const SPRITES: Record<SpriteName, Draw> = {
  soft(c) {
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 62);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    gradient.addColorStop(0.7, 'rgba(255,255,255,0.13)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gradient;
    c.fillRect(-62, -62, 124, 124);
  },
  dot(c) { c.arc(0, 0, 58, 0, 7); c.fill(); },
  ring(c) { c.arc(0, 0, 52, 0, 7); c.lineWidth = 10; c.stroke(); },
  square(c) { c.fillRect(-58, -58, 116, 116); },
  /** Fades towards its left end. */
  streak(c) {
    const gradient = c.createLinearGradient(-60, 0, 60, 0);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = gradient;
    polygon(c, [-60, 0, 40, -10, 60, 0, 40, 10]);
    c.fill();
  },
  star(c) {
    const points: number[] = [];
    for (let i = 0; i < 8; i += 1) {
      const radius = i % 2 ? 13 : 60;
      points.push(Math.cos(i * Math.PI / 4) * radius, Math.sin(i * Math.PI / 4) * radius);
    }
    polygon(c, points);
    c.fill();
  },
  puff(c) {
    for (const [x, y, r] of [[-22, 8, 30], [18, 12, 34], [2, -18, 32], [28, -12, 20]]) {
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
  },
  coin(c) {
    c.arc(0, 0, 50, 0, 7);
    c.fill();
    c.lineWidth = 10;
    c.strokeStyle = '#4a3410';
    c.stroke();
    c.fillStyle = '#c9c0b0';
    c.fillRect(-9, -26, 18, 52);
  },
  gem(c) {
    polygon(c, [0, -54, 46, -14, 0, 56, -46, -14]);
    c.fill();
    c.fillStyle = '#b9d9c8';
    polygon(c, [0, -14, 46, -14, 0, 56]);
    c.fill();
    polygon(c, [0, -54, 46, -14, 0, 56, -46, -14]);
    c.lineWidth = 9;
    c.lineJoin = 'round';
    c.strokeStyle = '#140a2e';
    c.stroke();
  },
  shard0: shard([-50, -30, 10, -52, 48, -8, 22, 46, -34, 38]),
  shard1: shard([-44, -46, 46, -34, 34, 44, -20, 30]),
  shard2: shard([-52, 20, -6, -50, 50, 34]),
  shard3: shard([-54, -18, 36, -30, 54, 12, -30, 30]),
  /** A whole torn-out brittle tile. */
  brick(c) {
    c.fillStyle = '#ffd9a3';
    c.fillRect(-58, -58, 116, 116);
    c.fillStyle = '#e0a56e';
    polygon(c, [-58, -58, 6, -58, -8, 4, -58, 16]);
    c.fill();
    polygon(c, [58, 58, 10, 58, -8, 4, 58, -10]);
    c.fill();
    c.strokeStyle = '#140a2e';
    c.lineWidth = 9;
    for (const line of [[6, -58, -8, 4, 10, 58], [-58, 16, -8, 4, 58, -10]]) {
      c.beginPath();
      for (let i = 0; i < line.length; i += 2) c.lineTo(line[i], line[i + 1]);
      c.stroke();
    }
    c.strokeRect(-54, -54, 108, 108);
  },
  /** A whole torn-out steel tile. Tinted by theme, so it is nearly white. */
  block(c) {
    c.fillStyle = '#fff0c9';
    c.fillRect(-58, -58, 116, 116);
    c.fillStyle = '#1b1036';
    c.fillRect(-46, -46, 92, 92);
    c.fillStyle = '#3a2a66';
    for (const [x, y] of [[-34, -34], [24, -34], [-34, 24], [24, 24]]) c.fillRect(x, y, 10, 10);
    c.fillRect(-20, -4, 40, 8);
  },
  /** Solid at the left, gone at the right. */
  edge(c) {
    const gradient = c.createLinearGradient(-62, 0, 62, 0);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gradient;
    c.fillRect(-62, -62, 124, 124);
  },
  heart(c) {
    c.moveTo(0, 50);
    c.bezierCurveTo(-70, 0, -56, -52, -24, -48);
    c.bezierCurveTo(-8, -46, 0, -34, 0, -26);
    c.bezierCurveTo(0, -34, 8, -46, 24, -48);
    c.bezierCurveTo(56, -52, 70, 0, 0, 50);
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = '#140a2e';
    c.stroke();
  },
  /** A light shaft, narrow at the left. */
  ray(c) {
    const gradient = c.createLinearGradient(-60, 0, 60, 0);
    gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gradient;
    polygon(c, [-60, -5, 60, -52, 60, 52, -60, 5]);
    c.fill();
  },
  skull(c) {
    c.arc(0, -12, 42, 0, 7);
    c.fill();
    c.fillRect(-24, 14, 48, 32);
    c.fillStyle = '#140a2e';
    for (const x of [-18, 18]) {
      c.beginPath();
      c.arc(x, -10, 12, 0, 7);
      c.fill();
    }
    for (const x of [-10, 4]) c.fillRect(x, 28, 6, 18);
  },
};

/** World size of a sprite drawn at scale 1. */
export const SPRITE_SIZE = CELL;

/**
 * Every small sprite on one canvas texture. One texture means one draw call for all particles, and a
 * canvas survives a lost WebGL context, unlike a render texture.
 */
export function createAtlas(): Record<SpriteName, Texture> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d')!;
  const source = new CanvasSource({ resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear' });
  const textures = {} as Record<SpriteName, Texture>;
  (Object.keys(SPRITES) as SpriteName[]).forEach((name, index) => {
    const column = index % (SIZE / CELL);
    const row = Math.floor(index / (SIZE / CELL));
    c.save();
    c.translate((column + 0.5) * CELL, (row + 0.5) * CELL);
    c.fillStyle = c.strokeStyle = '#fff';
    c.beginPath();
    SPRITES[name](c);
    c.restore();
    textures[name] = new Texture({ source, frame: new Rectangle(column * CELL, row * CELL, CELL, CELL) });
  });
  return textures;
}
