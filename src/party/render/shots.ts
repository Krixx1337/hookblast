import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { BOOMERANG } from '../sim/tuning';
import type { Seat, Shot } from '../sim/types';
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

/** The outer edge of every ring below is this far out: exactly as far as a boomerang cuts. */
const EDGE = BOOMERANG.reach;
const RING = EDGE - 4.5;
/** Two white blades chasing each other: it is flying, and it hurts. */
const blades = new GraphicsContext();
/** Broken into dashes on the way back. Hurts just the same. */
const dashes = new GraphicsContext();
for (const [color, width] of [[INK, 9], [WHITE, 5]] as const) {
  for (const turn of [0, Math.PI]) blades.beginPath().arc(0, 0, RING, turn, turn + 1.9).stroke({ color, width, cap: 'round' });
  for (let i = 0; i < 6; i++) dashes.beginPath().arc(0, 0, RING, i * Math.PI / 3, i * Math.PI / 3 + 0.5).stroke({ color, width, cap: 'round' });
}
/** `lean` 0 is a spike, more bends it over like the tooth of a saw. */
function teeth(count: number, inner: number, lean: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    const [a, step] = [i * Math.PI * 2 / count, Math.PI * 2 / count];
    const tip = a + step * (0.5 + lean);
    return [Math.cos(a) * inner, Math.sin(a) * inner, Math.cos(tip) * (EDGE - 1.5), Math.sin(tip) * (EDGE - 1.5)];
  }).flat();
}
/** Sent back by a rival: spikes all round, in their colour. */
const spikes = new GraphicsContext().poly(teeth(8, 20, 0)).fill(WHITE).stroke({ color: INK, width: 3, join: 'round' });
/** Circling its owner: a steel saw blade. */
const saw = new GraphicsContext().poly(teeth(11, 22, 0.42)).fill(0xe9f0ff).stroke({ color: INK, width: 3, join: 'round' })
  .circle(0, 0, 18.5).fill(0xaebbd8).stroke({ color: INK, width: 2.2 });
const disc = new GraphicsContext().circle(0, 0, RING).fill({ color: WHITE, alpha: 0.4 });
const arrow = new GraphicsContext().roundShape([{ x: -11, y: -9 }, { x: 11, y: -9 }, { x: 0, y: 9 }], 3).fill(WHITE).stroke({ color: INK, width: 3.5 });
/** Up for grabs: a frame around it, and two arrows down. */
const loot = new GraphicsContext();
for (const [color, width] of [[INK, 9], [WHITE, 4.5]] as const) {
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) loot.moveTo(x * 27, y * 14 + 44).lineTo(x * 27, y * 24 + 44).lineTo(x * 16, y * 24 + 44);
  for (const y of [-10, 2]) loot.moveTo(-10, y - 5).lineTo(0, y + 5).lineTo(10, y - 5);
  loot.stroke({ color, width, cap: 'round', join: 'round' });
}
const GREY = 0xa3a9b8;

/** Only what flies spins, shines and wears a ring. One on the floor is still and dull, with a pointer over it. */
class BoomerangView {
  readonly view = new Container();
  private readonly disc = this.view.addChild(new Graphics(disc));
  private readonly ring = this.view.addChild(new Graphics(blades));
  private readonly toy = this.view.addChild(new Graphics());
  private readonly pointer = this.view.addChild(new Graphics(arrow));

  constructor(private readonly colors: readonly number[], owner: Seat) {
    this.pointer.tint = colors[owner];
  }

  update(shot: Shot, time: number): void {
    const { velocity, age, charge = 0, returning, resting, stray, orbiting, sentBy, owner, power } = shot;
    const { colors, disc, ring, toy, pointer } = this;
    const color = colors[owner];
    disc.visible = ring.visible = !resting;
    pointer.visible = !!resting;
    // The three of a triple are boomerangs like any other.
    const shape = power === 'triple' ? undefined : power;
    const art = boomerangArt(resting ? stray ? GREY : mix(color, 0x6d7396, 0.5) : color, 0, shape);
    if (toy.context !== art) toy.context = art;
    const big = power === 'giant' ? 2 : 1;
    if (resting) {
      // Propped up on its two ends.
      toy.rotation = -Math.PI / 2;
      toy.scale.set(big > 1 ? 1.4 : 1.05);
      toy.y = big > 1 ? -18 : -4;
      const sign = stray ? loot : arrow;
      if (pointer.context !== sign) pointer.context = sign;
      pointer.tint = stray ? WHITE : color;
      const frame = big > 1 ? 1.6 : 1;
      pointer.scale.set(stray ? frame * (1 + Math.sin(time * 6) * 0.06) : 1);
      pointer.y = -44 * frame + Math.sin(time * 5) * (stray ? 1.5 : 4);
      return;
    }
    const turn = (velocity.x < 0 ? -1 : 1) * time;
    const size = Math.min(1, 0.6 + age / 5) * big;
    const sent = sentBy !== undefined && sentBy !== owner;
    toy.y = 0;
    toy.rotation = turn * (orbiting ? 34 : 18 + 10 * charge) / Math.sqrt(big);
    // Some are drawn bigger than others, and all have to end at the ring.
    toy.scale.set((orbiting ? 0.95 : 1.25) * size / (power === 'giant' ? 1.5 : power === 'bomb' ? 1.3 : 1));
    const edge = orbiting ? saw : sent ? spikes : returning ? dashes : blades;
    if (ring.context !== edge) ring.context = edge;
    ring.tint = sent ? colors[sentBy] : orbiting ? WHITE : returning ? 0xffe45c : WHITE;
    ring.rotation = orbiting ? time * 30 : sent ? turn * 9 : turn * (returning ? -7 : 24);
    // It may pulse inwards, but never past what it cuts.
    ring.scale.set(size * (returning && !sent && !orbiting ? 0.95 + Math.sin(time * 20) * 0.05 : 1));
    disc.tint = sent ? colors[sentBy] : color;
    disc.scale.set(size);
  }
}

export const shotView = (shot: Shot, colors: readonly number[]): ShotView | BoomerangView =>
  (shot.kind === 'boomerang' ? new BoomerangView(colors, shot.owner) : new ShotView(shot.kind, colors[shot.owner]));
