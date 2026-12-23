import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Shot } from '../sim/types';
import { INK, WHITE } from './style';

const edge = { color: INK, width: 3, join: 'round' } as const;
/** White parts take the owner's colour as a tint. */
const art: Record<Shot['kind'], { tinted: GraphicsContext; plain: GraphicsContext }> = {
  grenade: {
    tinted: new GraphicsContext().circle(0, 0, 9.5).fill(WHITE),
    plain: new GraphicsContext().circle(0, 0, 9.5).stroke(edge).roundRect(-4, -15, 8, 6, 2).fill(0xffd42e).stroke({ ...edge, width: 2.4 })
      .moveTo(-9, 1).lineTo(9, 1).stroke({ color: INK, width: 2.4 }).ellipse(-3.5, -4, 2.8, 2).fill(WHITE),
  },
  vortex: {
    tinted: new GraphicsContext().circle(0, 0, 15).stroke({ color: WHITE, width: 4 }),
    plain: new GraphicsContext().circle(0, 0, 10.5).fill(0x5b2ad0).stroke(edge)
      .moveTo(-6, 1).bezierCurveTo(-5, -8, 7, -7, 5, 1).bezierCurveTo(4, 6, -2, 5, -1, 1).stroke({ color: 0x49f0e6, width: 2.8, cap: 'round' }),
  },
  balloon: {
    tinted: new GraphicsContext().ellipse(0, 1, 10.5, 11).fill(WHITE).poly([-4, -14, 4, -14, 0, -8]).fill(WHITE),
    plain: new GraphicsContext().ellipse(0, 1, 10.5, 11).stroke(edge).poly([-4, -14, 4, -14, 0, -8]).stroke({ ...edge, width: 2.2 })
      .ellipse(-4, -3, 2.5, 3.8).fill({ color: WHITE, alpha: 0.9 }),
  },
  boomerang: {
    tinted: new GraphicsContext()
      .circle(0, 0, 17).fill({ color: WHITE, alpha: 0.28 })
      .circle(0, 0, 17).stroke({ color: WHITE, width: 3.5 }),
    plain: new GraphicsContext()
      .moveTo(-12, -14)
      .quadraticCurveTo(16, -10, 15, 0)
      .quadraticCurveTo(16, 10, -12, 14)
      .quadraticCurveTo(2, 6, 1, 0)
      .quadraticCurveTo(2, -6, -12, -14)
      .closePath()
      .fill(0x2be7e2).stroke(edge)
      .moveTo(-7, -10)
      .quadraticCurveTo(11, -7, 10, 0)
      .quadraticCurveTo(11, 7, -7, 10)
      .quadraticCurveTo(3, 4, 3, 0)
      .quadraticCurveTo(3, -4, -7, -10)
      .closePath()
      .fill({ color: WHITE, alpha: 0.5 })
      .circle(7, 0, 4.5).fill(0xffcf33).stroke({ ...edge, width: 2.2 }),
  },
};

const SIZE = 1.3;

export class ShotView {
  readonly view = new Container();
  private readonly tinted: Graphics;
  private readonly color: number;

  constructor(shot: Shot, color: number) {
    this.color = color;
    this.tinted = new Graphics(art[shot.kind].tinted);
    this.tinted.tint = color;
    this.view.addChild(this.tinted, new Graphics(art[shot.kind].plain));
  }

  update(shot: Shot, time: number): void {
    const { kind, velocity: v } = shot;
    // Shots start in the middle of the body, so they grow as they clear the muzzle.
    const grow = Math.min(1, 0.3 + shot.age / 4);
    this.view.scale.set(SIZE * grow);
    if (kind === 'balloon') {
      this.view.rotation = Math.atan2(v.y, v.x) + Math.PI / 2;
      const wave = Math.sin(time * 22 + shot.id) * 0.14;
      this.view.scale.set(SIZE * (1 + wave), SIZE * (1 - wave));
    } else if (kind === 'boomerang') {
      const spin = shot.returning ? 26 : 18;
      this.view.rotation = time * (v.x < 0 ? -1 : 1) * spin;
      if (shot.returning) {
        this.tinted.tint = 0xffe966;
        this.view.scale.set(SIZE * grow * (1.18 + Math.sin(time * 36) * 0.08));
      } else {
        this.tinted.tint = this.color;
      }
    } else {
      this.view.rotation = time * (v.x < 0 ? -1 : 1) * (kind === 'vortex' ? 16 : 11);
    }
  }
}
