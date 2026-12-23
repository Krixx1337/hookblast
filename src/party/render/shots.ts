import { Container, Graphics, GraphicsContext } from 'pixi.js';
import type { Shot } from '../sim/types';
import { INK, mix, WHITE } from './style';
import { boomerangArt } from './weapons';

const edge = { color: INK, width: 3, join: 'round' } as const;
/** White parts take the owner's colour as a tint. */
const art: Record<Exclude<Shot['kind'], 'boomerang'>, { tinted: GraphicsContext; plain: GraphicsContext }> = {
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
};

const SIZE = 1.3;

class ShotView {
  readonly view = new Container();

  constructor(kind: keyof typeof art, color: number) {
    const tinted = new Graphics(art[kind].tinted);
    tinted.tint = color;
    this.view.addChild(tinted, new Graphics(art[kind].plain));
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
    } else {
      this.view.rotation = time * (v.x < 0 ? -1 : 1) * (kind === 'vortex' ? 16 : 11);
    }
  }
}

/** Two white blades chasing each other: it is flying, and it hurts. */
const blades = new GraphicsContext();
/** Broken into dashes on the way back. Hurts just the same. */
const dashes = new GraphicsContext();
for (const [color, width] of [[INK, 9], [WHITE, 5]] as const) {
  for (const turn of [0, Math.PI]) blades.beginPath().arc(0, 0, 27, turn, turn + 1.9).stroke({ color, width, cap: 'round' });
  for (let i = 0; i < 6; i++) dashes.beginPath().arc(0, 0, 27, i * Math.PI / 3, i * Math.PI / 3 + 0.5).stroke({ color, width, cap: 'round' });
}
const disc = new GraphicsContext().circle(0, 0, 27).fill({ color: WHITE, alpha: 0.4 });
const pointer = new GraphicsContext().roundShape([{ x: -11, y: -9 }, { x: 11, y: -9 }, { x: 0, y: 9 }], 3).fill(WHITE).stroke({ color: INK, width: 3.5 });

/** Only what flies spins, shines and wears a ring. One on the floor is still and dull, with a pointer over it. */
class BoomerangView {
  readonly view = new Container();
  private readonly disc = this.view.addChild(new Graphics(disc));
  private readonly ring = this.view.addChild(new Graphics(blades));
  private readonly toy = this.view.addChild(new Graphics());
  private readonly pointer = this.view.addChild(new Graphics(pointer));

  constructor(private readonly color: number) {
    this.disc.tint = this.pointer.tint = color;
  }

  update({ velocity, age, charge = 0, returning, resting }: Shot, time: number): void {
    const { color, disc, ring, toy, pointer } = this;
    disc.visible = ring.visible = !resting;
    pointer.visible = !!resting;
    const art = boomerangArt(resting ? mix(color, 0x6d7396, 0.5) : color);
    if (toy.context !== art) toy.context = art;
    if (resting) {
      // Propped up on its two ends.
      toy.rotation = -Math.PI / 2;
      toy.scale.set(1.05);
      toy.y = -4;
      pointer.y = -44 + Math.sin(time * 5) * 4;
      return;
    }
    const turn = (velocity.x < 0 ? -1 : 1) * time;
    const size = Math.min(1, 0.4 + age / 5) * (1 + 0.15 * charge);
    toy.y = 0;
    toy.rotation = turn * (18 + 10 * charge);
    toy.scale.set(SIZE * size);
    const shape = returning ? dashes : blades;
    if (ring.context !== shape) ring.context = shape;
    ring.tint = returning ? 0xffe45c : WHITE;
    ring.rotation = turn * (returning ? -7 : 24);
    ring.scale.set(size * (returning ? 1.12 + Math.sin(time * 20) * 0.08 : 1));
    disc.scale.set(size);
  }
}

export const shotView = (shot: Shot, color: number): ShotView | BoomerangView =>
  (shot.kind === 'boomerang' ? new BoomerangView(color) : new ShotView(shot.kind, color));
