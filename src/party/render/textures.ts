import { Texture } from 'pixi.js';

/** Particle art comes from 2D canvases, not the GPU, so it survives a lost WebGL context. */
export type Speck = 'dot' | 'drop' | 'shard' | 'star' | 'puff' | 'boom' | 'ring' | 'streak' | 'confetti';

const SIZE = 64;
const INK_SOFT = 'rgba(30,16,60,0.85)';

function paint(draw: (c: CanvasRenderingContext2D) => void): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d')!;
  c.translate(SIZE / 2, SIZE / 2);
  c.fillStyle = '#fff';
  draw(c);
  return Texture.from(canvas);
}

export function createTextures(): Record<Speck, Texture> {
  return {
    dot: paint(c => { c.beginPath(); c.arc(0, 0, 28, 0, 7); c.fill(); }),
    drop: paint(c => {
      c.beginPath();
      c.moveTo(-30, 0);
      c.bezierCurveTo(-8, -6, 0, -18, 13, -17);
      c.bezierCurveTo(34, -15, 34, 15, 13, 17);
      c.bezierCurveTo(0, 18, -8, 6, -30, 0);
      c.fill();
      c.lineWidth = 3.5; c.strokeStyle = 'rgba(30,60,130,0.55)'; c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.95)';
      c.beginPath(); c.ellipse(12, -7, 7, 3.5, 0.2, 0, 7); c.fill();
    }),
    shard: paint(c => {
      c.beginPath();
      c.moveTo(-22, -14); c.quadraticCurveTo(2, -26, 24, -10); c.quadraticCurveTo(20, 6, 22, 18);
      c.quadraticCurveTo(-4, 12, -20, 22); c.quadraticCurveTo(-14, 2, -22, -14);
      c.fill();
      c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = INK_SOFT; c.stroke();
      c.lineWidth = 5; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.95)';
      c.beginPath(); c.moveTo(-8, -10); c.lineTo(8, -10); c.stroke();
    }),
    star: paint(c => {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 13 : 28;
        const a = i * Math.PI / 5 - Math.PI / 2;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath(); c.lineJoin = 'round'; c.fill();
      c.lineWidth = 4; c.strokeStyle = INK_SOFT; c.stroke();
    }),
    puff: paint(c => {
      for (const [x, y, r] of [[-10, 4, 17], [9, 6, 17], [0, -9, 18]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    }),
    // A cartoon fireball: lit on top, dark at the rim. The tint colours it.
    boom: paint(c => {
      const balls = [[-11, 5, 17], [11, 6, 16], [0, -10, 18]];
      c.fillStyle = 'rgb(70,40,70)';
      for (const [x, y, r] of balls) { c.beginPath(); c.arc(x, y, r + 3.5, 0, 7); c.fill(); }
      for (const [x, y, r] of balls) {
        const shade = c.createRadialGradient(x - 4, y - 7, 2, x, y, r);
        shade.addColorStop(0, '#fff'); shade.addColorStop(0.55, '#fff'); shade.addColorStop(1, '#c9b3c0');
        c.fillStyle = shade; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
    }),
    ring: paint(c => { c.lineWidth = 6; c.strokeStyle = '#fff'; c.beginPath(); c.arc(0, 0, 27, 0, 7); c.stroke(); }),
    streak: paint(c => {
      c.beginPath(); c.moveTo(-32, 0); c.quadraticCurveTo(16, -14, 30, 0); c.quadraticCurveTo(16, 14, -32, 0); c.fill();
    }),
    confetti: paint(c => { c.fillRect(-18, -10, 36, 20); }),
  };
}
