import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import type { SpriteName } from './atlas';
import { ParticleLayer, Particles } from './particles';

function fakeTextures(): Record<SpriteName, Texture> {
  return new Proxy({} as Record<SpriteName, Texture>, {
    get: () => Texture.WHITE,
  });
}

describe('ParticleLayer & Particles', () => {
  it('never exceeds its configured cap and recycles slots', () => {
    const layer = new ParticleLayer(Texture.WHITE, 5);
    for (let i = 0; i < 12; i += 1) {
      const p = layer.spawn(Texture.WHITE);
      p.life = 2;
    }
    expect(layer.active).toBe(5);
  });

  it('enforces solid and glow caps independently via Particles.burst', () => {
    const particles = new Particles(fakeTextures(), { solid: 8, glow: 4 });
    particles.burst({ x: 0, y: 0 }, {
      sprites: ['dot'], colors: [0xffffff], count: 20, size: [10, 5], speed: [0, 10], life: [1, 1],
    });
    particles.burst({ x: 0, y: 0 }, {
      sprites: ['star'], colors: [0xffffff], count: 15, size: [10, 5], speed: [0, 10], life: [1, 1], glow: true,
    });
    expect(particles.solid.active).toBe(8);
    expect(particles.glow.active).toBe(4);
  });

  it('expires particles when age reaches life and clears cleanly', () => {
    const particles = new Particles(fakeTextures(), { solid: 10, glow: 10 });
    particles.burst({ x: 10, y: 10 }, {
      sprites: ['dot'], colors: [0xffffff], count: 5, size: [10, 5], speed: [0, 0], life: [0.5, 0.5],
    });
    expect(particles.solid.active).toBe(5);
    particles.step(0.3);
    expect(particles.solid.active).toBe(5);
    particles.step(0.3);
    expect(particles.solid.active).toBe(0);

    particles.burst({ x: 10, y: 10 }, {
      sprites: ['dot'], colors: [0xffffff], count: 4, size: [10, 5], speed: [0, 0], life: [2, 2],
    });
    particles.clear();
    expect(particles.solid.active).toBe(0);
  });

  it('bounces solid particles off SolidMap walls', () => {
    const layer = new ParticleLayer(Texture.WHITE, 4);
    const p = layer.spawn(Texture.WHITE);
    p.x = 50;
    p.y = 50;
    p.vx = 200;
    p.vy = 0;
    p.life = 2;
    p.solid = true;

    layer.step(0.1, { solidAt: (x) => x >= 60 });
    expect(p.vx).toBeLessThan(0);
    expect(p.x).toBe(50);
  });
});
